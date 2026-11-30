'use client';

import { Download, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { DELETION_GRACE_DAYS } from '../../lib/privacy-view';
import { useLocale, useT } from '../../lib/i18n';
import { Modal } from '../ui/Modal';
import { quietButton, focusRing } from '../ui/button-styles';
import { inputClass } from '../ui/FormField';

/**
 * Asking for the deletion of the organisation, in two steps that do not repeat each other. First, what it means — the three moments (the request, the 30 days in which an owner can cancel, the
 * deletion itself, after review by the Humely team) and a last chance to export the data. Then the confirmation: the organisation's exact name and the account's password, which the server checks.
 * The request itself deletes nothing.
 */
export function DeletionRequestDialog({ open, onClose, organizationName, onExport, exporting, exported, onSubmit, pending, error }: {
  open: boolean;
  onClose: () => void;
  organizationName: string;
  onExport: () => void;
  exporting: boolean;
  exported: boolean;
  onSubmit: (confirmName: string, password: string) => void;
  pending: boolean;
  error: string | null;
}) {
  const t = useT();
  const locale = useLocale();
  const [step, setStep] = useState<1 | 2>(1);
  // Mounted when the dialog is opened: the instant is the one of the request, and nothing typed survives a closing.
  const [openedAt] = useState(() => Date.now());
  const [typedName, setTypedName] = useState('');
  const [password, setPassword] = useState('');
  const normalise = (v: string) => v.replace(/\s+/g, ' ').trim().toLocaleLowerCase(locale);
  const nameOk = normalise(typedName) === normalise(organizationName);
  const close = onClose;
  const earliest = new Date(openedAt + DELETION_GRACE_DAYS * 86_400_000).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });
  const moments = [
    { title: t('Aujourd’hui : la demande'), text: t('Rien n’est supprimé. Tous les administrateurs sont prévenus.') },
    { title: t('{count} jours pour annuler', { count: DELETION_GRACE_DAYS }), text: t('Un propriétaire peut annuler la demande à tout moment, jusqu’au {date}. Les administrateurs sont prévenus de nouveau 7 jours, puis 1 jour avant.', { date: earliest }) },
    { title: t('Ensuite : la suppression définitive'), text: t('Sans annulation, l’organisation et toutes ses données sont supprimées automatiquement dans la nuit qui suit : employés, campagnes, résultats, formations et réglages. Personne n’a à le valider, et c’est irréversible.') },
  ];

  return (
    <Modal
      open={open}
      onClose={close}
      title={step === 1 ? t('Demander la suppression de l’organisation') : t('Confirmer la demande de suppression')}
      description={step === 1 ? t('Voici ce qui va se passer.') : t('Cette confirmation identifie la personne qui fait la demande.')}
      width="lg"
      closeOnBackdrop={false}
      footer={step === 1 ? (
        <>
          <button type="button" onClick={close} className={quietButton}>{t('Annuler')}</button>
          <button type="button" onClick={() => setStep(2)} className={`${quietButton} border-rose-300 text-rose-800 hover:bg-rose-50 dark:border-rose-500/50 dark:text-rose-200 dark:hover:bg-rose-500/10`}>{t('Continuer')}</button>
        </>
      ) : (
        <>
          <button type="button" onClick={() => setStep(1)} disabled={pending} className={quietButton}>{t('Retour')}</button>
          <button type="submit" form="deletion-form" disabled={!nameOk || !password || pending} className={`inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-40 ${focusRing}`}><Trash2 size={15} aria-hidden />{pending ? t('Envoi…') : t('Demander la suppression')}</button>
        </>
      )}
    >
      {step === 1 ? (
        <div className="space-y-6">
          <ol className="space-y-4">
            {moments.map((m, i) => (
              <li key={m.title} className="flex gap-3.5">
                <span aria-hidden className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${i === 2 ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200' : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200'}`}>{i + 1}</span>
                <div><p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{m.title}</p><p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">{m.text}</p></div>
              </li>
            ))}
          </ol>
          <div className="rounded-xl bg-slate-50 px-4 py-3.5 dark:bg-slate-800/60">
            <p className="text-sm font-semibold text-slate-950 dark:text-slate-100">{t('Exportez vos données avant')}</p>
            <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">{t('Après la suppression, elles ne pourront plus être récupérées.')}</p>
            <button type="button" onClick={onExport} disabled={exporting} className={`${quietButton} mt-3`}><Download size={15} aria-hidden />{exporting ? t('Préparation…') : exported ? t('Exporter à nouveau') : t('Exporter les données')}</button>
            {exported && <p role="status" className="mt-2 text-[13px] font-medium text-emerald-800 dark:text-emerald-300">{t('Export téléchargé.')}</p>}
          </div>
        </div>
      ) : (
        <form id="deletion-form" onSubmit={(e) => { e.preventDefault(); if (nameOk && password && !pending) onSubmit(typedName, password); }} className="space-y-5">
          <div>
            <label htmlFor="deletion-name" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Saisissez le nom de l’organisation :')} <strong className="select-all font-semibold text-slate-950 dark:text-slate-100">{organizationName}</strong></label>
            <input id="deletion-name" value={typedName} onChange={(e) => setTypedName(e.target.value)} autoComplete="off" className={inputClass()} />
          </div>
          <div>
            <label htmlFor="deletion-password" className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{t('Votre mot de passe')}</label>
            <input id="deletion-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" aria-describedby={error ? 'deletion-error' : undefined} aria-invalid={Boolean(error)} className={inputClass({ invalid: Boolean(error) })} />
          </div>
          {error && <p id="deletion-error" role="alert" className="text-sm font-medium text-rose-700 dark:text-rose-300">{error}</p>}
        </form>
      )}
    </Modal>
  );
}
