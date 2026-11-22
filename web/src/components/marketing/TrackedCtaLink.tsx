'use client';

import Link from 'next/link';
import type { ReactNode } from 'react';
import { trackMarketingEvent } from '../../lib/marketing-analytics';

/** A signup link that records which plan the visitor chose (the same `pricing_cta_clicked` event as /tarification). */
export function TrackedPlanLink({ href, plan, className, children }: { href: string; plan: 'essentiel' | 'pro' | 'entreprise'; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={className} onClick={() => trackMarketingEvent('pricing_cta_clicked', { plan, billing: 'monthly' })}>
      {children}
    </Link>
  );
}
