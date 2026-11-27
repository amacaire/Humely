"use client";

import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { CoverageBlock } from '../../../lib/risk';
import { coverageFindings, measuredText } from '../../../lib/risk-dashboard';
import { FOCUS, PANEL, ProportionBar } from '../risk-ui';

/**
 * How much the figures above can be leaned on — compact, because it is a gauge of confidence, not a second analysis page: who is measured, on which behaviours (the
 * same 0 → everybody scale, so they compare), the cautions in words, and what would widen the coverage. The full reading of the reliability lives on the dashboard.
 */
export function MeasureQuality({ coverage, minGroupSize }: { coverage: CoverageBlock; minGroupSize: number }) {
  const { improvements } = coverageFindings(coverage, minGroupSize);
  // The sentence about the method is shown once, in the learning section's note; here only what depends on the data.
  const cautions = coverage.limits;
  return (
    <section aria-label="Qualité de la mesure" className={`${PANEL} grid gap-x-10 gap-y-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]`}>
      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Personnes mesurées</p>
        <p className="mt-1 flex items-baseline gap-2"><span className="text-3xl font-bold tabular-nums tracking-tight text-slate-950 dark:text-white">{coverage.percent === null ? '—' : `${coverage.percent} %`}</span><span className="text-sm text-slate-600 dark:text-slate-400">{measuredText(coverage, minGroupSize)}</span></p>
        <div className="mt-2.5"><ProportionBar part={coverage.measured} total={coverage.total} label={measuredText(coverage, minGroupSize)} /></div>
        <ul className="mt-4 space-y-1.5">
          {cautions.map((c) => <li key={c} className="text-xs leading-5 text-slate-600 dark:text-slate-400">{c}</li>)}
        </ul>
        {improvements.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {improvements.map((i) => <li key={i.href}><Link href={i.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{i.label}<ArrowRight size={12} aria-hidden /></Link></li>)}
          </ul>
        )}
      </div>

      <div className="min-w-0">
        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">Par comportement</p>
        <ul className="mt-2.5 space-y-3" aria-label="Personnes mesurées par comportement">
          {coverage.behaviors.map((b) => {
            const text = b.measured === null ? `moins de ${minGroupSize}` : b.measured === 0 ? 'aucune' : `${b.measured} sur ${coverage.total}`;
            return (
              <li key={b.key}>
                <p className="flex items-baseline justify-between gap-3 text-xs"><span className="text-slate-800 dark:text-slate-200">{b.label}</span><span className="font-semibold tabular-nums text-slate-950 dark:text-slate-100">{text}</span></p>
                <div className="mt-1"><ProportionBar part={b.measured} total={coverage.total} label={`${b.label} : ${text} personnes mesurées`} /></div>
              </li>
            );
          })}
        </ul>
        <Link href="/risk#qualite-mesure" className={`mt-4 inline-flex min-h-9 items-center gap-1 rounded-lg text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>Lire la fiabilité en détail<ArrowRight size={12} aria-hidden /></Link>
      </div>
    </section>
  );
}
