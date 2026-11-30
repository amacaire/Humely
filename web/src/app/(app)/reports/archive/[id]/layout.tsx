'use client';

import { EntitlementGate } from '../../../../../components/commercial/FeatureLocked';

/** The report archive is part of Pro. An organisation whose offer does not include it sees what it is for and which offer has it (the API refuses the calls regardless). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <EntitlementGate feature="reports.archive">{children}</EntitlementGate>;
}
