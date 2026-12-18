import { Radar } from 'lucide-react';

/**
 * Humely Sentinel is a controlled beta (api/src/commercial/catalog.ts, BETA_MODULES): its engine, its API and its interface are tested on simulated Microsoft
 * and Active Directory data, but it has not yet been run against a real tenant or domain. Said plainly on every page of it, so nobody takes a green status
 * for a certainty. The validation criteria that will lift the label are in docs (SENTINEL_VALIDATION).
 */
export default function SentinelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-6">
      {/* Said on every page, but as a line, not a banner: the beta status qualifies what follows, it is not the news of the page. */}
      <p role="note" className="flex items-start gap-2.5 border-l-2 border-cyan-500 pl-3 text-[13px] leading-5 text-slate-600 dark:border-cyan-400 dark:text-slate-400">
        <Radar size={15} aria-hidden className="mt-0.5 shrink-0 text-cyan-700 dark:text-cyan-400" />
        <span><strong className="font-semibold text-slate-900 dark:text-slate-100">Sentinel est en bêta.</strong>
          {/* On a phone the line keeps what changes a decision; the rest would push the page below the fold. */}
          <span className="sm:hidden"> Vérifiez chaque constat avant d’agir ; un contrôle « satisfaisant » n’est pas une preuve de sécurité.</span>
          <span className="hidden sm:inline"> Il lit vos annuaires en lecture seule et ne modifie rien. Ses contrôles ont été éprouvés sur des données simulées, pas encore sur un grand nombre d’environnements réels : vérifiez chaque constat avant d’agir. Un contrôle « satisfaisant » n’est pas une preuve de sécurité.</span>
        </span>
      </p>
      {children}
    </div>
  );
}
