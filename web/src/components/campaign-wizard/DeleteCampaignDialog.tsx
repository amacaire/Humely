"use client";

import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef } from 'react';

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
  const cancelRef = useRef<HTMLButtonElement>(null);
  const events = Object.values(campaign.metrics ?? {}).reduce<number>((sum, n) => sum + (n ?? 0), 0);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !pending && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="delete-campaign-title" aria-describedby="delete-campaign-desc">
      <button type="button" tabIndex={-1} aria-label="Fermer" onClick={() => !pending && onCancel()} className="absolute inset-0 cursor-default bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 text-rose-600"><AlertTriangle size={18} /></span>
          <div className="min-w-0">
            <h3 id="delete-campaign-title" className="text-base font-bold text-slate-900 dark:text-slate-100">Supprimer cette campagne ?</h3>
            <p id="delete-campaign-desc" className="mt-1 break-words text-sm text-slate-600 dark:text-slate-400">« {campaign.name} » sera supprimée définitivement. Cette action est irréversible.</p>
          </div>
        </div>

        <ul className="mt-4 space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
          <li>• {campaign.recipientCount} destinataire{campaign.recipientCount > 1 ? 's' : ''} et {events} événement{events > 1 ? 's' : ''} de suivi (envois, ouvertures, clics, signalements…) supprimés.</li>
          <li>• Les résultats, le rapport et les parcours d’apprentissage liés disparaissent ; exportez le rapport avant si vous en avez besoin.</li>
          <li>• Les liens déjà envoyés dans les e-mails ne fonctionneront plus.</li>
          <li>• Les scores de risque humain seront recalculés sans cette campagne.</li>
        </ul>

        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">Annuler</button>
          <button type="button" onClick={onConfirm} disabled={pending} className="min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white outline-offset-2 hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50">{pending ? 'Suppression…' : 'Supprimer définitivement'}</button>
        </div>
      </div>
    </div>
  );
}
