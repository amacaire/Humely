"use client";

import { AlertCircle, Check } from 'lucide-react';

export type RailStep = {
  key: string;
  label: string;
  /** What was chosen, in a few words — the rail doubles as a live summary of the programme. null until there is something to say. */
  summary: string | null;
  state: 'current' | 'done' | 'error' | 'todo';
  reachable: boolean;
};

/**
 * The seven steps as a vertical rail (from md up): where you are, what is settled, what remains, and — under each step — what was chosen. A step is "done" only when it was
 * opened AND holds a valid choice; one that was tried and is incomplete says so (icon and words, not colour alone). A step already reached can be revisited by clicking it.
 */
export function WizardRail({ steps, onGo, label }: { steps: RailStep[]; onGo: (index: number) => void; label: string }) {
  return (
    <nav aria-label={label} className="hidden w-64 shrink-0 overflow-y-auto border-r border-slate-100 bg-slate-50/60 px-4 py-5 md:block dark:border-slate-800 dark:bg-slate-950/40">
      <ol className="space-y-0.5">
        {steps.map((step, i) => {
          const current = step.state === 'current';
          return (
            <li key={step.key} className="relative">
              {i < steps.length - 1 && <span aria-hidden className={`absolute left-[1.4375rem] top-10 h-[calc(100%-1.75rem)] w-px ${step.state === 'done' ? 'bg-violet-300 dark:bg-violet-500/50' : 'bg-slate-200 dark:bg-slate-700'}`} />}
              <button
                type="button"
                disabled={!step.reachable || current}
                onClick={() => onGo(i)}
                aria-current={current ? 'step' : undefined}
                className={`group relative flex w-full items-start gap-3 rounded-xl px-2.5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none disabled:cursor-default ${current ? 'bg-white shadow-sm ring-1 ring-slate-200 dark:bg-slate-900 dark:ring-slate-700' : step.reachable ? 'hover:bg-white/70 dark:hover:bg-slate-900/60' : ''}`}
              >
                <span aria-hidden className={`mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${current ? 'bg-violet-600 text-white' : step.state === 'done' ? 'bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : step.state === 'error' ? 'bg-rose-100 text-rose-700 dark:bg-rose-500/20 dark:text-rose-200' : 'border border-slate-300 bg-white text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400'}`}>
                  {step.state === 'done' ? <Check size={14} /> : step.state === 'error' ? <AlertCircle size={14} /> : i + 1}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-semibold ${current ? 'text-slate-950 dark:text-slate-100' : step.reachable ? 'text-slate-800 dark:text-slate-200' : 'text-slate-500 dark:text-slate-400'}`}>
                    {step.label}
                    <span className="sr-only">{current ? ' (étape actuelle)' : step.state === 'done' ? ' (terminée)' : step.state === 'error' ? ' (à corriger)' : step.reachable ? '' : ' (à venir)'}</span>
                  </span>
                  {step.state === 'error' && !current
                    ? <span className="mt-0.5 block text-xs font-medium text-rose-700 dark:text-rose-300">À corriger</span>
                    : step.summary && <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-slate-400">{step.summary}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** A phone: where you are in words, and a bar that fills as you go (the rail does not fit; each step's title is right below). */
export function MobileProgress({ steps, index }: { steps: RailStep[]; index: number }) {
  const current = steps[index];
  return (
    <div className="mb-5 md:hidden">
      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Étape {index + 1} sur {steps.length} <span className="font-normal text-slate-500 dark:text-slate-400">· {current.label}</span></p>
      <div aria-hidden className="mt-2 flex gap-1.5">{steps.map((s, i) => <span key={s.key} className={`h-1.5 flex-1 rounded-full ${s.state === 'error' ? 'bg-rose-400' : i <= index ? 'bg-violet-600' : 'bg-slate-200 dark:bg-slate-700'}`} />)}</div>
    </div>
  );
}
