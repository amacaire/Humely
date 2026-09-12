const API_URL = process.env.NEXT_PUBLIC_API_URL
  ?? (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  role: Role;
  tenantId: string;
  isPlatformAdmin?: boolean;
  permissions: string[];
};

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

export function storeSession(session: { accessToken: string; user: AuthUser }) {
  if (typeof window === 'undefined') return;
  window.localStorage.setItem(TOKEN_KEY, session.accessToken);
  window.localStorage.setItem(USER_KEY, JSON.stringify(session.user));
}

export function clearSession() {
  if (typeof window === 'undefined') return;
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export async function apiFetch<T>(path: string, options: RequestInit = {}) {
  const token = getAccessToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && typeof window !== 'undefined') {
      clearSession();
    }
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'Une erreur est survenue');
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/** Public API calls (tracking/simulation) never attach a bearer token or hit protected routes. */
const PUBLIC_API_URL = process.env.NEXT_PUBLIC_API_URL
  ?? (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

export async function publicApiFetch<T>(path: string, options: RequestInit = {}) {
  const response = await fetch(`${PUBLIC_API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'Une erreur est survenue');
  }

  return response.json() as Promise<T>;
}
