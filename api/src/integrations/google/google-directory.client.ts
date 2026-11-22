import { createHash } from 'node:crypto';
import { retryDelayMs } from '../microsoft/microsoft-graph.client';
import { GoogleIntegrationError, type GoogleErrorCode } from './google-errors';
import { isGoogleUserId } from './google-oauth';
import { GOOGLE_USER_FIELDS, type GoogleUser } from './google-user.mapper';
import type { GoogleWorkspaceConfig } from './google.config';

type Fetch = typeof fetch;
type Sleep = (ms: number) => Promise<void>;

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_ATTEMPTS = 4;
const TOKEN_SAFETY_MARGIN_MS = 60_000;
/** Google reports quota exhaustion either as 429 or as 403 with one of these reasons: both are waited out, never shown as a permission problem. */
const RATE_REASONS = new Set(['rateLimitExceeded', 'userRateLimitExceeded', 'quotaExceeded', 'RATE_LIMIT_EXCEEDED']);
const DISABLED_REASONS = new Set(['accessNotConfigured', 'SERVICE_DISABLED']);
/** Below this many people, the selected users are read one by one; above, the whole directory is listed (500 per page) and filtered. */
export const PER_USER_READ_LIMIT = 200;
const PER_USER_CONCURRENCY = 4;
const LIST_PAGE_MAX = 500;

/** What a Directory API call needs: the decrypted refresh token, and a key under which its short-lived access token is cached (the connection id). */
export type GoogleAuth = { key: string; refreshToken: string };
export type TokenGrant = { refreshToken: string | null; scope: string; idToken: string | null };
export type UserPage = { users: GoogleUser[]; nextPageToken: string | null };

type GoogleErrorBody = { error?: string | { code?: number; message?: string; status?: string; errors?: Array<{ reason?: string }> }; error_description?: string };

/**
 * The only place that talks to Google (OAuth token endpoint, revocation, Admin SDK Directory API). Access tokens live in memory for their lifetime
 * and are never persisted, logged or returned; the refresh token is passed in by the caller (decrypted from the database) and never kept here.
 * Logs carry a status and a reason code only: no token, no secret, no personal data.
 */
