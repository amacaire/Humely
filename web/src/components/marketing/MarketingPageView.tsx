"use client";

import { usePathname } from 'next/navigation';
import { useEffect } from 'react';
import { trackMarketingEvent } from '../../lib/marketing-analytics';

/** Mounted once per marketing/auth layout (see app/(marketing)/layout.tsx and app/(auth)/layout.tsx) — fires one
 * page_view per route change. Renders nothing; this is the entire component. */
export function MarketingPageView() {
  const pathname = usePathname();
  useEffect(() => {
    trackMarketingEvent('page_view');
  }, [pathname]);
  return null;
}
