"use client";

import { Flame, Sparkles } from 'lucide-react';
import { useCountUp } from '../../lib/use-count-up';
import { BadgeIcon } from './BadgeIcon';

type Props = {
  name: string;
  level: number;
  icon: string;
  description?: string;
  totalXp: number;
  percent: number;
  nextLevel: { name: string; remaining: number } | null;
  streak?: { current: number; best: number } | null;
  compact?: boolean;
};

/** Level, animated XP total and progress toward the next level. The bar is a real progressbar for assistive tech. */
export function LevelCard({ name, level, icon, description, totalXp, percent, nextLevel, streak, compact }: Props) {
  const xp = useCountUp(totalXp);
  return (
    <section aria-label="Votre niveau" className="relative overflow-hidden rounded-3xl border border-violet-100 bg-gradient-to-br from-violet-50 via-white to-indigo-50 p-6 text-slate-900 shadow-sm shadow-violet-900/5 dark:border-slate-800 dark:from-violet-950/50 dark:via-slate-900 dark:to-slate-900 dark:text-slate-100 dark:shadow-none">
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-amber-200/40 blur-3xl dark:bg-amber-400/10" />
      <div className="flex items-start gap-4">
        <span aria-hidden className="lx-pop relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 text-violet-700 shadow-sm ring-1 ring-violet-100 dark:text-violet-300 dark:ring-slate-700"><BadgeIcon name={icon} size={26} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">Niveau {level}</p>
          <h2 className="text-2xl font-bold tracking-tight">{name}</h2>
          {!compact && description && <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{description}</p>}
        </div>
        <div className="text-right">
          <p className="text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100" aria-label={`${totalXp} points d’expérience`}>{xp}</p>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-violet-600 dark:text-violet-300">XP</p>
        </div>
      </div>
      <div className="mt-5">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={nextLevel ? `Progression vers le niveau ${nextLevel.name}` : 'Niveau maximal atteint'} className="h-2.5 overflow-hidden rounded-full bg-violet-100 dark:bg-slate-800">
          <div className="lx-bar h-full rounded-full bg-gradient-to-r from-violet-500 via-indigo-500 to-fuchsia-500" style={{ width: `${percent}%` }} />
        </div>
        <p className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
          <span className="flex items-center gap-1.5"><Sparkles size={13} aria-hidden />{nextLevel ? `Encore ${nextLevel.remaining} XP pour devenir ${nextLevel.name}` : 'Vous avez atteint le plus haut niveau.'}</span>
          {streak && streak.current > 0 && <span className="flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30"><Flame size={13} aria-hidden />Série de {streak.current}</span>}
        </p>
      </div>
    </section>
  );
}
