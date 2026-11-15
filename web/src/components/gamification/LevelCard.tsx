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
  /** For pages drawn in light colours whatever the theme (the employee space): the dark-theme classes are left out. */
  lightOnly?: boolean;
};

/** Level, animated XP total and progress toward the next level. The bar is a real progressbar for assistive tech. */
export function LevelCard({ name, level, icon, description, totalXp, percent, nextLevel, streak, compact, lightOnly }: Props) {
  const xp = useCountUp(totalXp);
  const k = (classes: string) => (lightOnly ? classes.replace(/\s?dark:\S+/g, '') : classes);
  return (
    <section aria-label="Votre niveau" className={k("relative overflow-hidden rounded-3xl border border-slate-200 bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.16),#ffffff_55%)] p-6 text-slate-900 shadow-sm dark:border-slate-800 dark:bg-[linear-gradient(to_bottom_left,rgba(79,57,246,0.24),#0f172a_60%)] dark:text-slate-100")}>
      <div className="flex items-start gap-4">
        <span aria-hidden className={k("lx-pop relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white dark:bg-slate-900 text-[#4F39F6] shadow-sm ring-1 ring-slate-200 dark:text-[#a5a0ff] dark:ring-slate-700")}><BadgeIcon name={icon} size={26} /></span>
        <div className="min-w-0 flex-1">
          <p className={k("text-xs font-semibold uppercase tracking-wider text-[#4F39F6] dark:text-[#a5a0ff]")}>Niveau {level}</p>
          <h2 className="text-2xl font-bold tracking-tight">{name}</h2>
          {!compact && description && <p className={k("mt-1 text-sm text-slate-600 dark:text-slate-400")}>{description}</p>}
        </div>
        <div className="text-right">
          <p className={k("text-3xl font-bold tabular-nums text-slate-900 dark:text-slate-100")} aria-label={`${totalXp} points d’expérience`}>{xp}</p>
          <p className={k("text-[11px] font-semibold uppercase tracking-wider text-[#4F39F6] dark:text-[#a5a0ff]")}>XP</p>
        </div>
      </div>
      <div className="mt-5">
        <div role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label={nextLevel ? `Progression vers le niveau ${nextLevel.name}` : 'Niveau maximal atteint'} className={k("h-2.5 overflow-hidden rounded-full bg-[#4F39F6]/15 dark:bg-slate-800")}>
          <div className="lx-bar h-full rounded-full bg-[#4F39F6]" style={{ width: `${percent}%` }} />
        </div>
        <p className={k("mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400")}>
          <span className="flex items-center gap-1.5"><Sparkles size={13} aria-hidden />{nextLevel ? `Encore ${nextLevel.remaining} XP pour devenir ${nextLevel.name}` : 'Vous avez atteint le plus haut niveau.'}</span>
          {streak && streak.current > 0 && <span className={k("flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:ring-amber-500/30")}><Flame size={13} aria-hidden />Série de {streak.current}</span>}
        </p>
      </div>
    </section>
  );
}
