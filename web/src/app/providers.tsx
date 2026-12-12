"use client";

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { AuthProvider } from '../lib/auth-context';
import { ToastProvider } from '../lib/toast-context';

export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  // The public guided tour (/demo/…, framed by the marketing site) shows the product with fictional data and must never touch a
  // session: no AuthProvider there, so nothing reads, refreshes or clears the visitor's own sign-in (its CSP blocks the API anyway).
  const isolated = usePathname()?.startsWith('/demo/') ?? false;

  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        {isolated ? children : <AuthProvider>{children}</AuthProvider>}
      </ToastProvider>
    </QueryClientProvider>
  );
}
