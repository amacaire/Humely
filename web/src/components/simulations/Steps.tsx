import { Check, X } from 'lucide-react';
import { useT } from '../../lib/i18n';

export type StepState = 'done' | 'current' | 'upcoming' | 'failed';
export type StepItem = { label: string; sub?: string; state: StepState };

/**
 * A short journey, as it really stands: each step is done, the one in progress, still ahead, or failed. A number or a symbol carries the state (never colour alone),
 * and the state is also spoken ("terminée", "en cours"…). Horizontal from the tablet up, vertical on a phone.
 */
export function Steps({ steps, label }: { steps: StepItem[]; label: string }) {
  const t = useT();
  const word: Record<StepState, string> = { done: t('terminée'), current: t('en cours'), upcoming: t('à venir'), failed: t('échouée') };
  return (
    <ol aria-label={label} className="grid gap-3 sm:grid-flow-col sm:auto-cols-fr sm:gap-4">
      {steps.map((step, index) => (
        <li key={step.label} aria-current={step.state === 'current' || step.state === 'failed' ? 'step' : undefined} className="relative flex items-start gap-3 sm:flex-col sm:gap-2">
          <span aria-hidden className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${
            step.state === 'done' ? 'bg-emerald-600 text-white dark:bg-emerald-500'
              : step.state === 'failed' ? 'bg-rose-600 text-white dark:bg-rose-500'
              : step.state === 'current' ? 'bg-violet-600 text-white ring-4 ring-violet-100 dark:ring-violet-500/20'
              : 'border border-slate-300 bg-white text-slate-600 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-300'}`}>
            {step.state === 'done' ? <Check size={16} /> : step.state === 'failed' ? <X size={16} /> : index + 1}
          </span>
          <span className="min-w-0">
            <span className={`block text-sm font-semibold ${step.state === 'upcoming' ? 'text-slate-600 dark:text-slate-400' : 'text-slate-950 dark:text-slate-100'}`}>{step.label}<span className="sr-only"> — {word[step.state]}</span></span>
            {step.sub && <span className="mt-0.5 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{step.sub}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
