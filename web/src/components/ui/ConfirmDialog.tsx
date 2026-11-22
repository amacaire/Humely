"use client";

import { useId, useState } from 'react';
import { Modal } from './Modal';
import { useT } from '../../lib/i18n';

const normalise = (v: string) => v.replace(/\s+/g, ' ').trim().toLocaleLowerCase('fr');

/**
 * Confirmation of a destructive action — replaces the browser's native `confirm()` (unstyled, no explanation of the
 * consequences, a reflex click is enough). `consequences` lists what will happen; `requireText`, for irreversible actions,
 * asks the person to type a word or a name before the button unlocks (case and extra spaces ignored).
 */
export function ConfirmDialog({ open, onClose, onConfirm, title, description, consequences, confirmLabel, pending = false, requireText, tone = 'danger', layer }: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  consequences?: string[];
  confirmLabel: string;
  pending?: boolean;
  /** For irreversible actions: the exact text to type (e.g. the organisation's name). */
  requireText?: string;
  tone?: 'danger' | 'warning';
  /** Passed to Modal: 'top' above a full-screen dialog. */
  layer?: 'base' | 'top';
}) {
  const t = useT();
  const id = useId();
  const [typed, setTyped] = useState('');
  const unlocked = !requireText || normalise(typed) === normalise(requireText);
  const close = () => { setTyped(''); onClose(); };
  const button = tone === 'danger' ? 'bg-rose-600 hover:bg-rose-700' : 'bg-amber-600 hover:bg-amber-500';
  return (
    <Modal open={open} onClose={close} title={title} description={description} layer={layer}
      footer={<>
        <button type="button" onClick={close} className="min-h-10 rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">{t('Annuler')}</button>
        <button type="button" onClick={() => { if (unlocked) { onConfirm(); setTyped(''); } }} disabled={!unlocked || pending} className={`min-h-10 rounded-lg px-3.5 text-xs font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40 ${button}`}>{pending ? t('En cours…') : confirmLabel}</button>
      </>}>
      {consequences && consequences.length > 0 && (
        <ul className="list-disc space-y-1 pl-5 text-xs leading-5 text-slate-600 dark:text-slate-400">{consequences.map((c) => <li key={c}>{c}</li>)}</ul>
      )}
      {requireText && (
        <div className="mt-4">
          <label htmlFor={`${id}-typed`} className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-400">{t('Pour confirmer, saisissez')} <strong className="select-all text-slate-900 dark:text-slate-100">{requireText}</strong></label>
          <input id={`${id}-typed`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" className="h-10 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm outline-none focus:border-rose-400 focus:ring-2 focus:ring-rose-400/20" />
        </div>
      )}
    </Modal>
  );
}
