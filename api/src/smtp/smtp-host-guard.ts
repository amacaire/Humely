// Pure module (Jest-testable, no Nest import): which SMTP hosts an organisation may make this server connect to.
//
// An organisation's administrator types the SMTP host. Without a rule, "127.0.0.1:6379" or a cloud metadata address made the API open
// a TCP connection inside its own network, and the connection test's answer (refused / timed out / reached) mapped which internal ports
// were open — a server-side request forgery (CWE-918). In production a host must resolve to public addresses only. Development and the
// smoke tests use a local fake SMTP: private addresses are allowed outside production, or explicitly with SMTP_ALLOW_PRIVATE_HOSTS=true
// (an on-premises deployment whose relay sits on the private network).

import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

function ipv4Parts(ip: string): number[] | null {
  const parts = ip.split('.').map(Number);
  return parts.length === 4 && parts.every((p) => Number.isInteger(p) && p >= 0 && p <= 255) ? parts : null;
}

/** Loopback, private, link-local (cloud metadata), carrier-grade NAT, benchmarking, multicast, reserved — anything not on the Internet. */
export function isNonPublicAddress(ip: string): boolean {
  const lower = ip.toLowerCase();
  const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(lower);
  if (mapped) return isNonPublicAddress(mapped[1]);
  const v4 = ipv4Parts(lower);
  if (v4) {
    const [a, b] = v4;
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0 && v4[2] === 0)
      || (a === 198 && (b === 18 || b === 19));
  }
  if (isIP(lower) === 6) {
    // Canonical form first: 0:0:0:0:0:0:0:1 is ::1, and an IPv4 address mapped into IPv6 is written ::ffff:7f00:1 whatever the input.
    const canonical = new URL(`http://[${lower}]`).hostname.slice(1, -1);
    const hexMapped = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(canonical);
    if (hexMapped) {
      const [hi, lo] = [parseInt(hexMapped[1], 16), parseInt(hexMapped[2], 16)];
      return isNonPublicAddress(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    // ::/96 (IPv4-compatible, deprecated) and the other special prefixes are never a public mail server.
    return canonical === '::' || canonical === '::1' || /^::[0-9a-f]{1,4}(:[0-9a-f]{1,4})?$/.test(canonical) || /^f[cd]/.test(canonical) || /^fe[89ab]/.test(canonical) || /^ff/.test(canonical) || /^64:ff9b:/.test(canonical);
  }
  return true; // not an IP address at all: never treated as public
}

export function privateSmtpHostsAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.SMTP_ALLOW_PRIVATE_HOSTS === 'true' || env.NODE_ENV !== 'production';
}

export class SmtpHostRefused extends Error {
  /** Read by friendlySmtpError (smtp-errors.ts), like nodemailer's own error codes. */
  readonly code = 'SMTP_HOST_REFUSED';
}

/** Where to actually open the connection. `servername`: the name the TLS certificate is checked against, when the connection goes to an
 * address resolved here rather than to the name itself. */
export type SmtpTarget = { connectHost: string; servername?: string };

const REFUSED = 'Cet hôte SMTP désigne un réseau interne : utilisez l’adresse publique de votre serveur d’envoi.';

/**
 * Resolves the host ONCE, checks every address, and returns the address to connect to. Connecting to that very address (instead of handing
 * the name back to nodemailer, which would resolve it again) closes the DNS-rebinding window: a name that answers a public address to the
 * check and an internal one to the connection. A name that does not resolve now is refused here, never left to a second resolution.
 * Outside production (or with SMTP_ALLOW_PRIVATE_HOSTS=true) the host is used as it is.
 */
export async function resolveSmtpTarget(host: string, env: NodeJS.ProcessEnv = process.env, resolve: (h: string) => Promise<string[]> = defaultResolve): Promise<SmtpTarget> {
  if (privateSmtpHostsAllowed(env)) return { connectHost: host };
  const name = host.trim().replace(/^\[|\]$/g, '');
  if (!name || /^localhost\.?$/i.test(name) || /\.(localhost|local|internal)\.?$/i.test(name)) throw new SmtpHostRefused(REFUSED);
  if (isIP(name)) {
    if (isNonPublicAddress(name)) throw new SmtpHostRefused(REFUSED);
    return { connectHost: name };
  }
  const addresses = await resolve(name).catch(() => []);
  if (addresses.length === 0) throw Object.assign(new Error(`SMTP host ${name} does not resolve`), { code: 'ENOTFOUND' });
  if (addresses.some(isNonPublicAddress)) throw new SmtpHostRefused(REFUSED);
  return { connectHost: addresses[0], servername: name };
}

/** The same rule, as a check (saving the settings). */
export async function assertSmtpHostAllowed(host: string, env: NodeJS.ProcessEnv = process.env, resolve: (h: string) => Promise<string[]> = defaultResolve): Promise<void> {
  try {
    await resolveSmtpTarget(host, env, resolve);
  } catch (error) {
    // Unresolvable when saved: the connection test says so with its usual message; only an internal address is refused here.
    if (!(error instanceof SmtpHostRefused)) return;
    throw error;
  }
}

async function defaultResolve(host: string): Promise<string[]> {
  return (await lookup(host, { all: true })).map((a) => a.address);
}
