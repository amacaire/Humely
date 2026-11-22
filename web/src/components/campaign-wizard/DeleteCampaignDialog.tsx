"use client";

import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useT } from '../../lib/i18n';
import { useSingleFire } from '../../lib/use-single-fire';

type Props = {
  campaign: { name: string; status: string; recipientCount: number; metrics?: Partial<Record<string, number>> };
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Irreversible action → explicit consequences, a safe default focus (Annuler) and a single explicit confirmation button.
 */
export function DeleteCampaignDialog({ campaign, pending, onCancel, onConfirm }: Props) {
  const t = useT();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const events = Object.values(campaign.metrics ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !pending && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);
  const confirm = useSingleFire(onConfirm, pending);
  // The second click of a double click on the button that opened this dialog lands on the backdrop: not a request to close it.
  const openedAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => { openedAt.current = performance.now(); }, []);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-campaign-title" aria-describedby="delete-campaign-desc">
      <button type="button" tabIndex={-1} aria-label={t('Fermer')} onClick={() => !pending && performance.now() - openedAt.current > 400 && onCancel()} className="absolute inset-0 cursor-default bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle size={18} /></span>
          <div className="min-w-0">
            <h3 id="delete-campaign-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{t('Supprimer cette campagne ?')}</h3>
            <p id="delete-campaign-desc" className="mt-1 break-words text-sm text-slate-600 dark:text-slate-400">{t('« {name} » sera supprimée définitivement. Cette action est irréversible.', { name: campaign.name })}</p>
          </div>
        </div>

        <ul className="mt-4 space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
          <li>• {t('{recipients, plural, one {{recipients} destinataire} other {{recipients} destinataires}} et {events, plural, one {{events} événement} other {{events} événements}} de suivi (envois, ouvertures, clics, signalements…) supprimés.', { recipients: campaign.recipientCount, events })}</li>
          <li>• {t('Les résultats, le rapport et les parcours d’apprentissage liés disparaissent ; exportez le rapport avant si vous en avez besoin.')}</li>
          <li>• {t('Les liens déjà envoyés dans les e-mails ne fonctionneront plus.')}</li>
          <li>• {t('Les scores de risque humain seront recalculés sans cette campagne.')}</li>
        </ul>

        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">{t('Annuler')}</button>
          <button type="button" onClick={confirm} disabled={pending} className="min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white outline-offset-2 hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50">{pending ? t('Suppression…') : t('Supprimer définitivement')}</button>
        </div>
      </div>
    </div>
  );
}
