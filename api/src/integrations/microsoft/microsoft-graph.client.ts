import { MicrosoftIntegrationError, type MicrosoftErrorCode } from './microsoft-errors';
import { GRAPH_APP_SCOPE, MICROSOFT_GRAPH_BASE, MICROSOFT_LOGIN_BASE, type MicrosoftConfig } from './microsoft.config';
import { isAllowedGraphNextLink } from './microsoft-oauth';
import { clientAssertion } from './microsoft-client-assertion';
import { consentRoleHolders, type RawConsentRoleAssignment } from './microsoft-oidc';
import { type GraphUser, GRAPH_USER_SELECT } from './microsoft-user.mapper';

/** Graph accepts at most 15 values in an `id in (…)` filter. */
export const GRAPH_ID_BATCH = 15;
const OBJECT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Splits identifiers into batches, dropping anything that is not a directory object id (defence against OData injection). */
export function idBatches(ids: string[], size = GRAPH_ID_BATCH): string[][] {
  const valid = [...new Set(ids.filter((id) => OBJECT_ID.test(id)))];
  const batches: string[][] = [];
  for (let i = 0; i < valid.length; i += size) batches.push(valid.slice(i, i + size));
  return batches;
}

export function idFilter(batch: string[]): string {
  return `id in (${batch.map((id) => `'${id}'`).join(',')})`;
}

export type GraphPage<T> = { value: T[]; nextLink: string | null };

type Fetch = typeof fetch;
type Sleep = (ms: number) => Promise<void>;

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 4;
const MAX_BACKOFF_MS = 60_000;
const TOKEN_SAFETY_MARGIN_MS = 60_000;
const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
/** Role assignments and group members read to prove an administrator: beyond this many pages, the proof fails rather than running on. */
const MAX_PROOF_PAGES = 200;

/** Exponential backoff with jitter; `Retry-After` (seconds) wins when Microsoft provides it. Capped. */
export function retryDelayMs(attempt: number, retryAfterHeader: string | null, random: () => number = Math.random): number {
  const retryAfter = Number(retryAfterHeader);
  if (retryAfterHeader && Number.isFinite(retryAfter) && retryAfter >= 0) return Math.min(retryAfter * 1000, MAX_BACKOFF_MS);
  const base = 500 * 2 ** attempt;
  return Math.min(base + Math.floor(random() * 250), MAX_BACKOFF_MS);
}

/**
 * The only place that talks to Microsoft identity and Microsoft Graph. Application permissions only (client credentials):
 * an access token is kept in memory for its lifetime and never persisted, logged or returned.
 */
