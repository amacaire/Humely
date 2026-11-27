"use client";

import { LockKeyhole } from 'lucide-react';
import { useState } from 'react';
import type { GroupRow } from '../../../lib/risk';
import { withheldReason } from '../../../lib/risk-groups';
import { FOCUS } from '../risk-ui';

/**
 * E — the groups that have no figure, and why. Deliberately plain and secondary: no score, no size, no count of measured people, no link to a detail, nothing to
 * click that could lead somewhere the rule closed. The server already sends no figure for these groups; this block simply never asks for one.
 */
export function WithheldGroups({ groups, minGroupSize }: { groups: GroupRow[]; minGroupSize: number }) {
  // Many small groups are many lines of the same reason: the first few, then the rest on demand.
  const [shown, setShown] = useState(groups.length <= 7 ? groups.length : 5);
  const rows = groups.slice(0, shown);
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 p-5 sm:p-6 dark:border-slate-700 dark:bg-slate-900/40">
      <p className="flex items-start gap-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
        <LockKeyhole size={15} aria-hidden className="mt-0.5 shrink-0 text-slate-500 dark:text-slate-400" />
        <span>Certains groupes n’ont pas encore assez de personnes mesurées pour produire des statistiques fiables : ils ne figurent pas dans les comparaisons. Sur trop peu de personnes, un résultat pourrait désigner quelqu’un.</span>
      </p>
      <ul aria-label="Groupes sans données suffisantes" className="mt-4 divide-y divide-slate-200/80 rounded-xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {rows.map((g) => (
          <li key={g.groupId} className="flex flex-col gap-0.5 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-6">
            <span className="min-w-0 text-sm font-semibold text-slate-900 [overflow-wrap:anywhere] dark:text-slate-100">{g.name}</span>
            <span className="text-xs leading-5 text-slate-600 sm:max-w-[60%] sm:text-right dark:text-slate-400">{withheldReason(g, minGroupSize)}</span>
          </li>
        ))}
      </ul>
      {shown < groups.length && <button type="button" onClick={() => setShown((n) => Math.min(groups.length, n + 10))} className={`mt-3 inline-flex min-h-9 items-center rounded-lg px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>Voir les {groups.length - shown} autres groupes</button>}
    </div>
  );
}
