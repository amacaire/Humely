import { IS_ADMIN_SURFACE, LOGIN_PATH } from './app-surface';

// Unset or empty (the admin console's LAN build, docs/admin-console.md): the API on the same host as the page, port 3001 —
// so one build works from localhost and from the machine's network address alike.
const API_URL = process.env.NEXT_PUBLIC_API_URL
  || (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

/** The API origin without the /api/v1 suffix — used by pages that link to non-API routes served
 * by the same backend (the Outlook add-in manifest/icons, for instance). */
export function getApiOrigin() {
  return API_URL.replace(/\/api\/v1\/?$/, '');
}

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  /** The two parts as typed (absent in sessions stored before they existed). */
  firstName?: string;
  lastName?: string;
  role: Role;
  tenantId: string;
  isPlatformAdmin?: boolean;
  canCreateOrganizations?: boolean;
  mfaEnabled?: boolean;
  permissions: string[];
};

/** What POST /auth/login can return besides a full session — a two-step challenge, either because
 * the account has MFA enabled (mfaRequired) or because the organization requires it and this
 * account hasn't configured it yet (mfaSetupRequired). */
export type LoginResult =
  | { accessToken: string; user: AuthUser }
  | { mfaRequired: true; mfaToken: string }
  | { mfaSetupRequired: true; mfaToken: string };

const TOKEN_KEY = 'humely_access_token';
const USER_KEY = 'humely_user';

export function getAccessToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

// ── The tab's tenant lock ──────────────────────────────────────────────────────────────────────────────────────────────────────────────
// The session is shared by every tab (localStorage). This tab remembers which organisation IT was showing when it loaded (or last switched to
// itself) and says so on every authenticated request (`X-Expected-Tenant`); the API refuses with 409 TENANT_MISMATCH when another tab has moved
// the session elsewhere (api/src/auth/tenant-expectation.ts). Read ONCE at load — never from localStorage later, which is exactly what another
// tab changes.
const TENANT_HEADER = 'X-Expected-Tenant';
let expectedTenantId: string | null = typeof window !== 'undefined' ? (getStoredUser()?.tenantId ?? null) : null;
export const getExpectedTenant = () => expectedTenantId;
export function setExpectedTenant(id: string | null) { expectedTenantId = id; }
/** Fired when the API says this tab is on the wrong organisation (409 TENANT_MISMATCH). */
export const TENANT_MISMATCH_EVENT = 'humely:tenant-mismatch';
/** A request was refused (403): the member's rights may have changed since the session was read — the auth context re-reads them (lib/auth-context.tsx). */
export const PERMISSIONS_STALE_EVENT = 'humely:permissions-stale';
function noteTenantMismatch(status: number, code?: string) {
  if (status === 409 && code === 'TENANT_MISMATCH' && typeof window !== 'undefined') window.dispatchEvent(new Event(TENANT_MISMATCH_EVENT));
}
/** `Authorization` plus the tab's tenant lock — for every authenticated fetch, including downloads made outside apiFetch. */
export function bearerHeaders(token: string | null): Record<string, string> {
  if (!token) return {};
  return { Authorization: `Bearer ${token}`, ...(expectedTenantId ? { [TENANT_HEADER]: expectedTenantId } : {}) };
}

/** An error from the API that keeps its HTTP status, so screens can show a friendly, status-based message (see lib/training.ts friendlyError). */
export class HttpError extends Error {
  /** `fields`: the API's validation errors per field ({ property: message }), when the body was rejected. */
  constructor(message: string, readonly status: number, readonly code?: string, readonly fields?: Record<string, string>, readonly details?: Record<string, unknown>) {
    super(message);
    this.name = 'HttpError';
  }
}

/** Fired after a session is stored so the AuthProvider (mounted before the login page ran) picks up the new user without a reload. */
export const SESSION_STORED_EVENT = 'humely:session-stored';

export function storeSession(session: { accessToken: string; user: AuthUser }) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, session.accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(session.user));
  // This tab itself signed in or switched: it now believes it is in that organisation.
  expectedTenantId = session.user.tenantId ?? null;
  window.dispatchEvent(new Event(SESSION_STORED_EVENT));
}

const LOGIN_NOTICE_KEY = 'humely_login_notice';

/** Why a session was ended on purpose — said once on the sign-in page. */
export type LoginNotice = 'mfa-required' | 'session-revoked' | 'password-reset' | 'email-changed' | 'session-expired';

/** Ends the session and opens the sign-in page with the reason. */
export function sendToLogin(notice: LoginNotice) {
  if (typeof window === 'undefined') return;
  clearSession();
  try { window.sessionStorage.setItem(LOGIN_NOTICE_KEY, notice); } catch { /* private mode: the login page simply shows no notice */ }
  // A full page load on purpose (outside React): it also drops every cached query of the session that just ended.
  if (!window.location.pathname.startsWith(LOGIN_PATH)) window.location.assign(LOGIN_PATH);
}

