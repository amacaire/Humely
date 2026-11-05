"use client";

import Link from 'next/link';
import { RiskLevelBadge } from '../risk/RiskLevelBadge';
import type { RiskLevel } from '../../lib/risk';
import type { DashboardTeam } from './PilotageTiles';

/**
 * Where to act first: the groups with the highest human-risk score. Uses only what the Human Risk engine already computed
 * (picked by the dashboard API: never a group under the privacy threshold, a limited membership's own groups only), and no
 * individual is named.
 */
export function TeamsToWatch({ teams, minGroupSize = 5 }: { teams: DashboardTeam[]; minGroupSize?: number }) {
  const rows = teams.filter((g) => g.score !== null && g.riskLevel).slice(0, 3);
  if (rows.length === 0) return null;
  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none" aria-labelledby="teams-title">
      <div className="flex items-center justify-between gap-3">
        <div><h3 id="teams-title" className="text-sm font-bold text-slate-950 dark:text-slate-100">Où agir en priorité ?</h3><p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">Les équipes au risque le plus élevé (groupes de {minGroupSize} personnes ou plus).</p></div>
        <Link href="/risk" className="shrink-0 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-400">Analyse du risque →</Link>
      </div>
      <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
        {rows.map((g) => (
          <li key={g.groupId}>
            <Link href={`/risk/groups/${g.groupId}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2.5 hover:bg-slate-50/60 dark:hover:bg-slate-800/60">
              {/* Its own line on a phone: the figures beside it would squeeze the name down to its first letter. */}
              <span className="min-w-0 basis-full truncate text-sm font-semibold text-slate-800 sm:basis-auto sm:flex-1 dark:text-slate-200">{g.name}</span>
              <span className="text-xs text-slate-400 dark:text-slate-500">{g.measured} personne{g.measured > 1 ? 's' : ''} mesurée{g.measured > 1 ? 's' : ''}</span>
              {g.reportingRate !== null && <span className="text-xs text-slate-500 dark:text-slate-400">{Math.round(g.reportingRate)} % de signalement</span>}
              <RiskLevelBadge level={g.riskLevel as RiskLevel} size="sm" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
