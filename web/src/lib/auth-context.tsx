"use client";

import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AuthUser, clearSession, getAccessToken, getStoredUser } from './api';

type AuthContextValue = {
  user: AuthUser | null;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue>({ user: null, logout: () => {} });

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Lazy initializer runs once per mount (server: window is undefined, getStoredUser
  // returns null; client hydration: reads the real value) — no effect/render cascade needed.
  const [user, setUser] = useState<AuthUser | null>(() => getStoredUser());
  const router = useRouter();

  function logout() {
    clearSession();
    setUser(null);
    router.push('/login');
  }

  return <AuthContext.Provider value={{ user, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

/** Client-side guard: redirects to /login when no session token is present. */
export function useRequireAuth() {
  const router = useRouter();
  const [ready] = useState(() => Boolean(getAccessToken()));

  useEffect(() => {
    if (!ready) {
      router.replace('/login');
    }
  }, [ready, router]);

  return ready;
}
