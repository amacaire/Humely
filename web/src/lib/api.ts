const API_URL = process.env.NEXT_PUBLIC_API_URL
  ?? (typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`
    : 'http://localhost:3001/api/v1');

export function getAccessToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('phishaware_access_token');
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
      window.localStorage.removeItem('phishaware_access_token');
    }
    const body = await response.json().catch(() => null);
    throw new Error(body?.message ?? 'Une erreur est survenue');
  }

  return response.json() as Promise<T>;
}