/** The organisation requires MFA: signing in starts the enrollment. */
export const sendToLoginForMfa = () => sendToLogin('mfa-required');

/** Leaves a reason for the sign-in page without navigating (the caller navigates, e.g. after a password reset). */
export function setLoginNotice(notice: LoginNotice) {
  try { window.sessionStorage.setItem(LOGIN_NOTICE_KEY, notice); } catch { /* the sign-in page simply shows no notice */ }
}

/** Read once by the sign-in page. */
export function takeLoginNotice(): string | null {
  try {
    const v = window.sessionStorage.getItem(LOGIN_NOTICE_KEY);
    window.sessionStorage.removeItem(LOGIN_NOTICE_KEY);
    return v;
  } catch {
    return null;
  }
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
  expectedTenantId = null;
}

/** The HttpError for a refused response, after the session side effects every authenticated call shares (tenant mismatch, stale rights, ended session). */
async function failure(response: Response, clearOn401: boolean) {
  const body = await response.json().catch(() => null);
  noteTenantMismatch(response.status, body?.code);
  if (response.status === 403 && typeof window !== 'undefined') window.dispatchEvent(new Event(PERMISSIONS_STALE_EVENT));
  if (response.status === 401 && clearOn401 && typeof window !== 'undefined') {
    clearSession();
    // The organisation now requires MFA and this account has none: back to sign-in, where enrollment starts.
    if (body?.code === 'MFA_SETUP_REQUIRED') sendToLoginForMfa();
    // The sign-in address was corrected or the password reset: this session is over — say why on the sign-in page.
    if (body?.code === 'SESSION_REVOKED') sendToLogin('session-revoked');
    // The admin console's session is short-lived (4 h by default): when it ends, back to the console's sign-in.
    else if (IS_ADMIN_SURFACE) sendToLogin('session-expired');
  }
  return new HttpError(body?.message ?? 'Une erreur est survenue', response.status, body?.code, body?.fields, body?.details);
}

async function fetchWithBearer<T>(path: string, options: RequestInit, token: string | null, clearOn401: boolean) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...bearerHeaders(token),
      ...options.headers,
    },
  });

  if (!response.ok) throw await failure(response, clearOn401);

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

export async function apiFetch<T>(path: string, options: RequestInit = {}) {
  return fetchWithBearer<T>(path, options, getAccessToken(), true);
}

/**
 * Like apiFetch, for a call whose 401 is the person's own wrong answer (a mistyped password asked again before a sensitive action), not an expired session: the error is thrown
 * to the caller and the session is left alone. apiFetch would clear it, and the next page would send the person back to the sign-in.
 */
export async function apiFetchKeepSession<T>(path: string, options: RequestInit = {}) {
  return fetchWithBearer<T>(path, options, getAccessToken(), false);
}

/**
 * A file from an authenticated route (GET or POST with a JSON body): the bytes, the name the API gave in Content-Disposition, and the headers.
 * Errors are the API's own, as with apiFetch, so a refusal (expired right, missing release) is told in its words, not as a broken download.
 */
export async function apiDownload(path: string, options: RequestInit = {}): Promise<{ blob: Blob; fileName: string | null; headers: Headers }> {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...(options.body ? { 'Content-Type': 'application/json' } : {}), ...bearerHeaders(getAccessToken()), ...options.headers },
  });
  if (!response.ok) throw await failure(response, true);
  const fileName = /filename="([^"]+)"/.exec(response.headers.get('content-disposition') ?? '')?.[1] ?? null;
  return { blob: await response.blob(), fileName, headers: response.headers };
}

/** Hands bytes already in memory to the browser to save. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** Like apiFetch, but sends a File (plus optional extra string fields) as multipart/form-data instead
 * of JSON — the browser sets its own Content-Type (with the multipart boundary) whenever the fetch
 * body is FormData, so the header must be left out entirely rather than forced to application/json
 * like every other call here. `file` is nullable so a caller whose file is itself optional (an
 * AI template generation brief with an optional reference image) can still always send multipart,
 * rather than switching content type depending on whether a file was attached. */
export async function apiUpload<T>(path: string, file: File | null, field = 'file', fields?: Record<string, string>) {
  const body = new FormData();
  if (file) body.append(field, file);
  if (fields) for (const [key, value] of Object.entries(fields)) body.append(key, value);
  const token = getAccessToken();
  const response = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: token ? bearerHeaders(token) : undefined,
    body,
  });
  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') clearSession();
    const errorBody = await response.json().catch(() => null);
    noteTenantMismatch(response.status, errorBody?.code);
    throw new HttpError(errorBody?.message ?? 'Une erreur est survenue', response.status, errorBody?.code, errorBody?.fields, errorBody?.details);
  }
  return response.json() as Promise<T>;
}

