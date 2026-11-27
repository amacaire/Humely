"use client";

import Link from 'next/link';
import { ArrowRight, CheckCircle2, Lock, Target } from 'lucide-react';
import { BAND_META, EVOLUTION_META, MATURITY_THRESHOLDS, type BehaviorCard } from '../../../lib/risk';
import { hiddenBehaviorReason, splitBehaviors, behaviorState } from '../../../lib/risk-group';
import { scopedAction } from '../../../lib/risk-groups';
import { FOCUS, PANEL } from '../risk-ui';

/** One 0–100 scale for every behaviour, with the two thresholds marked: a bar is comparable with the one above it. */
function ScaleBar({ behavior }: { behavior: BehaviorCard }) {
  const band = BAND_META[behavior.band];
  return (
    <div className="relative h-3 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={`${behavior.label} : ${behavior.mastery} sur 100, niveau ${band.label}`}>
      <div className={`h-full rounded-full ${band.bar}`} style={{ width: `${behavior.mastery}%` }} />
      {[MATURITY_THRESHOLDS.practice, MATURITY_THRESHOLDS.solid].map((t) => <span key={t} aria-hidden className="absolute top-0 h-full w-0.5 bg-white dark:bg-slate-900" style={{ left: `${t}%` }} />)}
    </div>
  );
}

function MeasuredRow({ behavior, role, groupId, minGroupSize }: { behavior: BehaviorCard; role: 'priority' | 'strongest' | null; groupId: string; minGroupSize: number }) {
  const band = BAND_META[behavior.band];
  const BandIcon = band.icon;
  const evolution = EVOLUTION_META[behavior.evolution];
  const people = behavior.coverage.measured === null ? `Moins de ${minGroupSize} personnes` : `${behavior.coverage.measured} ${behavior.coverage.measured > 1 ? 'personnes' : 'personne'} sur ${behavior.coverage.total}`;
  const action = behavior.action ? scopedAction(behavior.action, [groupId]) : null;
  return (
    <li aria-label={behavior.label} className={`grid gap-x-10 gap-y-4 border-l-[3px] px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] ${role === 'priority' ? 'border-l-orange-500 bg-orange-50/50 dark:bg-orange-500/[0.06]' : 'border-l-transparent'}`}>
      <div className="min-w-0">
        {role === 'priority' && <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-orange-800 dark:text-orange-300"><Target size={13} aria-hidden />À renforcer en priorité</p>}
        {role === 'strongest' && <p className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300"><CheckCircle2 size={13} aria-hidden />Le plus avancé</p>}
        <h4 className="text-base font-bold text-slate-950 dark:text-slate-100">{behavior.label}</h4>
        <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{behavior.definition}</p>
        <p className="mt-3 text-[13px] leading-5 text-slate-800 dark:text-slate-200">{behavior.finding}</p>
      </div>
      <div className="min-w-0">
        <div className="flex items-center justify-between gap-3">
          <p className="flex items-baseline gap-1"><span className="text-4xl font-bold leading-none tracking-tight tabular-nums text-slate-950 dark:text-white">{behavior.mastery}</span><span className="text-sm text-slate-500 dark:text-slate-400">/ 100</span></p>
          <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${band.chip}`}><BandIcon size={12} aria-hidden />{band.label}</span>
        </div>
        <div className="mt-3"><ScaleBar behavior={behavior} /></div>
        <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">{people} mesurée{behavior.coverage.measured !== null && behavior.coverage.measured > 1 ? 's' : ''}</span>
          {behavior.evolution !== 'INSUFFICIENT_DATA' && <span className="font-semibold"><span aria-hidden>{evolution.symbol}</span> {behavior.evolutionLabel}</span>}
        </p>
        {action && <Link href={action.href} className={`mt-3 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-300 dark:hover:bg-violet-500/10 ${FOCUS}`}>{action.scoped ? 'Créer un programme pour ce groupe' : action.label}<ArrowRight size={12} aria-hidden /></Link>}
      </div>
    </li>
  );
}


/**
 * The two ends of the measured behaviours on the one 0–100 scale, side by side: the weakest above the track, the strongest below, the distance between them as a
 * segment. Read before the rows: it answers « where is the gap » at a glance; the rows say why.
 */
function GapStrip({ weakest, strongest, gap }: { weakest: BehaviorCard; strongest: BehaviorCard; gap: number }) {
  const a = weakest.mastery as number;
  const b = strongest.mastery as number;
  const zones = [{ band: 'REINFORCE', from: 0, to: MATURITY_THRESHOLDS.practice, fill: 'bg-orange-100 dark:bg-orange-500/20' }, { band: 'PRACTICE', from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid, fill: 'bg-amber-100 dark:bg-amber-500/20' }, { band: 'SOLID', from: MATURITY_THRESHOLDS.solid, to: 100, fill: 'bg-emerald-100 dark:bg-emerald-500/20' }] as const;
  return (
    <div className="border-b border-slate-100 px-5 py-5 dark:border-slate-800 sm:px-6" role="img" aria-label={`${weakest.label} : ${a} sur 100 ; ${strongest.label} : ${b} sur 100 ; ${gap} points d’écart`}>
      <div className="relative mx-3 pb-6 pt-6">
        <div className="relative h-3">
          <div className="flex h-3 gap-0.5" aria-hidden>{zones.map((z) => <span key={z.band} className={`${z.fill} first:rounded-l-full last:rounded-r-full`} style={{ width: `${z.to - z.from}%` }} />)}</div>
          <span aria-hidden className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-slate-500 dark:bg-slate-400" style={{ left: `${Math.min(a, b)}%`, width: `${gap}%` }} />
          <span aria-hidden className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-orange-600 shadow-[0_1px_4px_rgba(15,23,42,0.35)] dark:border-slate-900" style={{ left: `${a}%` }} />
          <span aria-hidden className="absolute top-1/2 h-[18px] w-[18px] -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-emerald-600 shadow-[0_1px_4px_rgba(15,23,42,0.35)] dark:border-slate-900" style={{ left: `${b}%` }} />
          <span aria-hidden className="absolute -top-6 -translate-x-1/2 text-sm font-bold tabular-nums text-orange-800 dark:text-orange-300" style={{ left: `${a}%` }}>{a}</span>
          <span aria-hidden className="absolute -bottom-6 -translate-x-1/2 text-sm font-bold tabular-nums text-emerald-700 dark:text-emerald-300" style={{ left: `${b}%` }}>{b}</span>
        </div>
      </div>
      <p className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-slate-700 dark:text-slate-300" aria-hidden>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-orange-600" />{weakest.label}</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-emerald-600" />{strongest.label}</span>
        <span className="font-semibold text-slate-900 dark:text-slate-100">{gap} points d’écart</span>
      </p>
    </div>
  );
}

/** A behaviour with no figure to show: never a bar, never a zero — a dashed line that says why, and what would make it appear. */
function WithheldRow({ behavior, groupId, minGroupSize }: { behavior: BehaviorCard; groupId: string; minGroupSize: number }) {
  const hidden = behaviorState(behavior) === 'HIDDEN';
  const action = behavior.action ? scopedAction(behavior.action, [groupId]) : null;
  return (
    <li className="flex gap-3 px-5 py-4 sm:px-6">
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400"><Lock size={13} /></span>
      <div className="min-w-0">
        <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{behavior.label} <span className="font-normal text-slate-500 dark:text-slate-400">· {hidden ? 'non affiché' : 'pas encore mesuré'}</span></h4>
        <p className="mt-0.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{hiddenBehaviorReason(behavior, minGroupSize)}</p>
        {action && <Link href={action.href} className={`mt-1.5 inline-flex min-h-9 items-center gap-1 rounded-lg text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}>{action.label}<ArrowRight size={12} aria-hidden /></Link>}
      </div>
    </li>
  );
}