export class GoogleDirectoryClient {
  private readonly tokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    private readonly config: GoogleWorkspaceConfig,
    private readonly fetchImpl: Fetch = fetch,
    private readonly sleep: Sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    private readonly now: () => number = () => Date.now(),
    private readonly warn: (message: string) => void = () => undefined,
  ) {}

  /** Exchanges the authorization code (+ PKCE verifier) for the grant. An expired or replayed code is INVALID_STATE: the admin relaunches. */
  async exchangeCode(code: string, codeVerifier: string): Promise<TokenGrant & { accessToken: string; expiresIn: number }> {
    const payload = await this.tokenRequest({ grant_type: 'authorization_code', code, code_verifier: codeVerifier, redirect_uri: this.config.redirectUri }, 'INVALID_STATE');
    return { refreshToken: typeof payload.refresh_token === 'string' ? payload.refresh_token : null, scope: String(payload.scope ?? ''), idToken: typeof payload.id_token === 'string' ? payload.id_token : null, accessToken: String(payload.access_token), expiresIn: Number(payload.expires_in ?? 3600) };
  }

  /** Remembers the access token obtained with a fresh grant, so the first directory call after the consent does not refresh again. */
  primeAccessToken(auth: GoogleAuth, accessToken: string, expiresInSeconds: number) {
    this.tokens.set(this.cacheKey(auth), { token: accessToken, expiresAt: this.now() + expiresInSeconds * 1000 });
  }

  /** Best effort: Google forgets the grant. Never throws (a disconnection must succeed even if Google is unreachable or the token already dead). */
  async revoke(token: string): Promise<boolean> {
    try {
      const response = await this.fetchImpl(this.config.endpoints.revoke, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }), signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      // 400 invalid_token: already revoked or expired — the goal (no live grant) is met.
      return response.ok || response.status === 400;
    } catch {
      this.warn('Google token revocation could not be reached.');
      return false;
    }
  }

  forget(auth: GoogleAuth) {
    this.tokens.delete(this.cacheKey(auth));
  }

  /** One page of the Workspace's users (picker). `query` is built by directoryQuery() — never raw user input. */
  async userPage(auth: GoogleAuth, options: { maxResults: number; query?: string | null; pageToken?: string | null }): Promise<UserPage> {
    const params = new URLSearchParams({ customer: 'my_customer', maxResults: String(Math.min(LIST_PAGE_MAX, Math.max(1, options.maxResults))), orderBy: 'email', viewType: 'admin_view', projection: 'basic', fields: `nextPageToken,users(${GOOGLE_USER_FIELDS})` });
    if (options.query) params.set('query', options.query);
    if (options.pageToken) params.set('pageToken', options.pageToken);
    const body = await this.directory<{ users?: GoogleUser[]; nextPageToken?: string }>(auth, `/users?${params.toString()}`, Boolean(options.query));
    return { users: body?.users ?? [], nextPageToken: body?.nextPageToken ?? null };
  }

  /** One user by id, or null when Google says it does not exist (deleted account). */
  async user(auth: GoogleAuth, id: string): Promise<GoogleUser | null> {
    if (!isGoogleUserId(id)) return null;
    const params = new URLSearchParams({ viewType: 'admin_view', projection: 'basic', fields: GOOGLE_USER_FIELDS });
    return this.directory<GoogleUser>(auth, `/users/${id}?${params.toString()}`, false, true);
  }

  /**
   * The given users, and the ids Google says no longer exist. Few ids: read one by one (a 404 is a definite deletion). Many: the whole directory is
   * listed and filtered, which costs one call per 500 people instead of one per person. Either way an error aborts the whole read: a partial answer
   * must never be mistaken for departures.
   */
  async usersByIds(auth: GoogleAuth, ids: string[]): Promise<{ users: GoogleUser[]; notFound: string[] }> {
    const wanted = [...new Set(ids.filter(isGoogleUserId))];
    if (wanted.length === 0) return { users: [], notFound: [] };
    if (wanted.length <= PER_USER_READ_LIMIT) {
      const results = new Map<string, GoogleUser | null>();
      let next = 0;
      const worker = async () => {
        while (next < wanted.length) {
          const id = wanted[next++];
          results.set(id, await this.user(auth, id));
        }
      };
      await Promise.all(Array.from({ length: Math.min(PER_USER_CONCURRENCY, wanted.length) }, worker));
      const users = wanted.flatMap((id) => { const user = results.get(id); return user ? [user] : []; });
      return { users, notFound: wanted.filter((id) => results.get(id) === null) };
    }
    const want = new Set(wanted);
    const users: GoogleUser[] = [];
    let pageToken: string | null = null;
    do {
      const page = await this.userPage(auth, { maxResults: LIST_PAGE_MAX, pageToken });
      users.push(...page.users.filter((user) => user.id && want.has(user.id)));
      pageToken = page.nextPageToken;
    } while (pageToken);
    const found = new Set(users.map((user) => user.id!));
    return { users, notFound: wanted.filter((id) => !found.has(id)) };
  }

  // ── Plumbing ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  private cacheKey(auth: GoogleAuth) {
    // A reconnection changes the refresh token: its fingerprint is part of the key, so an access token of the old grant is never reused.
    return `${auth.key}:${createHash('sha256').update(auth.refreshToken).digest('hex').slice(0, 16)}`;
  }

  private async accessToken(auth: GoogleAuth, forceRefresh: boolean): Promise<string> {
    const key = this.cacheKey(auth);
    const cached = this.tokens.get(key);
    if (!forceRefresh && cached && cached.expiresAt - TOKEN_SAFETY_MARGIN_MS > this.now()) return cached.token;
    const payload = await this.tokenRequest({ grant_type: 'refresh_token', refresh_token: auth.refreshToken }, 'TOKEN_REVOKED');
    this.tokens.set(key, { token: String(payload.access_token), expiresAt: this.now() + Number(payload.expires_in ?? 3600) * 1000 });
    return String(payload.access_token);
  }

  /** `invalidGrant`: what an `invalid_grant` means here — a dead refresh token (TOKEN_REVOKED) or a used/expired authorization code (INVALID_STATE). */
  private async tokenRequest(fields: Record<string, string>, invalidGrant: GoogleErrorCode): Promise<Record<string, unknown>> {
    const body = new URLSearchParams({ ...fields, client_id: this.config.clientId, client_secret: this.config.clientSecret });
    for (let attempt = 0; ; attempt += 1) {
      let response: Response;
      try {
        response = await this.fetchImpl(this.config.endpoints.token, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      } catch (error) {
        if (attempt >= MAX_ATTEMPTS - 1) throw new GoogleIntegrationError(isTimeout(error) ? 'TIMEOUT' : 'GOOGLE_UNAVAILABLE', 504);
        await this.sleep(retryDelayMs(attempt, null));
        continue;
      }
      const payload = (await response.json().catch(() => ({}))) as Record<string, unknown> & GoogleErrorBody;
      if (response.ok && typeof payload.access_token === 'string') return payload;
      if ((response.status === 429 || response.status >= 500) && attempt < MAX_ATTEMPTS - 1) {
        await this.sleep(retryDelayMs(attempt, response.headers.get('retry-after')));
        continue;
      }
      const error = typeof payload.error === 'string' ? payload.error : '';
      this.warn(`Google token endpoint refused a request (status ${response.status}, error ${error || 'n/a'}).`);
      // invalid_client / unauthorized_client: Humely's own OAuth client is wrong (secret rotated, client deleted) — a server matter, not the customer's.
      if (error === 'invalid_client' || error === 'unauthorized_client') throw new GoogleIntegrationError('NOT_CONFIGURED', 503);
      if (error === 'invalid_grant') throw new GoogleIntegrationError(invalidGrant, 401);
      throw new GoogleIntegrationError(response.status === 429 ? 'RATE_LIMITED' : 'GOOGLE_UNAVAILABLE', response.status === 429 ? 429 : 502);
    }
  }

  /** A Directory API GET. `searching`: a 400 means Google did not understand the query. `nullOn404`: a missing user is an answer, not an error. */
  private async directory<T>(auth: GoogleAuth, path: string, searching: boolean, nullOn404 = false): Promise<T | null> {
    let refreshed = false;
    for (let attempt = 0; ; attempt += 1) {
      const token = await this.accessToken(auth, refreshed);
      let response: Response;
      try {
        response = await this.fetchImpl(`${this.config.endpoints.directory}${path}`, { method: 'GET', headers: { authorization: `Bearer ${token}`, accept: 'application/json' }, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      } catch (error) {
        if (attempt >= MAX_ATTEMPTS - 1) throw new GoogleIntegrationError(isTimeout(error) ? 'TIMEOUT' : 'GOOGLE_UNAVAILABLE', 504);
        await this.sleep(retryDelayMs(attempt, null));
        continue;
      }
      if (response.ok) return (await response.json()) as T;
      if (response.status === 401 && !refreshed) {
        // The access token was revoked or expired early: one new one, then give up.
        refreshed = true;
        this.tokens.delete(this.cacheKey(auth));
        await response.arrayBuffer().catch(() => undefined);
        continue;
      }
      const body = (await response.json().catch(() => ({}))) as GoogleErrorBody;
      const detail = typeof body.error === 'object' ? body.error : undefined;
      const reason = detail?.errors?.[0]?.reason ?? detail?.status ?? '';
      if (response.status === 404 && nullOn404) return null;
      const retryable = response.status === 429 || response.status >= 500 || (response.status === 403 && RATE_REASONS.has(reason));
      if (retryable && attempt < MAX_ATTEMPTS - 1) {
        await this.sleep(retryDelayMs(attempt, response.headers.get('retry-after')));
        continue;
      }
      this.warn(`Google Directory API refused a request (status ${response.status}, reason ${reason || 'n/a'}).`);
      throw new GoogleIntegrationError(directoryErrorCode(response.status, reason, searching), response.status === 401 ? 401 : response.status === 400 ? 400 : response.status === 429 ? 429 : response.status >= 500 ? 502 : 403);
    }
  }
}

const isTimeout = (error: unknown) => (error as Error)?.name === 'TimeoutError' || (error as Error)?.name === 'AbortError';

/** Google's answer → a stable code. Exported for the tests. */
export function directoryErrorCode(status: number, reason: string, searching: boolean): GoogleErrorCode {
  if (DISABLED_REASONS.has(reason)) return 'API_DISABLED';
  if (status === 429 || RATE_REASONS.has(reason)) return 'RATE_LIMITED';
  if (status === 401) return 'TOKEN_REVOKED';
  if (status === 403) return 'PERMISSION_DENIED';
  if (status === 400 && searching) return 'INVALID_SEARCH';
  return 'GOOGLE_UNAVAILABLE';
}
