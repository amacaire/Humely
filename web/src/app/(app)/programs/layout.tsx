import { EntitlementGate } from '../../../components/commercial/FeatureLocked';

/** Automatic programmes are part of the Pro offer: an organisation whose offer does not include them sees what they are for and where to find them (the API refuses the calls regardless). */
export default function ProgramsLayout({ children }: { children: React.ReactNode }) {
  return <EntitlementGate feature="programs.automation">{children}</EntitlementGate>;
}
