"use client";

import { Check, Loader2 } from 'lucide-react';
import { GENERATION_STEP_LABEL, type GenerationStep } from '../../lib/ai-assistant';

/** The stages the server has really announced, in order: finished ones ticked, the current one turning. Nothing here is a timer or a guess — before the first
 * announcement it only says the request is on its way. The duration is an indication from observation, never a promise. */
export function GenerationProgress({ steps }: { steps: GenerationStep[] }) {
  const current = steps.length - 1;
  return (
    <div role="status" aria-live="polite" className="rounded-2xl border border-violet-100 dark:border-violet-900/50 bg-violet-50/60 dark:bg-violet-500/10 p-5">
      <p className="text-sm font-bold text-slate-900 dark:text-slate-100">L’IA prépare votre formation</p>
      <ol className="mt-3 space-y-2">
        {steps.length === 0 && (
          <li className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300"><Loader2 size={15} className="shrink-0 animate-spin text-violet-600 motion-reduce:animate-none" aria-hidden />Envoi de votre demande…</li>
        )}
        {steps.map((step, index) => (
          <li key={`${step}-${index}`} className={`flex items-center gap-2.5 text-sm ${index === current ? 'font-semibold text-slate-900 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>
            {index === current ? <Loader2 size={15} className="shrink-0 animate-spin text-violet-600 motion-reduce:animate-none" aria-hidden /> : <Check size={15} className="shrink-0 text-emerald-600" aria-hidden />}
            {GENERATION_STEP_LABEL[step]}{index === current ? '…' : ''}
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">Comptez en général une à deux minutes, parfois trois ou quatre. Restez sur cette page : rien n’est créé tant que vous n’avez pas validé la proposition.</p>
    </div>
  );
}
