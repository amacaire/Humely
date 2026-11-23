import type { ReactNode } from 'react';
import { progressParts } from '../../lib/training-report-model';

/** One palette for the whole report, with a meaning: finished = green, started but not finished = violet, not started = the empty track. */
export const PROGRESS = {
  done: { bar: 'bg-emerald-600 dark:bg-emerald-500', dot: 'bg-emerald-600 dark:bg-emerald-500' },
  inProgress: { bar: 'bg-violet-500 dark:bg-violet-400', dot: 'bg-violet-500 dark:bg-violet-400' },
  notStarted: { bar: 'bg-slate-300 dark:bg-slate-600', dot: 'bg-slate-300 dark:bg-slate-600' },
} as const;

export const surface = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';

/** The bar of a line (a person or a course): finished, started and not started side by side, to the scale of what was assigned. The words next to it say the same. */
export function ProgressBar({ line, className = 'h-2' }: { line: { assigned: number; startedCount: number; completedCount: number }; className?: string }) {
  const { done, inProgress } = progressParts(line);
  const pct = (n: number) => `${(100 * n) / Math.max(line.assigned, 1)}%`;
  return (
    <span aria-hidden className={`flex w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800 ${className}`}>
      <span className={`h-full ${PROGRESS.done.bar}`} style={{ width: pct(done) }} />
      <span className={`h-full ${PROGRESS.inProgress.bar}`} style={{ width: pct(inProgress) }} />
    </span>
  );
}

/** A heading with what it covers underneath, the same way everywhere on the page. */
export function SectionHead({ id, title, hint, aside }: { id: string; title: ReactNode; hint?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h3 id={id} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
        {hint && <p className="mt-1 max-w-2xl text-[13px] leading-5 text-slate-600 dark:text-slate-400">{hint}</p>}
      </div>
      {aside}
    </div>
  );
}
