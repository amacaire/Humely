"use client";

import { modeSummary } from '../programs/program-schedule';
import { rulesOf, type RulesInput } from './training-detail-model';

/** How the programme decides, from its own saved settings — the answer to "why did she get this one, and he nothing". Static text per setting; nothing is computed. */
export function RulesAside({ program }: { program: RulesInput }) {
  const mode = modeSummary(program.mode, 'TRAINING');
  return (
    <aside aria-labelledby="rules-title" className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900">
      <h2 id="rules-title" className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">Comment il fonctionne</h2>
      <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">À chaque cycle, une formation par personne au plus, selon ces règles.</p>
      <dl className="mt-5 space-y-4">
        <div><dt className="text-xs text-slate-500 dark:text-slate-400">Attribution</dt><dd className="mt-1 text-sm font-medium text-slate-900 dark:text-slate-100">{mode.label}<span className="mt-0.5 block text-sm font-normal leading-5 text-slate-600 dark:text-slate-400">{mode.hint}</span></dd></div>
        {rulesOf(program).map((r) => <div key={r.label}><dt className="text-xs text-slate-500 dark:text-slate-400">{r.label}</dt><dd className="mt-1 text-sm leading-5 text-slate-900 dark:text-slate-100">{r.value}</dd></div>)}
      </dl>
    </aside>
  );
}