/**
 * Streams one response as parsed `data: {...}` events instead of awaiting a single JSON body — for a
 * call that can take several seconds and should render incrementally (the AI assistant). Reuses the
 * `data: ...\n\n` wire framing SSE made familiar, but reads it from a plain `fetch()` ReadableStream
 * rather than the browser's native EventSource: this app authenticates with a Bearer token from
 * localStorage (not a cookie), and EventSource has no way to attach a custom header.
 */
export async function* apiStream<T>(path: string, options: RequestInit = {}): AsyncGenerator<T> {
  const token = getAccessToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      // A multipart body (a file next to text fields) carries its own boundary: the browser sets that header, never us.
      ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...bearerHeaders(token),
      ...options.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') clearSession();
    const body = await response.json().catch(() => null);
    noteTenantMismatch(response.status, body?.code);
    throw new HttpError(body?.message ?? 'Une erreur est survenue', response.status, body?.code, body?.fields, body?.details);
  }
  if (!response.body) return;

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let separatorIndex = buffer.indexOf('\n\n');
    while (separatorIndex !== -1) {
      const chunk = buffer.slice(0, separatorIndex);
      buffer = buffer.slice(separatorIndex + 2);
      const dataLine = chunk.split('\n').find((line) => line.startsWith('data: '));
      if (dataLine) yield JSON.parse(dataLine.slice('data: '.length)) as T;
      separatorIndex = buffer.indexOf('\n\n');
    }
  }
}

/** Like apiFetch, but authenticates with an explicitly-supplied token instead of the stored
 * session — used only for the MFA challenge flow (mfaToken), where no real session exists yet, so
 * there's nothing in storage to attach and a 401 must never clear an unrelated stored session. */
export async function apiFetchWithToken<T>(path: string, token: string, options: RequestInit = {}) {
  return fetchWithBearer<T>(path, options, token, false);
}

/** Public API calls (tracking/simulation) never attach a bearer token or hit protected routes. */
const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL
  ?? (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

/** A direct URL into a public route — for a plain `<a href>` download (certificate.pdf) rather than a `fetch`:
 * no bearer token to attach, so the browser can hit it on its own and honor the server's own filename
 * (Content-Disposition) without any JS in the way. */
export function publicApiUrl(path: string) {
  return `${PUBLIC_API_URL}${path}`;
}

export async function publicApiFetch<T>(path: string, options: RequestInit = {}) {
  // A file upload carries its own multipart boundary: the browser must set that header, not us.
  const isForm = options.body instanceof FormData;
  const response = await fetch(`${PUBLIC_API_URL}${path}`, {
    ...options,
    headers: {
      ...(isForm ? {} : { 'Content-Type': 'application/json' }),
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new PublicApiError(body?.message ?? 'Une erreur est survenue', response.status, body?.code);
  }

  return response.json() as Promise<T>;
}

/** Error of a public call: keeps the HTTP status and the machine code (e.g. INVALID / EXPIRED) — never the payload sent. */
export class PublicApiError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string) {
    super(message);
  }
}

/** True when the API refused an action only because the organisation has no SMTP server configured yet. */
export const isSmtpNotConfigured = (cause: unknown) => cause instanceof HttpError && cause.code === 'SMTP_NOT_CONFIGURED';

/** True when the API refused a billing action only because Stripe has no secret key configured on the server yet. */
export const isStripeNotConfigured = (cause: unknown) => cause instanceof HttpError && cause.code === 'STRIPE_NOT_CONFIGURED';

// Commercial refusals (api/src/commercial): the server decides, the interface explains. These codes are stable and carry `details` the screen can act on.
/** The offer does not include a feature or a module (403): `details` says which one and which plan has it. */
export const isNotIncluded = (cause: unknown) => cause instanceof HttpError && (cause.code === 'FEATURE_NOT_INCLUDED' || cause.code === 'MODULE_NOT_INCLUDED_IN_PLAN');
/** The organisation's collaborator cap would be exceeded (409): `details` = { limit, billable }. */
export const isSeatLimit = (cause: unknown) => cause instanceof HttpError && cause.code === 'SEAT_LIMIT_EXCEEDED';
/** A metered feature is used up for the window (429): `details` = { quota, period, limit, used, resetsAt }. */
export const isQuotaExceeded = (cause: unknown) => cause instanceof HttpError && cause.code === 'QUOTA_EXCEEDED';
/** The trial is over and nothing is paid (402). */
export const isSubscriptionRequired = (cause: unknown) => cause instanceof HttpError && cause.code === 'SUBSCRIPTION_REQUIRED';

/** True when the API refused a role/status change only because it would leave the organization with no active OWNER. */
export const isLastOwnerProtected = (cause: unknown) => cause instanceof HttpError && cause.code === 'LAST_OWNER_PROTECTED';
