"use client";

import Link from 'next/link';
import { ArrowRight, LockKeyhole } from 'lucide-react';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, type BehaviorCard } from '../../lib/risk';

function Card({ behavior, minGroupSize }: { behavior: BehaviorCard; minGroupSize: number }) {
  const band = BAND_META[behavior.band];
  const evolution = EVOLUTION_META[behavior.evolution];
  const BandIcon = band.icon;
  const hidden = behavior.coverage.belowThreshold;
  return (
    <article className="flex flex-col rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900" aria-label={behavior.label}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{behavior.label}</h3>
          <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{behavior.definition}</p>
        </div>
        <span className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${band.chip}`}>{hidden ? <LockKeyhole size={12} aria-hidden /> : <BandIcon size={12} aria-hidden />}{hidden ? 'Non affiché' : band.label}</span>
      </div>

      <div className="mt-4">
        <div className="relative h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={behavior.mastery === null ? `${behavior.label} : ${hidden ? 'non affiché' : 'pas encore mesuré'}` : `${behavior.label} : maîtrise ${behavior.mastery} sur 100, niveau ${band.label}`}>
          {behavior.mastery !== null && <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${behavior.mastery}%` }} />}
          {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-px bg-white/90 dark:bg-slate-900" style={{ left: `${t}%` }} />)}
        </div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 text-xs">
          <span className="font-semibold tabular-nums text-slate-700 dark:text-slate-200">{behavior.mastery === null ? '—' : `${behavior.mastery} / 100`}</span>
          <span className={`font-medium ${evolution.tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : evolution.tone === 'bad' ? 'text-orange-700 dark:text-orange-300' : 'text-slate-500 dark:text-slate-400'}`}><span aria-hidden>{evolution.symbol}</span> {behavior.evolutionLabel}</span>
        </div>
      </div>

      <p className="mt-3 text-xs leading-5 text-slate-600 dark:text-slate-400">{behavior.finding}</p>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {hidden ? `Moins de ${minGroupSize} personnes mesurées` : behavior.coverage.measured === 0 ? 'Personne n’est encore mesuré' : `${behavior.coverage.measured} / ${behavior.coverage.total} mesuré${(behavior.coverage.measured ?? 0) > 1 ? 's' : ''}${behavior.coverage.percent !== null ? ` (${behavior.coverage.percent} %)` : ''}`}
        </span>
        {behavior.action && (
          <Link href={behavior.action.href} className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10">{behavior.action.label}<ArrowRight size={12} aria-hidden /></Link>
        )}
      </div>
    </article>
  );
}

/** The four behaviours that make up the maturity — one card each, the same reading everywhere: a band, a bar with its two thresholds, an evolution, who is measured, one fact, one action. */
export function BehaviorGrid({ behaviors, minGroupSize }: { behaviors: BehaviorCard[]; minGroupSize: number }) {
  return (
    <section aria-label="Les quatre comportements" className="space-y-3">
      <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">Les quatre comportements</h3>
      <div className="grid gap-4 sm:grid-cols-2">{behaviors.map((b) => <Card key={b.key} behavior={b} minGroupSize={minGroupSize} />)}</div>
    </section>
  );
}
