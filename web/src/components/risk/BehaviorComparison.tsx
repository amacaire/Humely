"use client";

import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, type BehaviorCard } from '../../lib/risk';
import { measuredText } from '../../lib/risk-dashboard';
import { FOCUS, PANEL, ProportionBar } from './risk-ui';

/** The same 0–100 scale for the four bars, with the same two thresholds as the gauge and the chart: a bar is comparable with the one above it. */
function ScaleBar({ behavior, hidden }: { behavior: BehaviorCard; hidden: boolean }) {
  const band = BAND_META[behavior.band];
  const label = behavior.mastery === null ? `${behavior.label} : ${hidden ? 'non affiché' : 'pas encore mesuré'}` : `${behavior.label} : ${behavior.mastery} sur 100, niveau ${band.label}`;
  return (
    <div className={`relative h-2.5 overflow-hidden rounded-full ${behavior.mastery === null ? 'border border-dashed border-slate-300 bg-transparent dark:border-slate-600' : 'bg-slate-100 dark:bg-slate-800'}`} role="img" aria-label={label}>
      {behavior.mastery !== null && <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${behavior.mastery}%` }} />}
      {behavior.mastery !== null && [MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-0.5 bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
    </div>
  );
}

/** « Stable » is a finding; « pas encore comparable » is the absence of one: the second is muted so it never competes with the first. */
function Evolution({ behavior }: { behavior: BehaviorCard }) {
  const meta = EVOLUTION_META[behavior.evolution];
  if (behavior.mastery === null) return null;
  const tone = meta.tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : meta.tone === 'bad' ? 'text-orange-700 dark:text-orange-300' : 'text-slate-500 dark:text-slate-400';
  return <span className={`text-xs ${behavior.evolution === 'INSUFFICIENT_DATA' ? 'text-slate-500 dark:text-slate-400' : `font-semibold ${tone}`}`}><span aria-hidden>{meta.symbol}</span> {behavior.evolutionLabel}</span>;
}

function Row({ behavior, minGroupSize }: { behavior: BehaviorCard; minGroupSize: number }) {
  const band = BAND_META[behavior.band];
  const BandIcon = band.icon;
  const hidden = behavior.coverage.belowThreshold;
  const coverageText = hidden ? `Moins de ${minGroupSize} personnes mesurées` : behavior.coverage.measured === 0 ? 'Personne n’est encore mesuré' : `${measuredText({ measured: behavior.coverage.measured, total: behavior.coverage.total, percent: null }, minGroupSize)} mesurés`;
  return (
    <li className="grid gap-x-8 gap-y-4 px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)] lg:items-start" aria-label={behavior.label}>
      <div className="min-w-0">
        <h4 className="text-[15px] font-bold text-slate-950 dark:text-slate-100">{behavior.label}</h4>
        <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{behavior.definition}</p>
        <p className="mt-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">{behavior.finding}</p>
      </div>

      <div className="min-w-0">
        <div className="flex items-baseline justify-between gap-3">
          <p className="flex items-baseline gap-1">
            <span className="text-3xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{behavior.mastery === null ? '—' : behavior.mastery}</span>
            {behavior.mastery !== null && <span className="text-sm text-slate-500 dark:text-slate-400">/ 100</span>}
          </p>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${band.chip}`}>{hidden ? <LockKeyhole size={12} aria-hidden /> : <BandIcon size={12} aria-hidden />}{hidden ? 'Non affiché' : band.label}</span>
        </div>
        <div className="mt-3"><ScaleBar behavior={behavior} hidden={hidden} /></div>
        <p className="mt-2"><Evolution behavior={behavior} /></p>
      </div>

      <div className="flex min-w-0 flex-col gap-3">
        <div>
          <p className="text-xs font-medium text-slate-600 dark:text-slate-300">{coverageText}</p>
          <div className="mt-1.5"><ProportionBar part={hidden ? null : behavior.coverage.measured} total={behavior.coverage.total} label={coverageText} /></div>
        </div>
        {behavior.action && (
          <Link href={behavior.action.href} className={`inline-flex min-h-9 w-fit items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{behavior.action.label}<ArrowRight size={12} aria-hidden /></Link>
        )}
      </div>
    </li>
  );
}

/**
 * B — why: the four behaviours behind the maturity, one row each, read the same way from top to bottom: the sentence that says what was observed, the level on the
 * shared 0–100 scale, who is measured, one action. The order is the model's own (never sorted by score): it is a reading grid, not a ranking.
 */
export function BehaviorComparison({ behaviors, minGroupSize }: { behaviors: BehaviorCard[]; minGroupSize: number }) {
  return (
    <div className={PANEL}>
      <div className="hidden grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)_minmax(0,0.9fr)] gap-x-8 border-b border-slate-100 px-6 py-2.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-slate-500 dark:border-slate-800 dark:text-slate-400 lg:grid" aria-hidden>
        <span>Comportement et constat</span>
        <span>Maîtrise · même échelle de 0 à 100</span>
        <span>Personnes mesurées</span>
      </div>
      <ol className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Les quatre comportements">
        {behaviors.map((b) => <Row key={b.key} behavior={b} minGroupSize={minGroupSize} />)}
      </ol>
      <p className="border-t border-slate-100 px-6 py-3 text-[11px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400">Ordre fixe du modèle, pas un classement. Les traits blancs sur les barres marquent les seuils {MATURITY_THRESHOLDS.practice} et {MATURITY_THRESHOLDS.solid} : « À renforcer » en dessous de {MATURITY_THRESHOLDS.practice}, « Solide » à partir de {MATURITY_THRESHOLDS.solid}.</p>
    </div>
  );
}
