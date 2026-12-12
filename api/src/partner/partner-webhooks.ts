// Pure (Jest-testable): webhooks of the partner API — which events exist, how a delivery is SIGNED (so the receiver knows it comes from Humely and
// was not replayed), when a failed delivery is retried, and which URLs may be called at all.
//
// The URL rule matters: a webhook makes OUR server call an address chosen by a customer. Without a guard it is a way to reach what only the server
// can reach (the database, cloud metadata, the intranet). In production only HTTPS to a public address is allowed; outside production http and
// local addresses are accepted so that a developer can test against a local receiver.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { lookup as dnsLookup, type LookupAddress, type LookupOptions } from 'node:dns';
import http from 'node:http';
import https from 'node:https';
import { isIP } from 'node:net';
import { isNonPublicAddress } from '../smtp/smtp-host-guard';

export const WEBHOOK_EVENTS = ['organization.created', 'organization.status_changed', 'member.invited', 'employees.imported', 'ping'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];
export const EVENT_LABELS: Record<WebhookEvent, string> = {
  'organization.created': 'Un client est créé',
  'organization.status_changed': 'Un client est suspendu, archivé ou réactivé',
  'member.invited': 'Une personne est invitée chez un client',
  'employees.imported': 'Des collaborateurs sont importés chez un client',
  ping: 'Test (envoyé à la demande)',
};
export const MAX_WEBHOOKS_PER_ACCOUNT = 5;
export const cleanEvents = (input: unknown): WebhookEvent[] => (Array.isArray(input) ? WEBHOOK_EVENTS.filter((e) => input.includes(e)) : []);

// ── Signature ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const SIGNATURE_TOLERANCE_SECONDS = 300;

