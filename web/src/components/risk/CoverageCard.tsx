"use client";

import { Info } from 'lucide-react';
import type { CoverageBlock } from '../../lib/risk';

/** The quality of the measure, in ONE place: who is measured, on which behaviour, and the limits to keep in mind. Never a count that would point at a few people. */
export function CoverageCard({ coverage, minGroupSize, title = 'Qualité de la mesure' }: { coverage: CoverageBlock; minGroupSize: number; title?: string }) {
  return (
    <section aria-label={title} className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
      <div className="mt-3 flex items-end gap-2">
        <span className="text-3xl font-bold tabular-nums text-slate-950 dark:text-slate-100">{coverage.percent === null ? '—' : `${coverage.percent} %`}</span>
        <span className="pb-1 text-xs text-slate-500 dark:text-slate-400">{coverage.measured === null ? `Moins de ${minGroupSize} personnes mesurées` : `${coverage.measured} personne${coverage.measured > 1 ? 's' : ''} mesurée${coverage.measured > 1 ? 's' : ''} sur ${coverage.total}`}</span>
      </div>
      <ul className="mt-4 space-y-1.5" aria-label="Personnes mesurées par comportement">
        {coverage.behaviors.map((b) => (
          <li key={b.key} className="flex items-center justify-between gap-3 text-xs">
            <span className="text-slate-600 dark:text-slate-400">{b.label}</span>
            <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{b.measured === null ? `< ${minGroupSize}` : b.measured === 0 ? 'Aucune' : b.measured}</span>
          </li>
        ))}
      </ul>
      {coverage.limits.length > 0 && (
        <ul className="mt-4 space-y-1.5 border-t border-slate-100 pt-3 dark:border-slate-800">
          {coverage.limits.map((limit) => <li key={limit} className="flex items-start gap-2 text-[11px] leading-4 text-slate-500 dark:text-slate-400"><Info size={12} aria-hidden className="mt-0.5 shrink-0 text-slate-400" />{limit}</li>)}
        </ul>
      )}
    </section>
  );
}
