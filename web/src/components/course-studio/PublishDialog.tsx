"use client";

import { AlertTriangle, CheckCircle2, XCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import type { PublishValidation } from '../../lib/course-content';

/** A checklist, never an arbitrary score (§46) — blocking items in red genuinely prevent publishing; warnings in amber are
 * recommendations the author can choose to ignore. */
export function PublishDialog({ open, onClose, onConfirm, validation, publishing, description }: { description: string; open: boolean; onClose: () => void; onConfirm: () => void; validation: PublishValidation; publishing: boolean }) {
  const canPublish = validation.blocking.length === 0;
  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Publier la formation ?"
      description={description}
      width="md"
      footer={
        <>
          <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button>
          <button type="button" onClick={onConfirm} disabled={!canPublish || publishing} className="inline-flex min-h-10 items-center rounded-xl bg-slate-950 dark:bg-violet-600 px-5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 dark:hover:bg-violet-500 disabled:opacity-40">{publishing ? 'Publication…' : 'Publier'}</button>
        </>
      }
    >
      <div className="space-y-3">
        {validation.blocking.length === 0 && validation.warnings.length === 0 && (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-500/15 px-3.5 py-2.5 text-sm font-medium text-emerald-800 dark:text-emerald-300"><CheckCircle2 size={16} aria-hidden />Cette formation est prête à publier.</p>
        )}
        {validation.blocking.map((message) => (
          <p key={message} className="flex items-start gap-2.5 rounded-xl bg-rose-50 dark:bg-rose-500/15 px-3.5 py-2.5 text-sm text-rose-800 dark:text-rose-300"><XCircle size={16} className="mt-0.5 shrink-0" aria-hidden />{message}</p>
        ))}
        {validation.warnings.map((message) => (
          <p key={message} className="flex items-start gap-2.5 rounded-xl bg-amber-50 dark:bg-amber-500/15 px-3.5 py-2.5 text-sm text-amber-800 dark:text-amber-300"><AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden />{message}</p>
        ))}
      </div>
    </Modal>
  );
}
