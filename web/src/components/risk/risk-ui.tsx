"use client";

import type { ReactNode } from 'react';
import type { MaturityBlock } from '../../lib/risk';

/** The card every block of the dashboard sits on — the same surface as the rest of the app. */
export const PANEL = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900';

export const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-1 dark:focus-visible:ring-offset-slate-900';

/** One of the dashboard's questions. The question is the title: the reader always knows which one the block below answers. */
export function SectionHeader({ id, title, lead, aside }: { id: string; title: string; lead: string; aside?: ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div className="min-w-0">
        <h3 id={id} className="text-lg font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
        <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{lead}</p>
      </div>
      {aside}
    </div>
  );
}

const STEPS = { NONE: 0, LOW: 1, MEDIUM: 2, HIGH: 3 } as const;
const STEP_WORD = { NONE: 'Aucune mesure', LOW: 'Faible', MEDIUM: 'Moyenne', HIGH: 'Élevée' } as const;

/** Reliability is NOT a maturity band: violet segments, a word, never green/orange — so a fragile measure is never read as a bad result. */
export function ReliabilityMeter({ level, showWord = true }: { level: MaturityBlock['reliability']['level']; showWord?: boolean }) {
  const filled = STEPS[level];
  return (
    <span className="inline-flex items-center gap-2" role="img" aria-label={`Fiabilité ${STEP_WORD[level].toLowerCase()}`}>
      <span className="flex gap-1" aria-hidden>
        {[1, 2, 3].map((i) => <span key={i} className={`h-1.5 w-6 rounded-full ${i <= filled ? 'bg-violet-600 dark:bg-violet-400' : 'bg-slate-200 dark:bg-slate-700'}`} />)}
      </span>
      {showWord && <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">{STEP_WORD[level]}</span>}
    </span>
  );
}

/** A thin proportion bar (people measured out of everybody). Its scale is always 0 → total, so two bars are comparable. */
export function ProportionBar({ part, total, label }: { part: number | null; total: number; label: string }) {
  const width = part === null || total <= 0 ? 0 : Math.min(100, Math.round((part / total) * 100));
  return (
    <span className="block h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800" role="img" aria-label={label}>
      <span className="block h-full rounded-full bg-slate-500 dark:bg-slate-400" style={{ width: `${width}%` }} />
    </span>
  );
}
