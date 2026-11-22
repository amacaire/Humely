import { createHash, createHmac } from 'node:crypto';
import { GOOGLE_SCOPES, type GoogleWorkspaceConfig } from './google.config';

// Pure helpers of the Google Workspace connection (no Nest, no database): Jest loads them directly.
// The single-use OAuth state itself (random, hashed at rest) is the Microsoft one: integrations/microsoft/microsoft-oauth.ts.

/** A Workspace primary domain as an administrator would type it: "entreprise.fr", "@entreprise.fr", "https://entreprise.fr/" all become "entreprise.fr". */
export function normalizeDomain(input: string): string {
  return input.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^@/, '').replace(/\/+$/, '');
}

const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
/** Hostname rules (RFC 1123), at least two labels, a letter-only top-level label (no IP address). Unicode domains must be typed in their xn-- form. */
export function isWorkspaceDomain(value: unknown): value is string {
  if (typeof value !== 'string' || value.length < 3 || value.length > 253) return false;
  const labels = value.split('.');
  if (labels.length < 2 || !labels.every((label) => LABEL.test(label))) return false;
  return /^(xn--[a-z0-9-]+|[a-z]{2,63})$/.test(labels[labels.length - 1]);
}

const b64url = (buffer: Buffer) => buffer.toString('base64url');

/**
 * PKCE (RFC 7636) on top of the client secret: even a leaked authorization code (browser history, a proxy log) cannot be exchanged without the
 * verifier. The verifier is derived from the state with a server secret, so nothing more has to be stored: only the holder of the state AND
 * the server can rebuild it. 32 bytes → 43 base64url characters, the RFC minimum.
 */
export function pkceVerifier(state: string, secret: string): string {
  return b64url(createHmac('sha256', secret).update(`google-workspace-pkce:${state}`).digest());
}

export function pkceChallenge(verifier: string): string {
  return b64url(createHash('sha256').update(verifier).digest());
}

/**
 * Google's consent page for the Workspace administrator. `access_type=offline` + `prompt=consent`: a refresh token every time (the directory is read
 * later, by the scheduler, with nobody signed in). `hd` restricts the account chooser to the typed domain; the callback still checks it, since `hd`
 * is only a hint. `include_granted_scopes=false`: the grant is exactly the scopes listed, never older ones of the same account.
 */
export function authorizationUrl(config: GoogleWorkspaceConfig, input: { state: string; domain: string; codeChallenge: string }): string {
  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: 'code',
    scope: GOOGLE_SCOPES.join(' '),
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'false',
    state: input.state,
    hd: input.domain,
    code_challenge: input.codeChallenge,
    code_challenge_method: 'S256',
  });
  return `${config.endpoints.authorize}?${params.toString()}`;
}

/** Granular consent: the administrator may untick a scope on Google's page. The grant is only usable when every needed scope was really granted. */
export function hasScope(granted: string | null | undefined, scope: string): boolean {
  return (granted ?? '').split(/\s+/).includes(scope);
}

export type IdTokenClaims = { email: string | null; emailVerified: boolean; hd: string | null; sub: string | null };

/**
 * Reads the claims of the ID token returned by the token endpoint. Its signature is not checked on purpose: it comes straight from Google's token
 * endpoint over TLS, in exchange for our own code and secret, which Google documents as sufficient. A malformed token yields empty claims.
 */
export function idTokenClaims(idToken: string | null | undefined): IdTokenClaims {
  const empty: IdTokenClaims = { email: null, emailVerified: false, hd: null, sub: null };
  const payload = idToken?.split('.')[1];
  if (!payload) return empty;
  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<string, unknown>;
    return {
      email: typeof claims.email === 'string' ? claims.email.toLowerCase() : null,
      emailVerified: claims.email_verified === true || claims.email_verified === 'true',
      hd: typeof claims.hd === 'string' ? claims.hd.toLowerCase() : null,
      sub: typeof claims.sub === 'string' ? claims.sub : null,
    };
  } catch {
    return empty;
  }
}

/**
 * Which Workspace the consenting account belongs to, against the domain the administrator typed. No `hd` = a personal Google account (gmail.com),
 * which has no directory. The typed domain may be the primary domain (`hd`) or the domain of the administrator's own address (a secondary domain).
 */
export function checkWorkspaceAccount(expectedDomain: string, claims: IdTokenClaims): 'OK' | 'WORKSPACE_REQUIRED' | 'DOMAIN_MISMATCH' {
  if (!claims.hd) return 'WORKSPACE_REQUIRED';
  const emailDomain = claims.email?.split('@')[1] ?? null;
  return claims.hd === expectedDomain || (claims.emailVerified && emailDomain === expectedDomain) ? 'OK' : 'DOMAIN_MISMATCH';
}

/** Google user ids are decimal strings (21 digits today). Anything else is refused before it reaches a URL. */
export function isGoogleUserId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{1,32}$/.test(value);
}

/** Workspace customer ids, e.g. "C03az79cb". */
export function isCustomerId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9]{3,64}$/.test(value);
}

/** Directory API page tokens are opaque; only their character set and size are checked (they travel as a query parameter, never as a URL to follow). */
export function isPageToken(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_\-=.~+/]{1,2048}$/.test(value);
}

/**
 * The search box → a Directory API `query`. Google has no OR between fields: something that looks like an address searches the address
 * (`email:jean.dupont*`), anything else searches the name, every word as a prefix (`name:jean* name:dup*` = both words). Characters outside
 * letters, digits and . _ - @ are dropped, so a typed value can never change the query's structure. Null = nothing usable to search.
 */
export function directoryQuery(term: string | null | undefined): string | null {
  const clean = (term ?? '').normalize('NFC').replace(/[^\p{L}\p{N}@._\-\s]/gu, ' ').trim().replace(/\s+/g, ' ').slice(0, 100);
  if (!clean) return null;
  if (clean.includes('@') || (/^[\p{L}\p{N}._-]+$/u.test(clean) && /[._]/.test(clean))) {
    const prefix = clean.replace(/\s/g, '');
    return prefix ? `email:${prefix}*` : null;
  }
  const words = clean.split(' ').filter((word) => /[\p{L}\p{N}]/u.test(word)).slice(0, 4);
  return words.length ? words.map((word) => `name:${word}*`).join(' ') : null;
}
