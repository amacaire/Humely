'use client';

import { useEffect, useMemo, type ReactNode } from 'react';
import { AppRouterContext, type AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';

/**
 * Keeps the application's own components inside the demonstration. They are the real ones, so they navigate as in the product: by links
 * (next/link) and by the router (a menu's « Voir le rapport »). Here, neither ever changes the page: every link click is caught before it
 * acts (capture phase, before React and Next see it), and the router the components receive is this one. Both hand the address to
 * `onNavigate`, which decides (tour-model.ts linkOutcome).
 */
export function DemoNavigation({ onNavigate, children }: { onNavigate: (href: string) => void; children: ReactNode }) {
  const router = useMemo<AppRouterInstance>(() => ({
    push: (href: string) => onNavigate(href),
    replace: (href: string) => onNavigate(href),
    prefetch: () => undefined,
    back: () => undefined,
    forward: () => undefined,
    refresh: () => undefined,
    bfcacheId: 'tour',
  }), [onNavigate]);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const anchor = (event.target as Element | null)?.closest?.('a[href]');
      if (!anchor) return;
      const href = anchor.getAttribute('href') ?? '';
      // A download of the sample report is a real, harmless action: let it happen.
      if (anchor.hasAttribute('download')) return;
      // An in-page anchor (the report's own section links) scrolls as in the product.
      if (href.startsWith('#')) return;
      event.preventDefault();
      event.stopPropagation();
      onNavigate(href);
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, [onNavigate]);

  return <AppRouterContext.Provider value={router}>{children}</AppRouterContext.Provider>;
}
