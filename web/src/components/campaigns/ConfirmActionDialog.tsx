"use client";

import { AlertTriangle, Check, Loader2, Send } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useT } from '../../lib/i18n';
import { useSingleFire } from '../../lib/use-single-fire';

type Props = {
  title: string;
  description: string;
  /** The thing the action is about (e.g. the campaign's name), set apart from the sentence so it is read first. */
  subject?: string;
  /** Key figures shown as tiles — what the action will reach, at a glance. */
  stats?: { label: string; value: string }[];
  /** Supporting facts, one line each. */
  details?: string[];
  /** The one warning that matters (e.g. "cannot be undone"), given its own callout instead of a line among others. */
  notice?: string;
  confirmLabel: string;
  tone?: 'danger' | 'primary';
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
};

/** Confirmation for consequential actions (launch sends real e-mails; cancel stops a run). Safe default focus on "Retour", Escape closes. */
export function ConfirmActionDialog({ title, description, subject, stats, details, notice, confirmLabel, tone = 'primary', pending, onCancel, onConfirm }: Props) {
  const t = useT();
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !pending && onCancel();
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onCancel, pending]);
  const danger = tone === 'danger';
  const confirm = useSingleFire(onConfirm, pending);
  // The second click of a double click on the button that opened this dialog lands on the backdrop: not a request to close it.
  const openedAt = useRef(Number.POSITIVE_INFINITY);
  useEffect(() => { openedAt.current = performance.now(); }, []);
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-desc">
      <button type="button" tabIndex={-1} aria-label={t('Fermer')} onClick={() => !pending && performance.now() - openedAt.current > 400 && onCancel()} className="absolute inset-0 cursor-default bg-slate-950/50 backdrop-blur-sm" />
      <div className="relative flex max-h-[calc(100vh-2rem)] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-white shadow-2xl shadow-slate-900/25 dark:bg-slate-900 dark:shadow-black/50">
        {/* The header carries the tone: a soft wash and one icon tile, so the kind of action is read before a word is. */}
        <div className={`relative shrink-0 px-6 pb-5 pt-6 ${danger ? 'bg-gradient-to-b from-rose-50 to-white dark:from-rose-500/10 dark:to-slate-900' : 'bg-gradient-to-b from-violet-50 to-white dark:from-violet-500/10 dark:to-slate-900'}`}>
          <span aria-hidden className={`flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-lg ${danger ? 'bg-rose-600 shadow-rose-600/30' : 'bg-violet-600 shadow-violet-600/30'}`}>{danger ? <AlertTriangle size={22} /> : <Send size={22} />}</span>
          <h3 id="confirm-title" className="mt-4 text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h3>
          <p id="confirm-desc" className="mt-1.5 break-words text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>
        </div>

        {(subject || (stats && stats.length > 0) || (details && details.length > 0) || notice) && (
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-6 pb-2">
            {subject && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{t('Campagne')}</p>
                <p className="mt-0.5 break-words text-sm font-semibold text-slate-950 dark:text-slate-100">{subject}</p>
              </div>
            )}
            {stats && stats.length > 0 && (
              <dl className="grid grid-cols-2 gap-3">
                {stats.map((s) => (
                  <div key={s.label} className="rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-800">
                    <dt className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">{s.label}</dt>
                    <dd className="mt-0.5 truncate text-lg font-bold tabular-nums text-slate-950 dark:text-slate-100">{s.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {details && details.length > 0 && (
              <ul className="space-y-2">
                {details.map((d) => (
                  <li key={d} className="flex items-start gap-2.5 text-[13px] leading-5 text-slate-700 dark:text-slate-300">
                    <span aria-hidden className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full ${danger ? 'bg-rose-100 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300' : 'bg-violet-100 text-violet-600 dark:bg-violet-500/20 dark:text-violet-300'}`}><Check size={10} strokeWidth={3} /></span>
                    <span className="min-w-0 break-words">{d}</span>
                  </li>
                ))}
              </ul>
            )}
            {notice && (
              <p role="note" className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs font-medium leading-5 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200">
                <AlertTriangle size={14} aria-hidden className="mt-0.5 shrink-0" />{notice}
              </p>
            )}
          </div>
        )}

        <div className="mt-4 flex shrink-0 flex-col-reverse gap-2 border-t border-slate-100 bg-slate-50/70 px-6 py-4 sm:flex-row sm:justify-end dark:border-slate-800 dark:bg-slate-800/40">
          <button ref={cancelRef} type="button" onClick={onCancel} disabled={pending} className="inline-flex min-h-11 items-center justify-center rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 outline-offset-2 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-violet-500 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800">{t('Retour')}</button>
          <button type="button" onClick={confirm} disabled={pending} className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-sm outline-offset-2 focus-visible:outline-2 disabled:opacity-60 ${danger ? 'bg-rose-600 shadow-rose-600/20 hover:bg-rose-700 focus-visible:outline-rose-500' : 'bg-violet-600 shadow-violet-600/20 hover:bg-violet-500 focus-visible:outline-violet-500'}`}>
            {pending ? <><Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" />{t('Un instant…')}</> : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
