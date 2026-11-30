'use client';

import { Check, Loader2 } from 'lucide-react';
import { tx, useT } from '../../lib/i18n';
import type { StepStatus } from '../../lib/directory-connect';
import type { DirectoryProvider } from './directory-providers';

const STEPS: Record<DirectoryProvider, { title: string; text: string }[]> = {
  microsoft: [
    { title: tx('Identifier'), text: tx('Collez l’identifiant de votre annuaire Microsoft.') },
    { title: tx('Autoriser'), text: tx('Chez Microsoft, un administrateur général accepte la lecture, une seule fois.') },
    { title: tx('Importer'), text: tx('De retour dans Humely, vous choisissez qui importer.') },
  ],
  google: [
    { title: tx('Identifier'), text: tx('Indiquez le domaine de votre Google Workspace.') },
    { title: tx('Autoriser'), text: tx('Chez Google, un super administrateur accepte la lecture, une seule fois.') },
    { title: tx('Importer'), text: tx('De retour dans Humely, vous choisissez qui importer.') },
  ],
};

/**
 * The three steps of the connection, drawn for what they are: where the person is now (a check for what is done, the number for the current
 * step, a spinner while the page leaves for the provider). Horizontal from `sm`, a vertical rail on a phone where only the current step spells itself out (the form must stay in view). Not interactive: the form below is.
 */
export function ConnectJourney({ provider, statuses, redirecting = false }: { provider: DirectoryProvider; statuses: [StepStatus, StepStatus, StepStatus]; redirecting?: boolean }) {
  const t = useT();
  const steps = STEPS[provider];
  const label: Record<StepStatus, string> = { done: t('terminée'), current: t('en cours'), todo: t('à venir') };

  return (
    <ol aria-label={t('Les trois étapes de la connexion')} className="grid gap-0 sm:grid-cols-3 sm:gap-x-5">
      {steps.map((step, index) => {
        const status = statuses[index];
        const last = index === steps.length - 1;
        return (
          <li key={step.title} aria-current={status === 'current' ? 'step' : undefined} className="relative pb-5 pl-11 last:pb-0 sm:pb-0 sm:pl-0 sm:pt-10">
            <span aria-hidden className={`absolute left-0 top-0 flex h-8 w-8 items-center justify-center rounded-full border-2 text-xs font-bold transition-colors duration-300 motion-reduce:transition-none ${status === 'done' ? 'border-violet-600 bg-violet-600 text-white dark:border-violet-500 dark:bg-violet-500' : status === 'current' ? 'border-violet-600 bg-white text-violet-700 ring-4 ring-violet-100 dark:border-violet-400 dark:bg-slate-900 dark:text-violet-300 dark:ring-violet-500/20' : 'border-slate-300 bg-white text-slate-500 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-400'}`}>
              {status === 'done' ? <Check size={15} strokeWidth={3} /> : status === 'current' && redirecting && index === 1 ? <Loader2 size={15} className="animate-spin motion-reduce:animate-none" /> : index + 1}
            </span>
            {!last && <span aria-hidden className={`absolute left-4 top-9 bottom-1 w-px transition-colors duration-300 sm:bottom-auto sm:left-10 sm:-right-4 sm:top-4 sm:h-px sm:w-auto motion-reduce:transition-none ${status === 'done' ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-700'}`} />}
            <p className={`text-sm font-semibold ${status === 'todo' ? 'text-slate-600 dark:text-slate-400' : 'text-slate-950 dark:text-slate-100'}`}>{t(step.title)}<span className="sr-only"> ({label[status]})</span></p>
            <p className={`mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400 ${status === 'current' ? '' : 'max-sm:hidden'}`}>{t(step.text)}</p>
          </li>
        );
      })}
    </ol>
  );
}
