"use client";

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Mail, TriangleAlert } from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { tr, useT } from '../../lib/i18n';
import { mergeRemindResults, REMIND_REASONS, skippedByReason, type RemindResult } from '../../lib/employee-learning';
import { Modal } from '../ui/Modal';

const CHUNK = 500; // the API takes at most 500 people per request

async function remind(ids: string[], dryRun: boolean): Promise<{ result: RemindResult; failedAfter?: { done: number; message: string } }> {
  let merged: RemindResult | null = null;
  for (let i = 0; i < ids.length; i += CHUNK) {
    try {
      const part = await apiFetch<RemindResult>('/training-assignments/remind', { method: 'POST', body: JSON.stringify({ employeeIds: ids.slice(i, i + CHUNK), dryRun }) });
      merged = merged ? mergeRemindResults(merged, part) : part;
    } catch (cause) {
      if (!merged) throw cause;
      return { result: merged, failedAfter: { done: i, message: cause instanceof Error ? cause.message : tr('Erreur inconnue') } };
    }
  }
  return { result: merged! };
}

/**
 * "Relancer": first says exactly what would happen (a dry run on the server — who is reminded, who is left out and why), and only then sends.
 * Nothing is announced as sent before the server says so, and a partial failure says how many people were reached.
 */
export function BulkRemindDialog({ onClose, resolveIds, selectionLabel }: { onClose: () => void; resolveIds: () => Promise<string[]>; selectionLabel: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [phase, setPhase] = useState<'loading' | 'preview' | 'sending' | 'done' | 'error'>('loading');
  const [ids, setIds] = useState<string[]>([]);
  const [result, setResult] = useState<RemindResult | null>(null);
  const [error, setError] = useState('');
  const [partial, setPartial] = useState<{ done: number; message: string } | null>(null);
  const run = useRef(0);

  // The dialog is mounted only while open (see the page), so the preview starts on mount; every state change below happens in a promise callback or an event handler.
  const preview = () => {
    const token = ++run.current;
    resolveIds()
      .then(async (resolved) => { setIds(resolved); return remind(resolved, true); })
      .then(({ result: r }) => { if (token === run.current) { setResult(r); setPhase('preview'); } })
      .catch((cause) => { if (token === run.current) { setError(cause instanceof Error ? cause.message : t('Impossible de préparer la relance.')); setPhase('error'); } });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { preview(); return () => { run.current += 1; }; }, []);
  const retry = () => { setPhase('loading'); setError(''); setPartial(null); setResult(null); preview(); };

  async function send() {
    setPhase('sending');
    try {
      const { result: r, failedAfter } = await remind(ids, false);
      setResult(r); setPartial(failedAfter ? { done: failedAfter.done, message: failedAfter.message } : null); setPhase('done');
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
      void queryClient.invalidateQueries({ queryKey: ['training-reports'] });
    } catch (cause) {
      setError(cause instanceof HttpError || cause instanceof Error ? cause.message : t('L’envoi a échoué.')); setPhase('error');
    }
  }

  const groups = result ? skippedByReason(result) : [];
  const sendable = result !== null && result.people > 0 && result.canSend;
  const footer = phase === 'done'
    ? <button type="button" onClick={onClose} className="inline-flex min-h-10 items-center rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500">{t('Terminé')}</button>
    : (
      <>
        <button type="button" onClick={onClose} className="min-h-10 rounded-lg px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800">{t('Annuler')}</button>
        {phase === 'error'
          ? <button type="button" onClick={retry} className="min-h-10 rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800 dark:bg-violet-600">{t('Réessayer')}</button>
          : <button type="button" onClick={() => void send()} disabled={!sendable || phase !== 'preview'} className="min-h-10 rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-40">{phase === 'sending' ? t('Envoi…') : sendable ? t('{count, plural, one {Envoyer # rappel} other {Envoyer # rappels}}', { count: result!.assignments }) : t('Envoyer')}</button>}
      </>
    );

  return (
    <Modal open onClose={onClose} title={t('Relancer')} description={t('{selection} — chaque formation non terminée reçoit un rappel par e-mail, avec un nouveau lien.', { selection: selectionLabel })} footer={footer}>
      {phase === 'loading' && <div role="status" aria-label={t('Préparation de la relance')} className="h-24 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" />}
      {phase === 'error' && <p role="alert" className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-sm text-rose-800 dark:bg-rose-500/10 dark:text-rose-200"><TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden />{error}</p>}
      {result && (phase === 'preview' || phase === 'sending' || phase === 'done') && (
        <div className="space-y-4">
          {phase === 'done' ? (
            <p role="status" className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-100"><CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden /><span><strong className="font-semibold">{t('{count, plural, one {# rappel remis} other {# rappels remis}}', { count: result.assignments })}</strong> {t('au serveur d’envoi, pour {people}. Aucune autre personne n’a été contactée.', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: result.people }) })}</span></p>
          ) : result.people > 0 ? (
            <p className="flex items-start gap-2.5 text-sm text-slate-800 dark:text-slate-100"><Mail size={18} className="mt-0.5 shrink-0 text-violet-600" aria-hidden /><span><strong className="font-semibold">{t('{count, plural, one {# personne recevra} other {# personnes recevront}}', { count: result.people })}</strong> {t('{count, plural, one {# rappel} other {# rappels}} (un par formation non terminée).', { count: result.assignments })}</span></p>
          ) : (
            <p className="text-sm text-slate-700 dark:text-slate-200"><strong className="font-semibold">{t('Personne à relancer')}</strong> {t('dans cette sélection : voyez pourquoi ci-dessous.')}</p>
          )}
          {partial && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /><span>{t('L’envoi s’est arrêté après {people} de la sélection : {message}. Les rappels déjà envoyés ne sont pas renvoyés si vous recommencez.', { people: t('{count, plural, one {# personne} other {# personnes}}', { count: partial.done }), message: partial.message })}</span></p>}
          {!result.canSend && phase !== 'done' && <p className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /><span><strong className="font-semibold">{t('Aucun e-mail ne peut partir')}</strong>{t(' : votre organisation n’a pas de serveur d’envoi configuré.')} <Link href="/settings/smtp" className="font-semibold underline">{t('Configurer l’envoi d’e-mails')}</Link></span></p>}
          {groups.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">{t('{count, plural, one {# personne ignorée} other {# personnes ignorées}}', { count: result.skippedCount })}</p>
              <ul className="mt-1.5 space-y-1.5">
                {groups.map((g) => (
                  <li key={g.reason} className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <span className="font-semibold text-slate-800 dark:text-slate-100">{g.count > 1 || result.skippedCount > result.skipped.length ? `${g.count} · ` : ''}{t(REMIND_REASONS[g.reason])}</span>
                    <span className="mt-0.5 block truncate text-slate-500 dark:text-slate-400">{g.names.slice(0, 6).join(', ')}{g.names.length > 6 ? ` ${t('et {count, plural, one {# autre} other {# autres}}', { count: g.names.length - 6 })}` : ''}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}
