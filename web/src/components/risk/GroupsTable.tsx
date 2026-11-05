"use client";

import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { GroupRow } from '../../lib/risk';
import { ConfidenceMeter } from './ConfidenceMeter';
import { RiskLevelBadge } from './RiskLevelBadge';
import { TrendIndicator } from './TrendIndicator';

type SortKey = 'score' | 'name' | 'users' | 'clickRate' | 'reportingRate' | 'coverage';

/** A group without a score (suppressed, or nothing to show) always sorts last, whatever the direction. */
function sortGroups(groups: GroupRow[], key: SortKey, dir: 'asc' | 'desc') {
  const sign = dir === 'asc' ? 1 : -1;
  return [...groups].sort((a, b) => {
    if (key === 'name') return a.name.localeCompare(b.name, 'fr') * sign;
    const value = (g: GroupRow) => (key === 'users' ? g.users : g.suppressed ? null : g[key]);
    const x = value(a);
    const y = value(b);
    if (x === null && y === null) return a.name.localeCompare(b.name, 'fr');
    if (x === null) return 1;
    if (y === null) return -1;
    return (x - y) * sign || a.name.localeCompare(b.name, 'fr');
  });
}

/**
 * Risk by group, highest risk first. The number of people and the confidence are always shown; a group with fewer measured people
 * than the organisation's confidentiality threshold shows no score at all — and says why, with the threshold.
 */
export function GroupsTable({ groups, minGroupSize }: { groups: GroupRow[]; minGroupSize: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'score', dir: 'desc' });
  const rows = sortGroups(groups, sort.key, sort.dir);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' ? 'asc' : 'desc' }));
  const scored = groups.filter((g) => !g.suppressed).length;
  const hiddenText = (g: GroupRow) => `${g.measured} personne${g.measured > 1 ? 's' : ''} mesurée${g.measured > 1 ? 's' : ''} sur ${g.users} — il en faut au moins ${minGroupSize} pour afficher un score.`;
  const header = (key: SortKey, label: string, className = '') => (
    <th scope="col" className={`px-4 py-3 ${className}`} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => toggle(key)} className="inline-flex items-center gap-1.5 whitespace-nowrap text-left text-xs font-semibold text-slate-600 outline-none hover:text-violet-700 focus-visible:text-violet-700 dark:text-slate-300 dark:hover:text-violet-300">
        {label}{sort.key !== key ? <ArrowUpDown size={12} aria-hidden className="text-slate-300 dark:text-slate-600" /> : sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden className="text-violet-600 dark:text-violet-400" /> : <ArrowDown size={12} aria-hidden className="text-violet-600 dark:text-violet-400" />}
      </button>
    </th>
  );

  return (
    <section aria-label="Risque par groupe" className="space-y-3">
      <p className="text-xs text-slate-500 dark:text-slate-400">{groups.length} groupe{groups.length > 1 ? 's' : ''} · {scored === 0 ? 'aucun n’a encore assez de personnes mesurées pour un score' : `${scored} avec un score`}</p>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        <table className="hidden w-full table-fixed text-left text-sm lg:table">
          <caption className="sr-only">Risque humain par groupe</caption>
          <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/60">
            <tr>
              {header('name', 'Groupe', 'w-[24%]')}
              {header('users', 'Employés', 'w-[9%]')}
              {header('score', 'Risque', 'w-[15%]')}
              <th scope="col" className="w-[11%] px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">Tendance</th>
              <th scope="col" className="w-[11%] px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">Confiance</th>
              {header('clickRate', 'Clics (90 j)', 'w-[10%]')}
              {header('reportingRate', 'Signalements (90 j)', 'w-[13%]')}
              {header('coverage', 'Couverture')}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((g) => (
              <tr key={g.groupId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="max-w-0 px-4 py-3"><Link href={`/risk/groups/${g.groupId}`} className="block truncate font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:underline dark:text-slate-100 dark:hover:text-violet-300" title={g.name}>{g.name}</Link></td>
                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.users}</td>
                {g.suppressed ? (
                  <td colSpan={6} className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">{hiddenText(g)}</td>
                ) : (
                  <>
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-2"><span className="w-6 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{g.score ?? '—'}</span><RiskLevelBadge level={g.riskLevel} size="sm" /></span></td>
                    <td className="px-4 py-3"><TrendIndicator trend={g.trend} compact /></td>
                    <td className="px-4 py-3"><span className="inline-flex items-center gap-1.5"><ConfidenceMeter confidence={g.confidence} showLabel={false} />{g.confidence !== null && <span className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{g.confidence} %</span>}</span></td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.clickRate === null ? '—' : `${g.clickRate} %`}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.reportingRate === null ? '—' : `${g.reportingRate} %`}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.coverage} %</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="divide-y divide-slate-100 lg:hidden dark:divide-slate-800">
          {rows.map((g) => (
            <li key={g.groupId}>
              <Link href={`/risk/groups/${g.groupId}`} className="flex items-center gap-3 px-4 py-3 outline-none focus-visible:bg-slate-50 dark:focus-visible:bg-slate-800">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{g.name}</span>
                  {g.suppressed
                    ? <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hiddenText(g)}</span>
                    : <span className="mt-1 flex flex-wrap items-center gap-2"><span className="text-sm font-semibold tabular-nums text-slate-800 dark:text-slate-200">{g.score ?? '—'}</span><RiskLevelBadge level={g.riskLevel} size="sm" /><span className="text-xs text-slate-500 dark:text-slate-400">{g.users} employé{g.users > 1 ? 's' : ''}</span></span>}
                </span>
                <ChevronRight size={16} aria-hidden className="shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
