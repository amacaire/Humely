"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { sessionEndedBy } from './session-check';
import { apiFetch, AuthUser, clearSession, getAccessToken, getExpectedTenant, getStoredUser, SESSION_STORED_EVENT, storeSession, HttpError, sendToLoginForMfa, TENANT_MISMATCH_EVENT, PERMISSIONS_STALE_EVENT } from './api';
import { tenantChangedByOtherTab } from './tenant-conflict';
import { LOGIN_PATH } from './app-surface';

type AuthContextValue = {
  user: AuthUser | null;
  logout: () => void;
  hasPermission: (permission: string) => boolean;
  /** The new session's user (its permissions decide where to land), or null when the switch sent the member to sign in. */
  switchOrganization: (organizationId: string) => Promise<AuthUser | null>;
  /** Another tab moved the shared session to a different organisation: this tab is paused until it is reloaded (lib/tenant-conflict.ts). */
  tenantConflict: boolean;
};

const AuthContext = createContext<AuthContextValue>({
  user: null,
  logout: () => {},
  hasPermission: () => false,
  switchOrganization: async () => null,
  tenantConflict: false,
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Lazy initializer runs once per mount (server: window is undefined, getStoredUser
  // returns null; client hydration: reads the real value) — no effect/render cascade needed.
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const router = useRouter();
  const queryClient = useQueryClient();
  const [tenantConflict, setTenantConflict] = useState(false);

  // The session is shared by every tab. When another tab switches organisation this one keeps SHOWING the previous client, and (the token being
  // shared) would send its next request to the new one: it is paused instead — here as soon as the other tab writes the session (storage event),
  // and from the API's side when a request of this tab is refused with 409 TENANT_MISMATCH.
  useEffect(() => {
    const onStorage = (event: StorageEvent) => { if (tenantChangedByOtherTab(event, getExpectedTenant())) setTenantConflict(true); };
    const onMismatch = () => setTenantConflict(true);
    window.addEventListener('storage', onStorage);
    window.addEventListener(TENANT_MISMATCH_EVENT, onMismatch);
    return () => { window.removeEventListener('storage', onStorage); window.removeEventListener(TENANT_MISMATCH_EVENT, onMismatch); };
  }, []);

  // Permissions can change server-side at any time (a grant/revoke, a role edited, a deactivation) — the cached user from login-time localStorage
  // can be stale. They are re-read from /auth/me (always recomputed from the database): when the app opens, when the tab comes back into view,
  // every few minutes, and as soon as a request is refused with a 403. This is a freshness measure for the MENUS only; the real enforcement
  // is server-side on every request regardless, so a revoked right stops working on the very next call, before this refresh lands.
  const lastRefresh = useRef(0);
  const refreshUser = useCallback((initial = false) => {
    if (!getAccessToken()) return;
    // A burst of refusals (a page firing six calls) is one refresh, not six.
    const now = Date.now();
    if (!initial && now - lastRefresh.current < 10_000) return;
    lastRefresh.current = now;
    apiFetch<AuthUser>('/auth/me')
      .then((fresh) => {
        const token = getAccessToken();
        if (!token) return;
        setUser((current) => {
          // Rights changed (or the account moved organisation): everything cached under the old rights is stale too.
          if (current && (current.tenantId !== fresh.tenantId || current.role !== fresh.role || [...current.permissions].sort().join() !== [...fresh.permissions].sort().join())) void queryClient.invalidateQueries();
          return fresh;
        });
        storeSession({ accessToken: token, user: fresh });
      })
      .catch((cause) => {
        // Only a refusal ends the session (session-check.ts). An outage (5xx, API unreachable) used to sign out anyone who opened a page during it,
        // the first read included; now each page shows its own error and the next refresh recovers. A real 401 is also handled by apiFetch.
        if (sessionEndedBy(cause, initial)) {
          clearSession();
          setUser(null);
          queryClient.clear();
        }
      });
  }, [queryClient]);

  useEffect(() => {
    refreshUser(true);
    const onFocus = () => { if (document.visibilityState === 'visible') refreshUser(); };
    const onStale = () => refreshUser();
    const timer = window.setInterval(() => refreshUser(), 120_000);
    document.addEventListener('visibilitychange', onFocus);
    window.addEventListener('focus', onFocus);
    window.addEventListener(PERMISSIONS_STALE_EVENT, onStale);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onFocus); window.removeEventListener('focus', onFocus); window.removeEventListener(PERMISSIONS_STALE_EVENT, onStale); };
  }, [refreshUser]);

  // Signing in happens on a page rendered INSIDE this provider, which was already mounted with no session: without this the
  // context would keep `user = null` (and every permission-gated menu entry hidden) until the next full page load.
  useEffect(() => {
    const onStored = () => setUser(getStoredUser());
    window.addEventListener(SESSION_STORED_EVENT, onStored);
    return () => window.removeEventListener(SESSION_STORED_EVENT, onStored);
  }, []);

  function logout() {
    clearSession();
    setUser(null);
    // The QueryClient is created once at the app root and outlives login/logout cycles within the
    // same tab. Without clearing it, a client-side navigation (no full reload) into a page the
    // previous account had already cached — dashboard, employee list, org name — can flash that
    // account's data for an instant before the next account's fetch resolves. Query keys here
    // aren't scoped by user/org id, so clearing on every logout is what actually closes it.
    queryClient.clear();
    router.push(LOGIN_PATH);
  }

  function hasPermission(permission: string) {
    return user?.permissions.includes(permission) ?? false;
  }

  // Re-issues the session scoped to a different organization the caller belongs to. Same cache
  // hazard as logout()+login as someone else (see comment there) applies here too — arguably more
  // directly, since this never leaves the app at all — so it gets the same queryClient.clear().
  async function switchOrganization(organizationId: string): Promise<AuthUser | null> {
    let result: { accessToken: string; user: AuthUser };
    try {
      result = await apiFetch<{ accessToken: string; user: AuthUser }>('/auth/switch-organization', {
        method: 'POST',
        body: JSON.stringify({ organizationId }),
      });
    } catch (cause) {
      // That organisation requires MFA and this account has none: sign in again — the enrollment starts there, in that organisation.
      if (cause instanceof HttpError && cause.code === 'MFA_SETUP_REQUIRED') { sendToLoginForMfa(); return null; }
      throw cause;
    }
    // Requests the PREVIOUS organisation started and that are still in flight are dropped before the new session is stored: their answers
    // must never land in the cache of the organisation we are entering.
    await queryClient.cancelQueries();
    storeSession(result);
    setUser(result.user);
    queryClient.clear();
    return result.user;
  }

  return <AuthContext.Provider value={{ user, logout, hasPermission, switchOrganization, tenantConflict }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

/** Client-side guard: redirects to /login when no session token is present.
 * `ready` always starts `false` — identical to the server render, which never has a token — and
 * flips to its real value only after mount. Computing the real value during the lazy initializer
 * instead (as this used to) reads localStorage on the client's very first render pass too, so an
 * already-logged-in visitor would hydrate straight into the authenticated tree while the server
 * markup still shows "Chargement…" — a hydration mismatch (React discards and re-renders the whole
 * tree client-side, and briefly flashes mismatched content first). */
export function useRequireAuth() {
  const router = useRouter();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const hasToken = Boolean(getAccessToken());
    setReady(hasToken);
    if (!hasToken) router.replace(LOGIN_PATH);
  }, [router]);

  return ready;
}