/** `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">` — the timestamp is signed too, so a captured request cannot be replayed later. */
export function signPayload(secret: string, body: string, at: Date = new Date()): string {
  const t = Math.floor(at.getTime() / 1000);
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`;
}

/** What a receiver does with the header (shipped in the documentation, tested here). */
export function verifySignature(secret: string, body: string, header: string, now: Date = new Date()): boolean {
  const match = /^t=(\d+),v1=([0-9a-f]{64})$/.exec(header);
  if (!match) return false;
  if (Math.abs(now.getTime() / 1000 - Number(match[1])) > SIGNATURE_TOLERANCE_SECONDS) return false;
  const expected = createHmac('sha256', secret).update(`${match[1]}.${body}`).digest();
  const given = Buffer.from(match[2], 'hex');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export const newSecret = (random: Buffer): string => `whsec_${random.toString('hex')}`;

// ── Retries ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

export const MAX_ATTEMPTS = 6;
const BACKOFF_SECONDS = [60, 300, 1800, 7200, 43200];
/** When to try again after the `attempts`-th failure, or null when it is over (the delivery is then FAILED, and can be re-sent by hand). */
export function nextAttemptAt(attempts: number, now: Date = new Date()): Date | null {
  if (attempts >= MAX_ATTEMPTS) return null;
  return new Date(now.getTime() + BACKOFF_SECONDS[Math.min(attempts - 1, BACKOFF_SECONDS.length - 1)] * 1000);
}
/** A webhook that failed this many deliveries in a row is switched off (and says so), instead of hammering a dead address for ever. */
export const DISABLE_AFTER_FAILURES = 20;

// ── Which addresses may be called ─────────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Private, loopback, link-local (cloud metadata), unique-local, multicast, carrier-grade NAT, NAT64, IPv4-compatible and unspecified addresses —
 * the SMTP guard's rule (smtp-host-guard.isNonPublicAddress), which reads IPv6 in its CANONICAL form. The URL parser writes https://[::ffff:127.0.0.1]/
 * as [::ffff:7f00:1]: the dotted-only check this replaced let it through, and with it the cloud metadata address (audit of the Organisation module,
 * 2026-12-11). A host NAME is not an address: false here, its resolution is checked when the call is made (`publicOnlyLookup`).
 */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '').toLowerCase();
  return isIP(ip) !== 0 && isNonPublicAddress(ip);
}

type LookupCallback = (error: NodeJS.ErrnoException | null, address: string | LookupAddress[], family?: number) => void;

/**
 * The `lookup` of the connection that delivers a webhook: the name is resolved ONCE, by the connection itself, and refused if any address is not public.
 * Checking the name first and letting the HTTP client resolve it again left a window (DNS rebinding: public at the check, internal at the connection).
 * `allowPrivate` outside production, where a developer's receiver is local. An IP literal never reaches a lookup: `checkWebhookUrl` refuses it.
 */
export function publicOnlyLookup(allowPrivate: boolean, resolve: typeof dnsLookup = dnsLookup) {
  return (hostname: string, options: LookupOptions | number | undefined, callback: LookupCallback) => {
    const all = typeof options === 'object' && options !== null && options.all === true;
    resolve(hostname, { all: true }, (error, addresses) => {
      if (error) return callback(error, '');
      const list = addresses as unknown as LookupAddress[];
      if (list.length === 0 || (!allowPrivate && list.some((a) => isNonPublicAddress(a.address)))) return callback(Object.assign(new Error('adresse non publique'), { code: 'EHOSTREFUSED' }), '');
      if (all) return callback(null, list);
      callback(null, list[0].address, list[0].family);
    });
  };
}

/**
 * One delivery: a POST, no redirect followed (node's http does not follow them), the answer's body never read, an overall time limit. Resolves with
 * the HTTP status. The connection uses `lookup` (publicOnlyLookup in production).
 */
export function postWebhook(url: URL, headers: Record<string, string>, body: string, timeoutMs: number, lookup: ReturnType<typeof publicOnlyLookup>): Promise<number> {
  const client = url.protocol === 'https:' ? https : http;
  return new Promise((resolve, reject) => {
    const request = client.request(url, { method: 'POST', headers: { ...headers, 'Content-Length': String(Buffer.byteLength(body)) }, lookup: lookup as never, signal: AbortSignal.timeout(timeoutMs) }, (response) => {
      resolve(response.statusCode ?? 0);
      response.destroy();
    });
    request.on('error', (error) => reject((error as Error).name === 'AbortError' ? Object.assign(new Error('délai dépassé'), { name: 'TimeoutError' }) : error));
    request.end(body);
  });
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };
/** The URL as typed: syntax, scheme, credentials, and a host that is not obviously internal. (What a name RESOLVES to is checked by the connection itself: `publicOnlyLookup`.) */
export function checkWebhookUrl(raw: unknown, allowInsecure: boolean): UrlCheck {
  if (typeof raw !== 'string' || raw.length > 2000) return { ok: false, reason: 'Adresse invalide.' };
  let url: URL;
  try { url = new URL(raw.trim()); } catch { return { ok: false, reason: 'Adresse invalide.' }; }
  if (url.protocol !== 'https:' && !(allowInsecure && url.protocol === 'http:')) return { ok: false, reason: 'L’adresse doit commencer par https://.' };
  if (url.username || url.password) return { ok: false, reason: 'L’adresse ne doit contenir ni identifiant ni mot de passe.' };
  if (url.hash) return { ok: false, reason: 'L’adresse ne doit pas contenir de fragment (#).' };
  const host = url.hostname.toLowerCase();
  if (!allowInsecure && (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal') || !host.includes('.') && !isIP(host.replace(/^\[|\]$/g, '')))) return { ok: false, reason: 'L’adresse doit être publique (pas de serveur interne).' };
  if (!allowInsecure && isPrivateAddress(host)) return { ok: false, reason: 'L’adresse doit être publique (pas de serveur interne).' };
  return { ok: true, url };
}

export function buildEnvelope(id: string, event: WebhookEvent, data: Record<string, unknown>, now: Date = new Date()) {
  return { id, type: event, createdAt: now.toISOString(), data };
}
