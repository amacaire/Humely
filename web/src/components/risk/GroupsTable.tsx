"use client";

import Link from 'next/link';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import { BAND_META, EVOLUTION_META, type GroupRow } from '../../lib/risk';

type SortKey = 'maturity' | 'name' | 'users' | 'clickRate' | 'reportingRate' | 'coverage';

/** A group without a figure (hidden, or nothing to show) always sorts last, whatever the direction. */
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

const hiddenText = (g: GroupRow, minGroupSize: number) => g.suppressedReason === 'COMPLEMENT'
  ? 'Non affiché : avec les autres chiffres visibles, il permettrait de retrouver les résultats d’un petit nombre de personnes.'
  : `Données insuffisantes pour établir une mesure fiable : il faut au moins ${minGroupSize} personnes mesurées.`;

function MaturityCell({ g }: { g: GroupRow }) {
  if (g.maturity === null || !g.band) return <span className="text-slate-400">—</span>;
  const band = BAND_META[g.band];
  const Icon = band.icon;
  return <span className="inline-flex items-center gap-2"><span className="w-7 font-semibold tabular-nums text-slate-900 dark:text-slate-100">{g.maturity}</span><span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset ${band.chip}`}><Icon size={11} aria-hidden />{band.label}</span></span>;
}

/**
 * Maturity by group, where to act first (lowest maturity) at the top. A group measured on too few people — or that could be rebuilt by difference with other figures
 * shown — has no figure at all, for everybody, and says why. The size of a hidden group is not shown either.
 */
export function GroupsTable({ groups, minGroupSize }: { groups: GroupRow[]; minGroupSize: number }) {
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'maturity', dir: 'asc' });
  const rows = sortGroups(groups, sort.key, sort.dir);
  const toggle = (key: SortKey) => setSort((s) => (s.key === key ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'name' || key === 'maturity' ? 'asc' : 'desc' }));
  const shown = groups.filter((g) => !g.suppressed).length;
  const header = (key: SortKey, label: string, className = '') => (
    <th scope="col" className={`px-4 py-3 ${className}`} aria-sort={sort.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => toggle(key)} className="inline-flex items-center gap-1.5 whitespace-nowrap text-left text-xs font-semibold text-slate-600 outline-none hover:text-violet-700 focus-visible:underline dark:text-slate-300 dark:hover:text-violet-300">
        {label}{sort.key !== key ? <ArrowUpDown size={12} aria-hidden className="text-slate-300 dark:text-slate-600" /> : sort.dir === 'asc' ? <ArrowUp size={12} aria-hidden className="text-violet-600" /> : <ArrowDown size={12} aria-hidden className="text-violet-600" />}
      </button>
    </th>
  );

  return (
    <section aria-label="Maturité par groupe" className="space-y-3">
      <p className="text-xs text-slate-500 dark:text-slate-400">{groups.length} groupe{groups.length > 1 ? 's' : ''} · {shown === 0 ? 'aucun n’est affichable pour le moment (mesure insuffisante)' : `${shown} affiché${shown > 1 ? 's' : ''}, du niveau de maturité le plus bas au plus haut`}</p>
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        <table className="hidden w-full table-fixed text-left text-sm lg:table">
          <caption className="sr-only">Maturité cyber humaine par groupe</caption>
          <thead className="border-b border-slate-200 bg-slate-50/80 dark:border-slate-800 dark:bg-slate-800/60">
            <tr>
              {header('name', 'Groupe', 'w-[22%]')}
              {header('users', 'Personnes', 'w-[9%]')}
              {header('maturity', 'Maturité', 'w-[19%]')}
              <th scope="col" className="w-[12%] px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">Évolution</th>
              <th scope="col" className="w-[20%] px-4 py-3 text-xs font-semibold text-slate-600 dark:text-slate-300">À travailler</th>
              {header('reportingRate', 'Signalements', 'w-[10%]')}
              {header('coverage', 'Couverture')}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {rows.map((g) => (
              <tr key={g.groupId} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                <td className="max-w-0 px-4 py-3"><Link href={`/risk/groups/${g.groupId}`} className="block truncate font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:underline dark:text-slate-100 dark:hover:text-violet-300">{g.name}</Link></td>
                <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.users}</td>
                {g.suppressed ? (
                  <td colSpan={5} className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400"><span className="inline-flex items-start gap-1.5"><LockKeyhole size={12} aria-hidden className="mt-0.5 shrink-0" />{hiddenText(g, minGroupSize)}</span></td>
                ) : (
                  <>
                    <td className="px-4 py-3"><MaturityCell g={g} /></td>
                    <td className="px-4 py-3 text-xs font-medium text-slate-600 dark:text-slate-300"><span aria-hidden>{EVOLUTION_META[g.evolution].symbol}</span> {EVOLUTION_META[g.evolution].label}</td>
                    <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-400">{g.workOn ? g.workOn.label : <span className="text-slate-400">Rien de prioritaire</span>}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.reportingRate === null ? '—' : `${g.reportingRate} %`}</td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-400">{g.coverage === null ? '—' : `${g.coverage} %`}</td>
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
                    ? <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{hiddenText(g, minGroupSize)}</span>
                    : <span className="mt-1 flex flex-wrap items-center gap-2 text-xs"><MaturityCell g={g} /><span className="text-slate-500 dark:text-slate-400">{EVOLUTION_META[g.evolution].label}</span></span>}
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
