"use client";

import Link from 'next/link';
import { ArrowRight, Info } from 'lucide-react';
import type { Overview } from '../../lib/risk';
import { measuredText, reliabilityExplanation } from '../../lib/risk-dashboard';
import { FOCUS, PANEL, ProportionBar, ReliabilityMeter } from './risk-ui';

/**
 * D — how far to trust it. The level, WHY it is that level (from this organisation's own coverage and the limits the server reports), the coverage overall and per
 * behaviour on the same 0 → everybody scale, the limits that belong to the method itself, and what would make the measure more solid — each one a link to an existing screen.
 * A fragile measure is explained, never alarming: it is not a bad result.
 */
export function MeasurementQuality({ overview }: { overview: Overview }) {
  const maturity = overview.maturity;
  if (!maturity) return null;
  const minGroupSize = overview.minGroupSize ?? 5;
  const { coverage } = overview;
  const explanation = reliabilityExplanation({ reliability: maturity.reliability, coverage, minGroupSize });

  return (
    <div className={`${PANEL} grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]`}>
      <div className="min-w-0 space-y-5 p-5 sm:p-6">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Fiabilité de la mesure</p>
          <div className="mt-1.5"><ReliabilityMeter level={maturity.reliability.level} /></div>
          <p className="mt-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{explanation.headline}</p>
        </div>

        {explanation.reasons.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{maturity.reliability.level === 'HIGH' ? 'Ce qu’il faut savoir' : 'Pourquoi'}</h4>
            <ul className="mt-2 space-y-1.5">
              {explanation.reasons.map((reason) => <li key={reason} className="flex gap-2 text-xs leading-5 text-slate-600 dark:text-slate-400"><span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-slate-400" />{reason}</li>)}
            </ul>
          </div>
        )}

        {explanation.improvements.length > 0 && (
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Pour la fiabiliser</h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {explanation.improvements.map((i) => <li key={i.href}><Link href={i.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{i.label}<ArrowRight size={12} aria-hidden /></Link></li>)}
            </ul>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-5 border-t border-slate-100 p-5 sm:p-6 lg:border-l lg:border-t-0 dark:border-slate-800">
        <div>
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Couverture : personnes mesurées</p>
          <p className="mt-1 flex items-baseline gap-2"><span className="text-2xl font-bold tabular-nums text-slate-950 dark:text-white">{coverage.measured === null ? `< ${minGroupSize}` : coverage.measured}</span><span className="text-sm text-slate-500 dark:text-slate-400">{coverage.measured === null ? 'personnes mesurées, non affiché' : `sur ${coverage.total}${coverage.percent !== null ? ` · ${coverage.percent} %` : ''}`}</span></p>
          <div className="mt-2"><ProportionBar part={coverage.measured} total={coverage.total} label={measuredText(coverage, minGroupSize)} /></div>
        </div>

        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">Par comportement</h4>
          <ul className="mt-2.5 space-y-3" aria-label="Personnes mesurées par comportement">
            {coverage.behaviors.map((b) => {
              const text = b.measured === null ? `moins de ${minGroupSize}` : b.measured === 0 ? 'aucune' : `${b.measured} sur ${coverage.total}`;
              return (
                <li key={b.key}>
                  <p className="flex items-baseline justify-between gap-3 text-xs"><span className="text-slate-700 dark:text-slate-300">{b.label}</span><span className="font-semibold tabular-nums text-slate-900 dark:text-slate-100">{text}</span></p>
                  <div className="mt-1"><ProportionBar part={b.measured} total={coverage.total} label={`${b.label} : ${text} personnes mesurées`} /></div>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
          <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"><Info size={12} aria-hidden className="text-slate-400" />Limites de la méthode</h4>
          <ul className="mt-1.5 space-y-1">
            {explanation.methodLimits.map((limit) => <li key={limit} className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">{limit}</li>)}
          </ul>
        </div>
      </div>
    </div>
  );
}
