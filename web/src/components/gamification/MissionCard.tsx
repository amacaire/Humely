"use client";

import { ArrowRight, CheckCircle2, Flag } from 'lucide-react';
import type { ChallengeView, NextAction } from '../../lib/gamification-types';

export function MissionCard({ action }: { action: NextAction }) {
  return (
    <section aria-label="Prochaine étape" className="rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-5 dark:border-slate-800 dark:from-indigo-950/40 dark:to-slate-900">
      <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-300"><Flag size={13} aria-hidden />Prochaine étape</p>
      <h3 className="mt-2 text-base font-bold text-slate-900 dark:text-slate-100">{action.title}</h3>
      <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-400">{action.detail}</p>
      {action.kind !== 'START' && (
        <div className="mt-3">
          <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={action.percent} aria-label="Avancement" className="h-2 overflow-hidden rounded-full bg-indigo-100 dark:bg-slate-800"><div className="lx-bar h-full rounded-full bg-indigo-500" style={{ width: `${action.percent}%` }} /></div>
          {action.reward && <p className="mt-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">{action.reward}</p>}
        </div>
      )}
    </section>
  );
}

export function ChallengeCard({ challenge, onStart, starting }: { challenge: ChallengeView; onStart?: (slug: string) => void; starting?: boolean }) {
  const done = challenge.status === 'COMPLETED';
  const startable = challenge.status === 'AVAILABLE' && challenge.kind !== 'WEEKLY' && onStart;
  return (
    <article className={`rounded-2xl border p-5 ${done ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/70 dark:bg-emerald-950/30' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-slate-500">{challenge.kind === 'WEEKLY' ? 'Défi de la semaine' : 'Défi'}</p>
          <h3 className="mt-0.5 text-sm font-bold text-slate-900 dark:text-slate-100">{challenge.title}</h3>
        </div>
        <span className="shrink-0 rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 dark:bg-violet-500/15 dark:text-violet-300">+{challenge.xpReward} XP</span>
      </div>
      <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-400">{challenge.description}</p>
      <div className="mt-3">
        {done ? (
          <p className="flex items-center gap-1.5 text-sm font-semibold text-emerald-700 dark:text-emerald-400"><CheckCircle2 size={16} aria-hidden />Défi relevé, bravo !</p>
        ) : challenge.status === 'ACTIVE' ? (
          <>
            <div role="progressbar" aria-valuemin={0} aria-valuemax={challenge.target} aria-valuenow={challenge.progress} aria-label={`${challenge.title} : ${challenge.progress} sur ${challenge.target}`} className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className="lx-bar h-full rounded-full bg-violet-500" style={{ width: `${challenge.percent}%` }} /></div>
            <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{challenge.progress} sur {challenge.target}</p>
          </>
        ) : startable ? (
          <button type="button" disabled={starting} onClick={() => onStart(challenge.slug)} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-slate-950 px-4 text-xs font-semibold text-white outline-offset-2 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:bg-violet-600 dark:hover:bg-violet-500">Relever le défi<ArrowRight size={13} aria-hidden /></button>
        ) : null}
      </div>
    </article>
  );
}