export class MicrosoftGraphClient {
  private readonly tokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    protected readonly config: MicrosoftConfig,
    private readonly fetchImpl: Fetch = fetch,
    private readonly sleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    private readonly now: () => number = () => Date.now(),
    /** Warnings carry no secret and no personal data: only a status and a request identifier. */
    private readonly warn: (message: string) => void = () => undefined,
  ) {}

  /** Tenant display name, used to show the admin which directory is connected. */
  async organizationName(tenantId: string): Promise<string> {
    const page = await this.getPage<{ displayName?: string | null }>(tenantId, `${MICROSOFT_GRAPH_BASE}/organization?$select=displayName`);
    return page.value[0]?.displayName?.trim() || 'Annuaire Microsoft 365';
  }

  /** One page of users, for the picker. `filter` is an OData expression built by the caller with escaped values. `nextLink` continues a previous page. */
  async userPage(tenantId: string, options: { top: number; filter?: string; nextLink?: string | null }): Promise<GraphPage<GraphUser>> {
    if (options.nextLink) return this.getPage<GraphUser>(tenantId, options.nextLink);
    const params = new URLSearchParams({ $select: GRAPH_USER_SELECT, $top: String(options.top) });
    if (options.filter) params.set('$filter', options.filter);
    return this.getPage<GraphUser>(tenantId, `${MICROSOFT_GRAPH_BASE}/users?${params.toString()}`);
  }

  /** The selected users only, read in batches. Users no longer in the directory are simply absent from the result. */
  async usersByIds(tenantId: string, ids: string[]): Promise<GraphUser[]> {
    const users: GraphUser[] = [];
    for (const batch of idBatches(ids)) {
      const params = new URLSearchParams({ $select: GRAPH_USER_SELECT, $filter: idFilter(batch), $top: String(GRAPH_ID_BATCH) });
      const page = await this.getPage<GraphUser>(tenantId, `${MICROSOFT_GRAPH_BASE}/users?${params.toString()}`);
      users.push(...page.value);
    }
    return users;
  }

  protected async getPage<T>(tenantId: string, url: string): Promise<GraphPage<T>> {
    const body = await this.request<{ value?: T[]; '@odata.nextLink'?: string }>(tenantId, url, { method: 'GET' });
    const next = body['@odata.nextLink'] ?? null;
    // A next page is only followed when it is a genuine Graph user page; anything else stops the pagination.
    if (next !== null && !this.isAllowedNextLink(next)) {
      this.warn('Microsoft Graph returned an unexpected nextLink; pagination stopped.');
      throw new MicrosoftIntegrationError('GRAPH_UNAVAILABLE', 502);
    }
    return { value: body.value ?? [], nextLink: next };
  }

  /** Which continuation links this client may follow. Overridable: a client reading other endpoints has its own narrow list. */
  protected isAllowedNextLink(url: string): boolean {
    return isAllowedGraphNextLink(url);
  }

  protected get loginBase(): string {
    return MICROSOFT_LOGIN_BASE;
  }

  protected async accessToken(tenantId: string, forceRefresh = false): Promise<string> {
    const cached = this.tokens.get(tenantId);
    if (!forceRefresh && cached && cached.expiresAt - TOKEN_SAFETY_MARGIN_MS > this.now()) return cached.token;

    const tokenUrl = `${this.loginBase}/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
    const response = await this.send(tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        ...this.clientAuthentication(tokenUrl),
        scope: GRAPH_APP_SCOPE,
        grant_type: 'client_credentials',
      }),
    }, 'token');

    const payload = (await response.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_codes?: number[] };
    if (!response.ok || !payload.access_token) {
      throw new MicrosoftIntegrationError(this.tokenErrorCode(response.status, payload), response.status >= 500 ? 502 : 403);
    }
    const expiresInMs = (payload.expires_in ?? 3600) * 1000;
    this.tokens.set(tenantId, { token: payload.access_token, expiresAt: this.now() + expiresInMs });
    return payload.access_token;
  }

  /**
   * Redeems the authorization code of an administrator's sign-in (confidential client and PKCE) and returns only the ID token, which is read once to prove
   * who signed in, then dropped: never stored, logged or returned. No access token is requested beyond `openid profile`.
   */
  async redeemSignInCode(tenantId: string, input: { code: string; redirectUri: string; codeVerifier: string }): Promise<string> {
    const tokenUrl = `${this.loginBase}/${encodeURIComponent(tenantId)}/oauth2/v2.0/token`;
    const response = await this.send(tokenUrl, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: this.config.clientId,
        ...this.clientAuthentication(tokenUrl),
        grant_type: 'authorization_code',
        code: input.code,
        redirect_uri: input.redirectUri,
        code_verifier: input.codeVerifier,
        scope: 'openid profile',
      }),
    }, 'token');
    const payload = (await response.json().catch(() => ({}))) as { id_token?: unknown };
    if (!response.ok || typeof payload.id_token !== 'string') {
      throw new MicrosoftIntegrationError(response.status >= 500 ? 'GRAPH_UNAVAILABLE' : 'CONSENT_DENIED', response.status >= 500 ? 502 : 403);
    }
    return payload.id_token;
  }

  /** How this application proves itself to Microsoft: a fresh certificate assertion when a certificate is configured (SEC-05), the client secret otherwise. */
  private clientAuthentication(tokenUrl: string): Record<string, string> {
    if (this.config.certificate) {
      return { client_assertion_type: 'urn:ietf:params:oauth:client-assertion-type:jwt-bearer', client_assertion: clientAssertion({ ...this.config.certificate, clientId: this.config.clientId, tokenUrl, nowSeconds: Math.floor(this.now() / 1000) }) };
    }
    if (!this.config.clientSecret) throw new MicrosoftIntegrationError('NOT_CONFIGURED', 503);
    return { client_secret: this.config.clientSecret };
  }

  /** Graph root this client reads. Overridden by a client pointed at a test stand-in. */
  protected get graphRoot(): string {
    return MICROSOFT_GRAPH_BASE;
  }

  /**
   * Does this user of the tenant hold, right now and tenant-wide, a role able to grant application permissions (Global or Privileged Role Administrator),
   * directly or through a role-assignable group? Read with the application's own token: it needs RoleManagement.Read.Directory, and a refusal is thrown
   * as such, never read as "no".
   */
  async tenantConsentAdmin(tenantId: string, userObjectId: string): Promise<boolean> {
    const user = userObjectId.toLowerCase();
    const assignments = await this.allPages<RawConsentRoleAssignment>(tenantId, `${this.graphRoot}/roleManagement/directory/roleAssignments?$expand=principal`, '/roleManagement/directory/roleAssignments');
    const { principals, groups } = consentRoleHolders(assignments);
    if (principals.has(user)) return true;
    for (const groupId of groups) {
      if (!OBJECT_ID.test(groupId)) continue;
      const members = await this.allPages<{ id?: string }>(tenantId, `${this.graphRoot}/groups/${groupId}/transitiveMembers`, `/groups/${groupId}/transitiveMembers`);
      if (members.some((member) => member.id?.toLowerCase() === user)) return true;
    }
    return false;
  }

  /** Every page of one endpoint. A continuation link is followed only on the same origin and the same endpoint, and the number of pages is bounded. */
  private async allPages<T>(tenantId: string, firstUrl: string, endpoint: string): Promise<T[]> {
    const root = new URL(this.graphRoot);
    const items: T[] = [];
    let url: string | null = firstUrl;
    for (let page = 0; url; page += 1) {
      if (page >= MAX_PROOF_PAGES) throw new MicrosoftIntegrationError('GRAPH_UNAVAILABLE', 502);
      const body: { value?: T[]; '@odata.nextLink'?: string } = await this.request(tenantId, url, { method: 'GET' });
      items.push(...(body.value ?? []));
      const next: string | null = body['@odata.nextLink'] ?? null;
      if (next !== null) {
        let parsed: URL;
        try {
          parsed = new URL(next);
        } catch {
          throw new MicrosoftIntegrationError('GRAPH_UNAVAILABLE', 502);
        }
        if (parsed.origin !== root.origin || !parsed.pathname.startsWith(`${root.pathname}${endpoint}`)) {
          this.warn('Microsoft Graph returned an unexpected nextLink; pagination stopped.');
          throw new MicrosoftIntegrationError('GRAPH_UNAVAILABLE', 502);
        }
      }
      url = next;
    }
    return items;
  }

  protected async request<T>(tenantId: string, url: string, init: { method: 'GET' }): Promise<T> {
    let refreshed = false;
    for (;;) {
      const token = await this.accessToken(tenantId, refreshed);
      const response = await this.send(url, { ...init, headers: { authorization: `Bearer ${token}`, accept: 'application/json' } }, 'graph');
      if (response.status === 401 && !refreshed) {
        // The token may have been revoked or expired early: fetch a new one once, then give up.
        refreshed = true;
        this.tokens.delete(tenantId);
        continue;
      }
      if (!response.ok) throw await this.graphError(response);
      return (await response.json()) as T;
    }
  }

  /** Single place for timeouts and retries. Only idempotent reads and the token request come through here. */
  private async send(url: string, init: RequestInit, label: 'token' | 'graph'): Promise<Response> {
    let lastStatus: number | null = null;
    let lastRequestId: string | undefined;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt += 1) {
      try {
        const response = await this.fetchImpl(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
        lastStatus = response.status;
        lastRequestId = response.headers.get('request-id') ?? response.headers.get('client-request-id') ?? undefined;
        if (!RETRYABLE_STATUS.has(response.status) || attempt === MAX_ATTEMPTS - 1) return response;
        // Drain the body so the connection can be reused before waiting.
        await response.arrayBuffer().catch(() => undefined);
        await this.sleep(retryDelayMs(attempt, response.headers.get('retry-after')));
      } catch (error) {
        const timedOut = (error as Error).name === 'TimeoutError' || (error as Error).name === 'AbortError';
        if (attempt === MAX_ATTEMPTS - 1) throw new MicrosoftIntegrationError(timedOut ? 'TIMEOUT' : 'GRAPH_UNAVAILABLE', 504);
        await this.sleep(retryDelayMs(attempt, null));
      }
    }
    // Only reached when every attempt got a retryable status.
    this.warn(`Microsoft ${label} request kept failing (status ${lastStatus}, request-id ${lastRequestId ?? 'n/a'}).`);
    throw new MicrosoftIntegrationError(lastStatus === 429 ? 'RATE_LIMITED' : 'GRAPH_UNAVAILABLE', lastStatus === 429 ? 429 : 503, lastRequestId);
  }

  protected async graphError(response: Response): Promise<MicrosoftIntegrationError> {
    const requestId = response.headers.get('request-id') ?? undefined;
    this.warn(`Microsoft Graph refused a request (status ${response.status}, request-id ${requestId ?? 'n/a'}).`);
    const code: MicrosoftErrorCode =
      response.status === 401 || response.status === 403 ? 'PERMISSION_DENIED'
      : response.status === 404 ? 'TENANT_UNAVAILABLE'
      : 'GRAPH_UNAVAILABLE';
    return new MicrosoftIntegrationError(code, response.status === 404 ? 404 : 403, requestId);
  }

  private tokenErrorCode(status: number, payload: { error?: string; error_codes?: number[] }): MicrosoftErrorCode {
    const codes = payload.error_codes ?? [];
    // 7000215 / 7000222: the application secret is wrong or expired on the Humely side.
    if (codes.includes(7000215) || codes.includes(7000222)) return 'NOT_CONFIGURED';
    // 65001 / 65004 / 700016: the admin has not consented, or the application is not present in this tenant.
    if (codes.includes(65001) || codes.includes(65004) || codes.includes(700016)) return 'CONSENT_REQUIRED';
    // 90002: the tenant does not exist (anymore).
    if (codes.includes(90002)) return 'TENANT_UNAVAILABLE';
    if (status >= 500) return 'GRAPH_UNAVAILABLE';
    return payload.error === 'unauthorized_client' ? 'CONSENT_REQUIRED' : 'TENANT_UNAVAILABLE';
  }
}
