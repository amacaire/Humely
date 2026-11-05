// Pure (Jest-testable): the tenant lock of a browser TAB.
//
// A session lives in the browser's localStorage, shared by every tab: switching organisation in one tab re-issues the token for ALL of them,
// while the other tabs still SHOW the previous client. A request sent from such a tab would silently act on the new tenant — a campaign
// launched, a member removed, a setting changed for a client the person is not looking at. So every authenticated request of the web app says
// which organisation its tab believes it is in (the `X-Expected-Tenant` header, a UUID), and the API refuses — 409 TENANT_MISMATCH — when the
// token points elsewhere. The header is a safety net for OUR interface, never a proof of access: authorisation is still the token's and the
// database's. Absent or malformed header = no lock (scripts, public pages, older clients).

export const EXPECTED_TENANT_HEADER = 'x-expected-tenant';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The organisation the tab expects, from a header value (a string, or the first of several), or null when there is none to honour. */
export function expectedTenantFrom(header: string | string[] | undefined): string | null {
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return UUID.test(trimmed) ? trimmed.toLowerCase() : null;
}

/** True when the tab expects an organisation and the session is for another one. */
export function tenantMismatch(expected: string | null, sessionTenant: string | null | undefined): boolean {
  if (!expected || !sessionTenant) return false;
  return expected !== sessionTenant.toLowerCase();
}

export const TENANT_MISMATCH_MESSAGE = 'L’organisation active a changé dans un autre onglet. Rechargez cette page pour continuer sur la bonne organisation.';
