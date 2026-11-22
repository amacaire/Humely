"use client";

import Link from 'next/link';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { primaryClass, secondaryClass } from './ui';
import type { Outcome } from './wizard-model';

export type Done =
  | { kind: 'saved'; id: string; name: string; outcome: Outcome; edited: boolean; recipients: number; when: string | null }
  | { kind: 'launch-failed'; id: string; name: string; reason: string; smtp: boolean };

/**
 * What just happened, and what to do next — in the dialog, not in a notification that disappears. The campaign exists by now (the list behind has already refreshed):
 * a launch that failed after the save says so and points to the draft, instead of closing as if nothing was kept.
 */
export function SuccessPanel({ done, onClose }: { done: Done; onClose: () => void }) {
  const t = useT();
  const failed = done.kind === 'launch-failed';
  const Icon = failed ? AlertTriangle : CheckCircle2;

  let title: string;
  let text: string;
  if (done.kind === 'launch-failed') {
    title = t('Brouillon enregistré, lancement impossible');
    text = t('« {name} » est bien enregistrée en brouillon, mais l’envoi n’a pas pu démarrer : {reason}', { name: done.name, reason: done.reason });
  } else if (done.outcome === 'launched') {
    title = t('Campagne lancée');
    text = t('« {name} » : les e-mails partent à {count, plural, one {# destinataire} other {# destinataires}}. Suivez les réactions depuis la page de la campagne.', { name: done.name, count: done.recipients });
  } else if (done.outcome === 'scheduled') {
    title = t('Campagne programmée');
    text = done.when ? t('« {name} » partira le {date}.', { name: done.name, date: done.when }) : t('« {name} » partira à la date choisie.', { name: done.name });
  } else if (done.edited) {
    title = t('Brouillon mis à jour');
    text = t('Les modifications de « {name} » sont enregistrées. Aucun e-mail n’est parti.', { name: done.name });
  } else {
    title = t('Brouillon créé');
    text = t('« {name} » est enregistrée. Aucun e-mail n’est parti : lancez-la quand vous serez prêt.', { name: done.name });
  }

  return (
    <section aria-labelledby="wizard-step-title" className="flex min-h-full flex-col items-center justify-center px-2 py-8 text-center">
      <span aria-hidden className={`flex h-14 w-14 items-center justify-center rounded-full ${failed ? 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300' : 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300'}`}><Icon size={28} /></span>
      <h3 id="wizard-step-title" tabIndex={-1} className="mt-5 text-xl font-semibold tracking-tight text-slate-950 outline-none dark:text-slate-100">{title}</h3>
      <p role={failed ? 'alert' : 'status'} className="mt-2 max-w-md text-[15px] leading-6 text-slate-600 dark:text-slate-300">{text}</p>
      <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
        <Link href={`/campaigns/${done.id}`} className={primaryClass}>{t('Voir la campagne')}</Link>
        {done.kind === 'launch-failed' && done.smtp && <Link href="/settings/smtp" target="_blank" className={secondaryClass}>{t('Configurer le serveur d’envoi')}</Link>}
        <button type="button" onClick={onClose} className={secondaryClass}>{t('Fermer')}</button>
      </div>
    </section>
  );
}
