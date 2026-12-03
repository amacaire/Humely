"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { useCanOpen } from '../../lib/use-can-open';
import { BAND_META } from '../../lib/risk';
import { useT } from '../../lib/i18n';
import type { DashboardTeam } from './PilotageTiles';

/**
 * Where to support first: the groups with the lowest maturity. Uses only what the Human Risk engine already computed (picked by the dashboard API: never a group under the
 * privacy threshold, a limited membership's own groups only), and no individual is named. Read as a ranking: the first line is the one to start with, each says how mature the
 * group is (a bar on the 0–100 scale, the band in words), how many people that rests on, and — when it is zero — that nobody reported a message.
 */
export function TeamsToWatch({ teams, minGroupSize = 5 }: { teams: DashboardTeam[]; minGroupSize?: number }) {
  const t = useT();
  const canOpen = useCanOpen();
  const canRisk = canOpen('/risk');
  // The API picks the lowest maturities; they are put in order here so that "first" is always the lowest.
  const rows = teams.filter((g) => g.maturity !== null && g.band).sort((a, b) => (a.maturity as number) - (b.maturity as number)).slice(0, 3);
  if (rows.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none" aria-labelledby="teams-title">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id="teams-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">{t('Où agir en priorité ?')}</h3>
          <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400">{t('Les équipes à accompagner en premier, maturité la plus basse (groupes de {min} personnes ou plus).', { min: minGroupSize })}</p>
        </div>
        {canRisk && <Link href="/risk" className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-500 dark:text-violet-300 dark:hover:bg-violet-500/10">{t('Analyse du risque')}<ArrowRight size={13} aria-hidden /></Link>}
      </div>
      <div className="mt-3 hidden grid-cols-[minmax(0,1fr)_9rem_5.5rem] gap-x-4 border-b border-slate-100 pb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:grid dark:border-slate-800 dark:text-slate-400">
        <span>{t('Équipe')}</span><span>{t('Maturité')}</span><span className="text-right">{t('Signalement')}</span>
      </div>
      <ol aria-label={t('Équipes à accompagner, de la plus prioritaire à la moins prioritaire')} className="divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((g, index) => {
          const meta = BAND_META[g.band!];
          const silent = g.reportingRate !== null && Math.round(g.reportingRate) === 0;
          return (
            <li key={g.groupId}>
              <RowLink href={canRisk ? `/risk/groups/${g.groupId}` : null} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-2 py-3 outline-none hover:bg-slate-50/70 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 sm:grid-cols-[minmax(0,1fr)_9rem_5.5rem] dark:hover:bg-slate-800/50 ${index === 0 ? 'sm:-mx-3 sm:rounded-lg sm:px-3' : ''}`}>
                <span className="min-w-0">
                  <span className={`block truncate text-sm text-slate-950 dark:text-slate-100 ${index === 0 ? 'font-bold' : 'font-semibold'}`}><span className="mr-2 tabular-nums text-slate-500 dark:text-slate-400">{index + 1}.</span>{g.name}</span>
                  <span className="mt-0.5 block text-xs text-slate-600 dark:text-slate-400">{t('{count, plural, one {{count} personne mesurée} other {{count} personnes mesurées}}', { count: g.measured })}{index === 0 && <> · <span className="font-medium text-slate-800 dark:text-slate-200">{t('Maturité la plus basse')}</span></>}</span>
                </span>
                <span className="col-start-2 row-start-1 text-right sm:col-start-2 sm:row-start-1 sm:text-left">
                  <span className="flex items-center gap-2 sm:block">
                    <span className="flex items-baseline justify-end gap-1.5 sm:justify-start"><span className="text-lg font-bold tabular-nums text-slate-950 dark:text-slate-100">{g.maturity}</span><span className={`text-[11px] font-semibold ${meta.text}`}>{t(meta.label)}</span></span>
                    <span role="img" aria-label={t('Maturité {score} sur 100', { score: g.maturity as number })} className="mt-1 hidden h-1.5 w-full overflow-hidden rounded-full bg-slate-100 sm:block dark:bg-slate-800"><span className={`block h-full rounded-full ${meta.bar}`} style={{ width: `${Math.min(100, Math.max(0, g.maturity as number))}%` }} /></span>
                  </span>
                </span>
                <span className={`col-span-2 text-xs sm:col-span-1 sm:col-start-3 sm:row-start-1 sm:text-right ${silent ? 'font-semibold text-amber-800 dark:text-amber-300' : 'text-slate-600 dark:text-slate-400'}`}>
                  {g.reportingRate === null ? <span title={t('Pas assez de signalements mesurés')}>—</span> : <>{Math.round(g.reportingRate)} %<span className="sm:hidden"> {t('de signalement')}</span></>}{silent && <span className="sr-only"> — {t('aucun signalement')}</span>}
                </span>
              </RowLink>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** A row that links to its page when the member may open it, and is plain text otherwise. */
function RowLink({ href, className, children }: { href: string | null; className: string; children: React.ReactNode }) {
  return href ? <Link href={href} className={className}>{children}</Link> : <div className={className}>{children}</div>;
}
