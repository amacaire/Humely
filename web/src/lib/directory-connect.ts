// Pure rules of the « Connecter votre annuaire » journey: what the administrator typed (tenant id or domain), where they are in the
// three steps, and what a failed return from Microsoft / Google means for them. No React here, so each rule is tested on its own.
// The formats are the API's (microsoft-oauth.ts isTenantId, google-oauth.ts isWorkspaceDomain): the screen may be kinder than the server, never looser.

export const TENANT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const TENANT_ID_LENGTH = 36;
const DOMAIN = /^(?=.{3,253}$)((?!-)[a-z0-9-]{1,63}(?<!-)\.)+(xn--[a-z0-9-]+|[a-z]{2,63})$/;

/** What people paste from the Entra portal: spaces, quotes, braces around the identifier. The identifier itself is never altered. */
export function normalizeTenantId(raw: string): string {
  return raw.trim().replace(/^[{"'(]+|[}"')]+$/g, '').trim();
}

export type TenantIdCheck =
  | { state: 'empty' }
  /** Looks like the beginning of an identifier: no reproach while the person is still typing or pasting. */
  | { state: 'partial'; length: number }
  | { state: 'valid'; value: string }
  /** A mail address: the most common confusion. */
  | { state: 'email' }
  /** A domain name (contoso.com): Microsoft accepts it in its own portal, Humely needs the identifier. */
  | { state: 'domain' }
  | { state: 'invalid' };

export function checkTenantId(raw: string): TenantIdCheck {
  const value = normalizeTenantId(raw);
  if (value === '') return { state: 'empty' };
  if (TENANT_ID.test(value)) return { state: 'valid', value };
  if (value.includes('@')) return { state: 'email' };
  if (/^[0-9a-f-]*$/i.test(value) && value.length < TENANT_ID_LENGTH) return { state: 'partial', length: value.length };
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+$/i.test(value)) return { state: 'domain' };
  return { state: 'invalid' };
}

/** Same normalisation as the API (google-oauth.ts): `@Entreprise.fr`, `https://entreprise.fr/` → `entreprise.fr`. */
export function normalizeDomain(raw: string): string {
  return raw.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/^@/, '').replace(/\/+$/, '');
}

export type DomainCheck =
  | { state: 'empty' }
  | { state: 'valid'; value: string }
  /** `alice@entreprise.fr` typed instead of the domain: `suggestion` is what to offer in one click. */
  | { state: 'email'; suggestion: string | null }
  | { state: 'invalid' };

export function checkDomain(raw: string): DomainCheck {
  const value = normalizeDomain(raw);
  if (value === '') return { state: 'empty' };
  if (DOMAIN.test(value)) return { state: 'valid', value };
  if (value.includes('@')) {
    const after = value.slice(value.indexOf('@') + 1);
    return { state: 'email', suggestion: DOMAIN.test(after) ? after : null };
  }
  return { state: 'invalid' };
}

export type StepStatus = 'done' | 'current' | 'todo';

/**
 * The three steps never move on their own: the first is current until the identifier is valid, then the second (the redirection to the provider)
 * is, and the third only exists once the person is back in Humely (the result view). `redirecting` keeps step 2 current while the page leaves.
 */
export function journeyStatuses(input: { identifierValid: boolean; done?: boolean }): [StepStatus, StepStatus, StepStatus] {
  if (input.done) return ['done', 'done', 'done'];
  return input.identifierValid ? ['done', 'current', 'todo'] : ['current', 'todo', 'todo'];
}

export type ConnectFailure = 'denied' | 'rights' | 'unavailable' | 'already' | 'expired' | 'setup' | 'identifier' | 'other';

const FAILURES: Record<string, ConnectFailure> = {
  CONSENT_DENIED: 'denied',
  SCOPE_MISSING: 'denied',
  ADMIN_SIGN_IN_CANCELLED: 'denied',
  ADMIN_PROOF_FAILED: 'rights',
  NOT_TENANT_ADMIN: 'rights',
  ADMIN_PROOF_UNAVAILABLE: 'rights',
  CONSENT_REQUIRED: 'rights',
  PERMISSION_DENIED: 'rights',
  WORKSPACE_REQUIRED: 'rights',
  DOMAIN_MISMATCH: 'rights',
  NOT_ALLOWED: 'rights',
  RATE_LIMITED: 'unavailable',
  GRAPH_UNAVAILABLE: 'unavailable',
  GOOGLE_UNAVAILABLE: 'unavailable',
  TIMEOUT: 'unavailable',
  TENANT_UNAVAILABLE: 'unavailable',
  ALREADY_CONNECTED: 'already',
  TENANT_ALREADY_LINKED: 'already',
  CUSTOMER_ALREADY_LINKED: 'already',
  INVALID_STATE: 'expired',
  STATE_EXPIRED: 'expired',
  NOT_CONFIGURED: 'setup',
  API_DISABLED: 'setup',
  INVALID_TENANT: 'identifier',
  INVALID_DOMAIN: 'identifier',
};

/** The kind of trouble behind a stable API error code, to pick the right title and the right next step. Unknown codes are « other », never a guess. */
export function connectFailure(code: string | null | undefined): ConnectFailure {
  return (code && FAILURES[code]) || 'other';
}

export type DirectoryReturn = { provider: 'microsoft' | 'google'; outcome: 'connected' | 'renewed' | 'error'; code?: string };

/** The parameters the OAuth callback lands with on /employees?directory=1 (api: RETURN_TARGETS). Null when the page was not opened by a return. */
export function readDirectoryReturn(search: string): DirectoryReturn | null {
  const params = new URLSearchParams(search);
  if (params.get('directory') !== '1') return null;
  const microsoftError = params.get('microsoft_error');
  const googleError = params.get('google_error');
  if (googleError) return { provider: 'google', outcome: 'error', code: googleError };
  if (microsoftError) return { provider: 'microsoft', outcome: 'error', code: microsoftError };
  if (params.get('google') === 'connected' || params.get('google') === 'renewed') return { provider: 'google', outcome: params.get('google') as 'connected' | 'renewed' };
  if (params.get('microsoft') === 'connected') return { provider: 'microsoft', outcome: 'connected' };
  return null;
}

/** The address without the parameters of the return, so a refresh does not replay the result. Other parameters are kept. */
export function withoutDirectoryReturn(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of ['directory', 'microsoft', 'microsoft_error', 'google', 'google_error']) params.delete(key);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}
