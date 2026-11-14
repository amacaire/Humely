import { Radar } from 'lucide-react';

/**
 * Humely Sentinel is a controlled beta (api/src/commercial/catalog.ts, BETA_MODULES): its engine, its API and its interface are tested on simulated Microsoft
 * and Active Directory data, but it has not yet been run against a real tenant or domain. Said plainly on every page of it, so nobody takes a green status
 * for a certainty. The validation criteria that will lift the label are in docs (SENTINEL_VALIDATION).
 */
export default function SentinelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-5">
      <p role="note" className="flex items-start gap-3 rounded-2xl border border-cyan-200 bg-cyan-50 px-5 py-3.5 text-sm leading-6 text-cyan-950 dark:border-cyan-500/30 dark:bg-cyan-500/10 dark:text-cyan-100">
        <Radar size={17} aria-hidden className="mt-1 shrink-0" />
        <span><strong className="font-semibold">Humely Sentinel est en bêta.</strong> Il lit votre annuaire en lecture seule et ne modifie rien. Ses contrôles ont été éprouvés sur des données simulées, pas encore sur un grand nombre d’environnements réels : vérifiez chaque constat avant d’agir, et un contrôle « conforme » n’est pas une preuve de sécurité.</span>
      </p>
      {children}
    </div>
  );
}
