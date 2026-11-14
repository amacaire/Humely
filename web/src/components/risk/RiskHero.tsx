"use client";

import { Info } from 'lucide-react';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, type Overview } from '../../lib/risk';

const RELIABILITY_STYLE = { HIGH: 'bg-emerald-500', MEDIUM: 'bg-amber-400', LOW: 'bg-orange-400', NONE: 'bg-slate-300' } as const;
const RELIABILITY_FILL = { HIGH: 'w-full', MEDIUM: 'w-2/3', LOW: 'w-1/3', NONE: 'w-0' } as const;

/**
 * The headline, in five seconds: how mature is the organisation (higher is better), is it moving, how far can the measure be trusted. One number, one band, ONE
 * evolution — the risk index the model computes underneath is not shown here (it stays in the individual detail and the exports).
 * `periodLabel`: the comparison window chosen on the page ("90 jours").
 */
export function RiskHero({ overview, periodLabel }: { overview: Overview; periodLabel: string }) {
  const maturity = overview.maturity;
  if (!maturity) return null;
  const band = BAND_META[maturity.band];
  const BandIcon = band.icon;
  const evolution = EVOLUTION_META[maturity.evolution];
  const reliability = maturity.reliability;

  return (
    <section className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900" aria-label="Maturité cyber humaine">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-5">
        <div className="min-w-0">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{overview.scope === 'GROUP' ? 'Maturité cyber humaine du groupe' : 'Maturité cyber humaine'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="flex items-end gap-1.5">
              <span className="text-6xl font-bold leading-none tracking-tight text-slate-950 dark:text-slate-100">{maturity.value}</span>
              <span className="pb-1.5 text-lg font-medium text-slate-400 dark:text-slate-500">/ 100</span>
            </p>
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm font-bold ring-1 ring-inset ${band.chip}`}><BandIcon size={15} aria-hidden />{band.label}</span>
          </div>
          <p className={`mt-3 text-sm font-semibold ${evolution.tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : evolution.tone === 'bad' ? 'text-orange-700 dark:text-orange-300' : 'text-slate-500 dark:text-slate-400'}`}>
            <span aria-hidden>{evolution.symbol}</span> {maturity.evolutionLabel}
            {maturity.change !== null && <span className="font-medium"> · {maturity.change > 0 ? '+' : ''}{maturity.change} point{Math.abs(maturity.change) > 1 ? 's' : ''} en {periodLabel}</span>}
          </p>
        </div>

        <div className="w-full space-y-2 rounded-xl bg-slate-50/70 p-4 sm:w-64 dark:bg-slate-800/60">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-slate-500 dark:text-slate-400">Fiabilité de la mesure</span>
            <span className="font-semibold text-slate-700 dark:text-slate-200">{reliability.label.replace('Fiabilité ', '')}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700" aria-hidden><div className={`h-full rounded-full ${RELIABILITY_STYLE[reliability.level]} ${RELIABILITY_FILL[reliability.level]}`} /></div>
          {overview.coverage.measured !== null && (
            <p className="flex justify-between pt-1 text-xs text-slate-500 dark:text-slate-400"><span>Personnes mesurées</span><span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{overview.coverage.measured} / {overview.coverage.total}</span></p>
          )}
        </div>
      </div>

      {/* The gauge shows where the two thresholds are: a band is never a mystery. */}
      <div className="relative mt-6 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`Maturité ${maturity.value} sur 100, niveau ${band.label}`}>
        <div className="h-full rounded-full" style={{ width: `${maturity.value}%`, background: band.hex }} />
        {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-px bg-white/90 dark:bg-slate-900" style={{ left: `${t}%` }} />)}
      </div>
      <div className="relative mt-1 h-4 text-[10px] text-slate-400 dark:text-slate-500" aria-hidden>
        <span className="absolute left-0">À renforcer</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${MATURITY_THRESHOLDS.practice}%` }}>{MATURITY_THRESHOLDS.practice}</span>
        <span className="absolute -translate-x-1/2" style={{ left: `${MATURITY_THRESHOLDS.solid}%` }}>{MATURITY_THRESHOLDS.solid}</span>
        <span className="absolute right-0">Solide</span>
      </div>

      <p className="mt-3 flex items-start gap-2 text-sm leading-6 text-slate-600 dark:text-slate-400"><Info size={15} aria-hidden className="mt-1 shrink-0 text-violet-400" />{overview.executiveSummary}</p>
    </section>
  );
}