/**
 * B — which behaviours: the measured ones on one shared 0–100 scale, the weakest set apart (tinted, tagged) and the strongest named, so the difference is seen
 * before it is read. Behaviours without a figure sit apart, in a dashed block: they are not bad results, they are missing ones.
 */
export function GroupBehaviors({ behaviors, groupId, minGroupSize }: { behaviors: BehaviorCard[]; groupId: string; minGroupSize: number }) {
  const split = splitBehaviors(behaviors);
  const withheld = [...split.hidden, ...split.unmeasured];
  return (
    <div className="space-y-4">
      {split.measured.length > 0 ? (
        <div className={PANEL}>
          {split.priority && split.strongest && split.gap !== null && <GapStrip weakest={split.priority} strongest={split.strongest} gap={split.gap} />}
          <ol className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Comportements mesurés">
            {split.measured.map((b) => <MeasuredRow key={b.key} behavior={b} role={split.priority?.key === b.key ? 'priority' : split.strongest?.key === b.key ? 'strongest' : null} groupId={groupId} minGroupSize={minGroupSize} />)}
          </ol>
          <p className="border-t border-slate-100 px-5 py-3 text-[11px] leading-4 text-slate-500 dark:border-slate-800 dark:text-slate-400 sm:px-6">Même échelle de 0 à 100 pour tous. Les traits blancs marquent les seuils {MATURITY_THRESHOLDS.practice} et {MATURITY_THRESHOLDS.solid} : « À renforcer » en dessous de {MATURITY_THRESHOLDS.practice}, « Solide » à partir de {MATURITY_THRESHOLDS.solid}. Ordre fixe du modèle, pas un classement.</p>
        </div>
      ) : (
        <p className={`${PANEL} px-6 py-8 text-center text-sm text-slate-600 dark:text-slate-400`}>Aucun comportement n’est encore assez mesuré pour être détaillé.</p>
      )}
      {withheld.length > 0 && (
        <section aria-label="Comportements non affichés" className="rounded-2xl border border-dashed border-slate-300 bg-slate-50/60 dark:border-slate-700 dark:bg-slate-900/40">
          <h4 className="px-5 pt-4 text-xs font-semibold uppercase tracking-[0.1em] text-slate-600 dark:text-slate-400 sm:px-6">Pas encore affichables · {withheld.length}</h4>
          {split.hidden.length > 0 && <p className="px-5 pt-1 text-xs leading-5 text-slate-600 dark:text-slate-400 sm:px-6">Un comportement apparaît dès que {minGroupSize} personnes au moins sont mesurées dessus. Ce ne sont pas de mauvais résultats : ce sont des résultats absents.</p>}
          <ul className="divide-y divide-slate-200/70 dark:divide-slate-800">
            {withheld.map((b) => <WithheldRow key={b.key} behavior={b} groupId={groupId} minGroupSize={minGroupSize} />)}
          </ul>
        </section>
      )}
    </div>
  );
}
