// Pure (Jest-testable): webhooks of the partner API — which events exist, how a delivery is SIGNED (so the receiver knows it comes from Humely and
// was not replayed), when a failed delivery is retried, and which URLs may be called at all.
//
// The URL rule matters: a webhook makes OUR server call an address chosen by a customer. Without a guard it is a way to reach what only the server
// can reach (the database, cloud metadata, the intranet). In production only HTTPS to a public address is allowed; outside production http and
// local addresses are accepted so that a developer can test against a local receiver.

import { createHmac, timingSafeEqual } from 'node:crypto';
import { isIP } from 'node:net';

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

/** Private, loopback, link-local, unique-local, multicast, carrier-grade NAT, documentation and unspecified addresses (IPv4 and IPv6). */
export function isPrivateAddress(address: string): boolean {
  const ip = address.replace(/^\[|\]$/g, '').toLowerCase();
  const version = isIP(ip);
  if (version === 4) {
    const [a, b] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (version === 6) {
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(ip);
    if (mapped) return isPrivateAddress(mapped[1]);
    return ip === '::' || ip === '::1' || ip.startsWith('fc') || ip.startsWith('fd') || ip.startsWith('fe8') || ip.startsWith('fe9') || ip.startsWith('fea') || ip.startsWith('feb') || ip.startsWith('ff');
  }
  return false;
}

export type UrlCheck = { ok: true; url: URL } | { ok: false; reason: string };
/** The URL as typed: syntax, scheme, credentials, and a host that is not obviously internal. (The server also checks what the name RESOLVES to before each call.) */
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
