'use client';

import { EntitlementGate } from '../../../../components/commercial/FeatureLocked';

/** Password Health (the password-strength measurement on simulated login pages) is part of Pro. An organisation whose offer does not include it sees what it is for and which offer has it (the API refuses the calls regardless). */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <EntitlementGate feature="password.health">{children}</EntitlementGate>;
}
