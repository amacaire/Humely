"use client";

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo } from 'react';
import { scopeFromParams, scopeToParams, type Scope } from './portfolio-scope';

/**
 * The scope of the current page, read from and written to the URL (`?tag=` / `?clients=`). Changing it replaces the URL — no history entry for every click — and
 * leaves the other parameters alone. It is a filter of what is shown: nothing here changes the session or the organisation the person is in.
 */
export function useScope(): { scope: Scope; setScope: (next: Scope) => void } {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const scope = useMemo(() => scopeFromParams(params), [params]);
  const setScope = useCallback((next: Scope) => {
    const q = scopeToParams(next, new URLSearchParams(params.toString())).toString();
    router.replace(q ? `${pathname}?${q}` : pathname, { scroll: false });
  }, [params, pathname, router]);
  return { scope, setScope };
}
