"use client";

import { AlertTriangle } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useT } from '../../lib/i18n';

type Props = {
  title: string;
  description: string;
  /** Short, concrete bullet points — what's actually lost, not a generic warning. Omit when there's nothing specific to say. */
  consequences?: string[];
  confirmLabel?: string;
  pending?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/**
 * Replaces the browser's native confirm() for destructive actions across the app — same visual
 * language as DeleteCampaignDialog/ConfirmActionDialog (icon, consequences list, safe default
 * focus on Annuler, Escape to back out), generalized so any page can use it instead of a bare
 * confirm() that looks like it belongs to a different product.
 */
export function ConfirmDeleteDialog({ title, description, consequences, confirmLabel, pending = false, onCancel, onConfirm }: Props) {
  const t = useT();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && !pending && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);

  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-delete-title" aria-describedby="confirm-delete-desc">
      <button type="button" tabIndex={-1} aria-label={t('Fermer')} onClick={() => !pending && onCancel()} className="absolute inset-0 cursor-default bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-rose-50 dark:bg-rose-500/15 text-rose-600 dark:text-rose-400"><AlertTriangle size={18} /></span>
          <div className="min-w-0">
            <h3 id="confirm-delete-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
            <p id="confirm-delete-desc" className="mt-1 break-words text-sm text-slate-600 dark:text-slate-400">{description}</p>
          </div>
        </div>

        {consequences && consequences.length > 0 && (
          <ul className="mt-4 space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-700 dark:text-slate-300">
            {consequences.map((c) => <li key={c}>• {c}</li>)}
          </ul>
        )}

        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">{t('Annuler')}</button>
          <button type="button" onClick={onConfirm} disabled={pending} className="min-h-10 rounded-xl bg-rose-600 px-4 text-sm font-semibold text-white outline-offset-2 hover:bg-rose-700 focus-visible:outline-2 focus-visible:outline-rose-500 disabled:opacity-50">{pending ? t('Suppression…') : confirmLabel ?? t('Supprimer définitivement')}</button>
        </div>
      </div>
    </div>
  );
}
