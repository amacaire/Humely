'use client';

import { Check } from 'lucide-react';
import { useT } from '../../lib/i18n';

/** Two letters for the sender's avatar, from the name shown. */
export function senderInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts.length > 1 ? `${parts[0][0]}${parts[1][0]}` : (parts[0] ?? '').slice(0, 2)) || '?').toUpperCase();
}

/**
 * What the person who receives a simulation reads in their inbox about its sender: the name, then the address. It is fed by the form itself and says so; the subject and
 * the time are a stand-in, marked as such — only the sender is what this page configures.
 */
export function InboxPreview({ name, email, saved }: { name: string; email: string; saved: boolean }) {
  const t = useT();
  const shownName = name.trim();
  const shownEmail = email.trim();
  return (
    <figure aria-label={t('Aperçu de l’expéditeur dans la boîte de réception')} className="min-w-0">
      <figcaption className="mb-2 flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 dark:text-slate-400">
        <span>{t('Ce que verra le collaborateur')}</span>
        <span className="inline-flex items-center gap-1 font-medium">{saved ? <><Check size={12} aria-hidden />{t('Enregistré')}</> : t('Non enregistré')}</span>
      </figcaption>
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-950/50">
        <div className="flex items-start gap-3 rounded-lg bg-white p-3 shadow-sm ring-1 ring-slate-950/5 dark:bg-slate-900 dark:ring-white/10">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-100 text-sm font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{senderInitials(shownName)}</span>
          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className={`truncate text-sm font-semibold ${shownName ? 'text-slate-950 dark:text-slate-100' : 'text-slate-500 dark:text-slate-400'}`}>{shownName || t('Nom de l’expéditeur')}</p>
              <span aria-hidden className="shrink-0 text-xs text-slate-500 dark:text-slate-400">09:41</span>
            </div>
            <p className={`truncate text-xs ${shownEmail ? 'text-slate-600 dark:text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>{shownEmail ? `<${shownEmail}>` : t('adresse@votre-domaine.fr')}</p>
            <p aria-hidden className="mt-2 truncate text-sm text-slate-800 dark:text-slate-200">{t('Objet du message de simulation')}</p>
            <p aria-hidden className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{t('Les premières lignes du message apparaissent ici…')}</p>
          </div>
        </div>
      </div>
      <p className="mt-2 text-xs leading-5 text-slate-600 dark:text-slate-400">{t('Seuls le nom et l’adresse viennent de cette page ; l’objet et le contenu dépendent de chaque simulation.')}</p>
    </figure>
  );
}
