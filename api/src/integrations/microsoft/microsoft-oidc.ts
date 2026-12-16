import { createHash, createHmac } from 'node:crypto';
import { MICROSOFT_LOGIN_BASE } from './microsoft.config';

/**
 * Proof that the person connecting a Microsoft tenant administers it. The admin-consent redirect alone proves nothing: its `tenant` and `admin_consent`
 * parameters come from the browser, and an app-only token is obtainable for any tenant that once consented, whoever asks. So after the consent, the person
 * signs in to that tenant (authorization code, PKCE, nonce), and the ID token they bring back must name that tenant; the directory must then show them as a
 * Global or Privileged Role Administrator, the only roles that can grant this application's permissions.
 *
 * Pure: no network, no database. The secrets of the sign-in are derived from its single-use state with a server-side key, so nothing more is stored, and
 * someone who intercepts the redirect (state and code) still cannot compute the PKCE verifier.
 */

/** Built-in role template ids able to grant application permissions tenant-wide. */
export const TENANT_CONSENT_ROLES = new Set(['62e90394-69f5-4237-9190-012177145e10', 'e8611ab8-c189-46e8-94e1-60213ab1f814']);

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Clock difference tolerated between Microsoft and this server. */
const CLOCK_SKEW_SECONDS = 300;

export type OidcFlowSecrets = { codeVerifier: string; codeChallenge: string; nonce: string };

export function oidcFlowSecrets(state: string, key: string): OidcFlowSecrets {
  const derive = (label: string) => createHmac('sha256', key).update(`microsoft-oidc:${label}:${state}`).digest('base64url');
  // 32 bytes in base64url: 43 characters, within PKCE's 43-128.
  const codeVerifier = derive('pkce');
  return { codeVerifier, codeChallenge: createHash('sha256').update(codeVerifier).digest('base64url'), nonce: derive('nonce') };
}

/** Sign-in addressed to the tenant being connected: Entra only issues the ID token for an account that signs in there. */
export function adminSignInUrl(input: { clientId: string; redirectUri: string; tenantId: string; state: string; secrets: OidcFlowSecrets }): string {
  const params = new URLSearchParams({
    client_id: input.clientId,
    response_type: 'code',
    response_mode: 'query',
    redirect_uri: input.redirectUri,
    scope: 'openid profile',
    state: input.state,
    nonce: input.secrets.nonce,
    code_challenge: input.secrets.codeChallenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return `${MICROSOFT_LOGIN_BASE}/${input.tenantId}/oauth2/v2.0/authorize?${params.toString()}`;
}

export type IdTokenRefusal = 'MALFORMED' | 'ISSUER' | 'AUDIENCE' | 'TENANT' | 'NONCE' | 'EXPIRED' | 'NOT_YET_VALID' | 'SUBJECT';
export type IdTokenCheck = { ok: true; objectId: string } | { ok: false; reason: IdTokenRefusal };

/**
 * Checks the ID token returned by the token endpoint. Its signature is not verified on purpose: the token was received directly from Microsoft's token
 * endpoint over TLS, in exchange for a code, the client secret and the PKCE verifier, which OpenID Connect Core (§3.1.3.7, rule 6) accepts in place of the
 * signature. Every claim that binds it to this sign-in is checked.
 */
export function checkIdToken(idToken: string, expected: { clientId: string; tenantId: string; nonce: string; nowSeconds: number }): IdTokenCheck {
  let claims: Record<string, unknown>;
  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) return { ok: false, reason: 'MALFORMED' };
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as Record<string, unknown>;
  } catch {
    return { ok: false, reason: 'MALFORMED' };
  }
  if (typeof claims !== 'object' || claims === null) return { ok: false, reason: 'MALFORMED' };
  const tenant = expected.tenantId.toLowerCase();
  const tid = typeof claims.tid === 'string' ? claims.tid.toLowerCase() : '';
  if (tid !== tenant) return { ok: false, reason: 'TENANT' };
  if (claims.iss !== `${MICROSOFT_LOGIN_BASE}/${tid}/v2.0`) return { ok: false, reason: 'ISSUER' };
  const audience = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audience.includes(expected.clientId)) return { ok: false, reason: 'AUDIENCE' };
  if (typeof claims.nonce !== 'string' || claims.nonce !== expected.nonce) return { ok: false, reason: 'NONCE' };
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_SECONDS < expected.nowSeconds) return { ok: false, reason: 'EXPIRED' };
  if (typeof claims.nbf === 'number' && claims.nbf - CLOCK_SKEW_SECONDS > expected.nowSeconds) return { ok: false, reason: 'NOT_YET_VALID' };
  if (typeof claims.oid !== 'string' || !GUID.test(claims.oid)) return { ok: false, reason: 'SUBJECT' };
  return { ok: true, objectId: claims.oid.toLowerCase() };
}

export type RawConsentRoleAssignment = { principalId?: string; roleDefinitionId?: string; directoryScopeId?: string; principal?: { '@odata.type'?: string } | null };

/**
 * Who holds a role able to consent, tenant-wide: the principals assigned directly, and the groups whose members inherit the role. A role scoped to an
 * administrative unit cannot grant tenant-wide consent and does not count.
 */
export function consentRoleHolders(assignments: RawConsentRoleAssignment[]): { principals: Set<string>; groups: string[] } {
  const principals = new Set<string>();
  const groups = new Set<string>();
  for (const assignment of assignments) {
    if (!assignment.principalId || !assignment.roleDefinitionId || !TENANT_CONSENT_ROLES.has(assignment.roleDefinitionId.toLowerCase())) continue;
    if ((assignment.directoryScopeId ?? '/') !== '/') continue;
    const id = assignment.principalId.toLowerCase();
    if ((assignment.principal?.['@odata.type'] ?? '').endsWith('.group')) groups.add(id);
    else principals.add(id);
  }
  return { principals, groups: [...groups] };
}
