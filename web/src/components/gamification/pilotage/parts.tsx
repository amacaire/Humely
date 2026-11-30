"use client";

import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Move } from '../../../lib/league-pilotage';

/** A movement against the previous period: arrow AND words, framed green for an improvement, red for a worsening, grey when it is not readable. */
export function MovePill({ move, unitLabel }: { move: Move; unitLabel?: string }) {
  const Icon = move.direction === 'up' ? ArrowUpRight : move.direction === 'down' ? ArrowDownRight : Minus;
  const tone = move.verdict === 'better' ? 'border-emerald-500 bg-emerald-50 text-emerald-800 dark:border-emerald-400 dark:bg-emerald-500/15 dark:text-emerald-300' : move.verdict === 'worse' ? 'border-rose-500 bg-rose-50 text-rose-800 dark:border-rose-400 dark:bg-rose-500/15 dark:text-rose-300' : 'border-slate-300 bg-slate-50 text-slate-700 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-300';
  const words = move.verdict === 'better' ? 'en amélioration' : move.verdict === 'worse' ? 'en dégradation' : move.direction === 'flat' ? 'stable' : 'écart non significatif';
  const sign = move.points > 0 ? '+' : move.points < 0 ? '−' : '';
  return (
    <span className={`inline-flex flex-wrap items-center gap-x-1.5 rounded-lg border-2 px-2.5 py-0.5 text-sm font-semibold ${tone}`}>
      <Icon size={15} aria-hidden />{sign}{Math.abs(move.points)} {unitLabel ?? (move.unit === '%' ? '%' : 'pts')}<span className="font-medium">· {words}</span>
    </span>
  );
}

export const PANEL = 'rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900';

export function PanelHeading({ id, title, description, aside }: { id: string; title: ReactNode; description?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h3 id={id} className="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
        {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
      {aside}
    </div>
  );
}
