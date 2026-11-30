'use client';

import { Check } from 'lucide-react';
import { useT } from '../../../lib/i18n';

export type ImportStep = 'file' | 'preview' | 'result';
const STEPS: ImportStep[] = ['file', 'preview', 'result'];

/**
 * Where the person is in the three steps: what is done (a check), where they are (the number, filled), what remains. Small on purpose: the step's
 * own content is the page. Below `sm` only the current label is written; the screen reader always gets all three with their state.
 */
export function ImportStepper({ step }: { step: ImportStep }) {
  const t = useT();
  const labels: Record<ImportStep, string> = { file: t('Fichier'), preview: t('Vérification'), result: t('Résultat') };
  const states: Record<'done' | 'current' | 'todo', string> = { done: t('terminée'), current: t('en cours'), todo: t('à venir') };
  const current = STEPS.indexOf(step);
  return (
    <ol aria-label={t('Étapes de l’import')} className="flex items-center gap-2 text-[13px] font-semibold">
      {STEPS.map((id, index) => {
        const state = index < current ? 'done' : index === current ? 'current' : 'todo';
        return (
          <li key={id} aria-current={state === 'current' ? 'step' : undefined} className="flex items-center gap-2">
            {index > 0 && <span aria-hidden className={`h-px w-6 transition-colors duration-300 sm:w-10 motion-reduce:transition-none ${index <= current ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
            <span aria-hidden className={`flex h-6 w-6 items-center justify-center rounded-full border text-[11px] font-bold transition-colors duration-300 motion-reduce:transition-none ${state === 'done' ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500' : state === 'current' ? 'border-violet-600 bg-violet-50 text-violet-700 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-300' : 'border-slate-300 text-slate-500 dark:border-slate-600 dark:text-slate-400'}`}>{state === 'done' ? <Check size={13} strokeWidth={3} /> : index + 1}</span>
            <span className={`${state === 'current' ? 'text-slate-950 dark:text-slate-100' : 'max-sm:hidden text-slate-500 dark:text-slate-400'}`}>{labels[id]}<span className="sr-only"> ({states[state]})</span></span>
          </li>
        );
      })}
    </ol>
  );
}
