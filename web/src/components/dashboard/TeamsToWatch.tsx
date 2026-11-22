"use client";

import Link from 'next/link';
import { useCanOpen } from '../../lib/use-can-open';
import { BAND_META } from '../../lib/risk';
import { useT } from '../../lib/i18n';
import type { DashboardTeam } from './PilotageTiles';

/**
 * Where to support first: the groups with the lowest maturity. Uses only what the Human Risk engine already computed
 * (picked by the dashboard API: never a group under the privacy threshold, a limited membership's own groups only), and no
 * individual is named.
 */
export function TeamsToWatch({ teams, minGroupSize = 5 }: { teams: DashboardTeam[]; minGroupSize?: number }) {
  const t = useT();
  const canOpen = useCanOpen();
  const canRisk = canOpen('/risk');
  const rows = teams.filter((g) => g.maturity !== null && g.band).slice(0, 3);
  if (rows.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none" aria-labelledby="teams-title">
      <div className="flex items-center justify-between gap-3">
        <div><h3 id="teams-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('Où agir en priorité ?')}</h3><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">{t('Les équipes à accompagner en premier, maturité la plus basse (groupes de {min} personnes ou plus).', { min: minGroupSize })}</p></div>
        {canRisk && <Link href="/risk" className="shrink-0 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">{t('Analyse du risque')} →</Link>}
      </div>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((g) => (
          <li key={g.groupId}>
            <RowLink href={canRisk ? `/risk/groups/${g.groupId}` : null} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
              {/* Its own line on a phone: the figures beside it would squeeze the name down to its first letter. */}
              <span className="min-w-0 basis-full truncate text-sm font-semibold text-slate-800 sm:basis-auto sm:flex-1 dark:text-slate-200">{g.name}</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">{t('{count, plural, one {{count} personne mesurée} other {{count} personnes mesurées}}', { count: g.measured })}</span>
              {g.reportingRate !== null && <span className="text-xs text-slate-500 dark:text-slate-400">{t('{rate} % de signalement', { rate: Math.round(g.reportingRate) })}</span>}
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset ${BAND_META[g.band!].chip}`}>{t(BAND_META[g.band!].label)} · {g.maturity}</span>
            </RowLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** A row that links to its page when the member may open it, and is plain text otherwise. */
function RowLink({ href, className, children }: { href: string | null; className: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}
