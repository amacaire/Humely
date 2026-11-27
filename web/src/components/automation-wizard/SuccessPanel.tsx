"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { primaryClass, secondaryClass } from '../campaign-wizard/ui';
import type { Outcome } from './automation-model';

/** `subject`: the noun of what was created (a training programme is « un programme », masculine); `href`: where its page is. Both default to the simulation automation's. */
export type Done = { id: string; name: string; outcome: Outcome; reason: string | null; firstHuman: string | null; subject?: 'automatisation' | 'programme'; href?: string };

/**
 * What just happened and what to do next — in the dialog, not in a notification that disappears. The automation exists by now (the list behind has already refreshed): an activation that was
 * refused after the save says so, with the reason, and points to the draft.
 */
export function SuccessPanel({ done, onClose }: { done: Done; onClose: () => void }) {
  const failed = done.outcome === 'activation-failed';
  const Icon = failed ? AlertTriangle : CheckCircle2;
  const programme = done.subject === 'programme';
  const title = failed ? (programme ? 'Enregistré en brouillon, activation impossible' : 'Enregistrée en brouillon, activation impossible') : done.outcome === 'activated' ? (programme ? 'Programme activé' : 'Automatisation activée') : 'Brouillon créé';
  const text = failed
    ? `« ${done.name} » est bien ${programme ? 'enregistré' : 'enregistrée'} en brouillon, mais l’activation a échoué : ${done.reason ?? 'raison inconnue'}`
    : done.outcome === 'activated'
      ? done.firstHuman ? `« ${done.name} » démarrera le ${done.firstHuman}. Vous pouvez ${programme ? 'le' : 'la'} mettre en pause à tout moment.` : `« ${done.name} » est ${programme ? 'actif' : 'active'}. Vous pouvez ${programme ? 'le' : 'la'} mettre en pause à tout moment.`
      : programme
        ? `« ${done.name} » est enregistré. Rien n’est assigné tant que vous ne l’avez pas activé : vérifiez l’aperçu du premier cycle sur sa page, puis activez-le.`
        : `« ${done.name} » est enregistrée. Rien n’est envoyé tant que vous ne l’avez pas activée : vérifiez l’aperçu de la première campagne, puis activez-la.`;
  return (
    <section aria-labelledby="wizard-step-title" className="flex min-h-full flex-col items-center justify-center px-2 py-8 text-center">
      <span aria-hidden className={`flex h-14 w-14 items-center justify-center rounded-full ${failed ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'}`}><Icon size={28} /></span>
      <h3 id="wizard-step-title" tabIndex={-1} className="mt-5 text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-100">{title}</h3>
      <p role={failed ? 'alert' : 'status'} className="mt-2 max-w-md text-[15px] leading-6 text-slate-600 dark:text-slate-300">{text}</p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link href={done.href ?? `/automatisation/${done.id}`} className={primaryClass}>{programme ? 'Voir le programme' : 'Voir l’automatisation'}</Link>
        <button type="button" onClick={onClose} className={secondaryClass}>Fermer</button>
      </div>
    </section>
  );
}
