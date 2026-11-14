'use client';

import { usePathname } from 'next/navigation';
import { EntitlementGate } from '../../../components/commercial/FeatureLocked';

/**
 * Humely Risques Humains has two levels. Every offer with the module sees the overview (`/risk`): the global score and its trend. Everything under it
 * (priority actions, people, groups, data exposure) is the detail, part of Pro: an organisation without it sees what it is for and where to find it.
 * The API refuses the underlying calls regardless (api/src/risk).
 */
export default function RiskLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isOverview = pathname === '/risk' || pathname === '/risk/';
  return (
    <EntitlementGate module="RISK">
      {isOverview ? children : <EntitlementGate feature="risk.detail">{children}</EntitlementGate>}
    </EntitlementGate>
  );
}
