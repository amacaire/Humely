"use client";

import Link from 'next/link';
import { ArrowRight, Flag, Users } from 'lucide-react';
import type { Overview } from '../../../lib/risk';
import { groupActionPlan, type GroupActionStep } from '../../../lib/risk-group';
import { FOCUS, PANEL } from '../risk-ui';

function Step({ step }: { step: GroupActionStep }) {
  const label = step.first ? 'À faire en premier' : step.kind === 'sustain' ? 'Pour consolider' : 'Ensuite';
  return (
    <li className={`grid gap-x-8 gap-y-4 px-5 py-5 sm:px-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] ${step.first ? 'bg-violet-50/50 dark:bg-violet-500/[0.06]' : ''}`}>
      <div className="min-w-0">
        <p className={`flex items-center gap-2 text-xs font-bold ${step.first ? 'text-violet-800 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}>
          <span aria-hidden className={`flex h-5 w-5 items-center justify-center rounded-full text-[11px] tabular-nums ${step.first ? 'bg-violet-600 text-white dark:bg-violet-500' : 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200'}`}>{step.rank}</span>
          {step.first && <Flag size={12} aria-hidden />}{label}
        </p>
        <h4 className="mt-2 text-base font-bold text-slate-950 dark:text-slate-100">{step.title}</h4>
        <dl className="mt-3 space-y-2.5 text-[13px] leading-5">
          <div><dt className="text-xs font-semibold text-slate-600 dark:text-slate-400">Ce qui est constaté</dt><dd className="mt-0.5 font-medium text-slate-900 dark:text-slate-100">{step.reason}</dd></div>
          <div><dt className="text-xs font-semibold text-slate-600 dark:text-slate-400">Ce qu’on vise, sans le garantir</dt><dd className="mt-0.5 text-slate-700 dark:text-slate-300">{step.expected}</dd></div>
        </dl>
      </div>
      <div className="flex min-w-0 flex-col items-start justify-center gap-2">
        <Link href={step.primary.href} className={`inline-flex min-h-10 items-center gap-1.5 rounded-lg bg-slate-950 px-4 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500 ${FOCUS}`}>{step.primary.label}<ArrowRight size={14} aria-hidden /></Link>
        {step.secondary && <Link href={step.secondary.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 ${FOCUS}`}>{step.secondary.label}</Link>}
        {step.review && <Link href={step.review.href} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${FOCUS}`}><Users size={12} aria-hidden />{step.review.label}</Link>}
        {step.primary.href.startsWith('/programs?create=1') && <p className="text-[11px] leading-4 text-slate-500 dark:text-slate-400">Le formulaire s’ouvre prérempli ; rien n’est créé avant votre validation.</p>}
      </div>
    </li>
  );
}

/**
 * D — what to do now, for this group: the server's recommendations in its own order, each with the finding that triggers it (and its figures), what it aims at,
 * and the existing screen that carries it out. The first step is the one to begin with. No button here does anything by itself: each one opens a screen.
 */
export function GroupActions({ actions, groupId, individualAccess, lowReliability }: { actions: Overview['priorityActions']; groupId: string; individualAccess: boolean; lowReliability: boolean }) {
  const steps = groupActionPlan(actions, groupId, individualAccess);
  return (
    <div className={PANEL}>
      {steps.length === 0 ? (
        <div className="px-6 py-8 text-center">
          <p className="text-sm text-slate-700 dark:text-slate-300">Aucune action prioritaire pour ce groupe pour le moment : aucune règle n’est déclenchée par les chiffres actuels.</p>
          {lowReliability && <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">La mesure est encore fragile : des simulations régulières donneront de quoi décider.</p>}
          {lowReliability && <Link href="/programs?create=1" className={`mt-4 inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-700 dark:bg-slate-900 dark:text-violet-300 ${FOCUS}`}>Programmer des simulations régulières<ArrowRight size={14} aria-hidden /></Link>}
        </div>
      ) : (
        <ol className="divide-y divide-slate-100 dark:divide-slate-800" aria-label="Actions recommandées pour ce groupe">{steps.map((s) => <Step key={s.key} step={s} />)}</ol>
      )}
    </div>
  );
}
