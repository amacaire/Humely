"use client";

import { AlertTriangle, Send } from 'lucide-react';
import { useEffect, useRef } from 'react';

type Props = {
  title: string;
  description: string;
  details?: string[];
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Small confirmation for consequential actions (launch sends real e-mails; cancel stops a run). Safe default focus on "Retour", Escape closes. */
export function ConfirmActionDialog({ title, description, details, confirmLabel, tone = 'primary', pending, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !pending && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);
  const danger = tone === 'danger';
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
      <button type="button" tabIndex={-1} aria-label="Fermer" onClick={() => !pending && onCancel()} className="absolute inset-0 cursor-default bg-slate-950/40 backdrop-blur-[1px]" />
      <div className="relative w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span aria-hidden className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-rose-50 text-rose-600' : 'bg-violet-50 text-violet-600'}`}>{danger ? <AlertTriangle size={18} /> : <Send size={18} />}</span>
          <div className="min-w-0">
            <h3 id="confirm-title" className="text-base font-bold text-slate-900 dark:text-slate-100">{title}</h3>
            <p id="confirm-desc" className="mt-1 break-words text-sm text-slate-600 dark:text-slate-400">{description}</p>
          </div>
        </div>
        {details && details.length > 0 && <ul className="mt-4 space-y-1.5 rounded-xl bg-slate-50 dark:bg-slate-800 p-4 text-xs leading-5 text-slate-700 dark:text-slate-300">{details.map((d) => <li key={d}>• {d}</li>)}</ul>}
        <div className="mt-6 flex justify-end gap-2">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="min-h-10 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-offset-2 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50">Retour</button>
          <button type="button" onClick={onConfirm} disabled={pending} className={`min-h-10 rounded-xl px-4 text-sm font-semibold text-white outline-offset-2 focus-visible:outline-2 disabled:opacity-50 ${danger ? 'bg-rose-600 hover:bg-rose-700 focus-visible:outline-rose-500' : 'bg-slate-950 hover:bg-slate-800 focus-visible:outline-violet-500'}`}>{pending ? 'Un instant…' : confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}
