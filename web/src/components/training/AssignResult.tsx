"use client";

import { Check, CheckCircle2, Copy, Download, Loader2, MailX, TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { inviteTally, linksCsv, longDate } from '../../lib/assign';
import type { AssignResult as AssignResultData } from '../../lib/course-learning';
import { InviteBadge } from './InviteBadge';

type Status = 'PENDING' | 'SENT' | 'FAILED' | 'NOT_SENT';

const fullLink = (path: string) => `${window.location.origin}${path}`;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const button = 'inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none transition-colors hover:border-violet-400 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:border-slate-600 dark:text-slate-200 dark:hover:text-violet-300';

/**
 * What the assignment did, in the order a person wants to know it: how many people have the course now (and until when), where their e-mails stand — followed live while they
 * go out —, what did not go through, and then the personal links themselves, to copy one by one, all at once, or as a CSV. The links are shown only here: once the dialog is
 * closed they cannot be read again (a new one is generated from the course's page).
 */
export function AssignResult({ result, sendEmail, dueDate, partial, statusOf, errorOf, onCopyError }: {
  result: AssignResultData;
  sendEmail: boolean;
  dueDate: string;
  /** People left out because a later batch was refused (the earlier ones ARE assigned). */
  partial: { count: number; message: string } | null;
  /** The live status of each e-mail, falling back to what the server said at assignment time. */
  statusOf: (assignmentId: string, fallback: 'PENDING' | 'NOT_SENT') => Status;
  errorOf: (assignmentId: string) => string | null | undefined;
  onCopyError: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1500); } catch { onCopyError(); }
  };
  const downloadCsv = () => {
    const url = URL.createObjectURL(new Blob([linksCsv(result.created.map((c) => ({ name: c.name, email: c.email, url: fullLink(c.path) })))], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'liens-formation.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const tally = inviteTally(result.created.map((c) => statusOf(c.assignmentId, c.invite)));
  const any = result.created.length > 0;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3.5">
        <span aria-hidden className="flex size-10 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCircle2 size={22} /></span>
        <div className="min-w-0">
          <p className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-50">{any ? plural(result.created.length, 'personne assignée', 'personnes assignées') : 'Personne de nouveau à assigner'}</p>
          <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">
            {dueDate ? <>À terminer avant le {longDate(dueDate)}.</> : 'Sans date limite.'}
            {result.alreadyAssigned > 0 && <> {plural(result.alreadyAssigned, 'personne l’avait déjà', 'personnes l’avaient déjà')} : ignorée{result.alreadyAssigned > 1 ? 's' : ''}.</>}
          </p>
        </div>
      </div>

      {any && (
        <div role="status" aria-live="polite" className="rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/60">
          {sendEmail ? (
            <>
              <p className="font-semibold text-slate-950 dark:text-slate-50">{tally.pending > 0 ? 'Envoi des e-mails en cours…' : tally.failed === 0 ? `Chaque personne a reçu son lien par e-mail (${tally.sent}).` : 'Envoi des e-mails terminé'}</p>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-slate-700 dark:text-slate-300">
                <span className="inline-flex items-center gap-1.5"><Check size={14} className="text-emerald-700 dark:text-emerald-400" aria-hidden /><strong className="font-semibold tabular-nums">{tally.sent}</strong> envoyé{tally.sent > 1 ? 's' : ''}</span>
                {tally.pending > 0 && <span className="inline-flex items-center gap-1.5"><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden /><strong className="font-semibold tabular-nums">{tally.pending}</strong> en cours</span>}
                {tally.failed > 0 && <span className="inline-flex items-center gap-1.5 text-rose-800 dark:text-rose-300"><MailX size={14} aria-hidden /><strong className="font-semibold tabular-nums">{tally.failed}</strong> échec{tally.failed > 1 ? 's' : ''}</span>}
              </p>
            </>
          ) : (
            <p className="text-slate-700 dark:text-slate-300"><strong className="font-semibold text-slate-950 dark:text-slate-50">Aucun e-mail n’a été envoyé.</strong> Chaque personne a son lien personnel : transmettez-le-lui avec les boutons ci-dessous.</p>
          )}
        </div>
      )}

      {partial && (
        <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-amber-50 px-4 py-3 text-[13px] leading-5 text-amber-950 dark:bg-amber-500/10 dark:text-amber-100">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span><strong className="font-semibold">{plural(partial.count, 'personne n’a pas été assignée', 'personnes n’ont pas été assignées')}</strong> : {partial.message} Rouvrez l’assignation pour réessayer : celles qui l’ont déjà sont ignorées.</span>
        </p>
      )}
      {tally.failed > 0 && tally.pending === 0 && (
        <p role="alert" className="flex items-start gap-2.5 rounded-xl bg-rose-50 px-4 py-3 text-[13px] leading-5 text-rose-950 dark:bg-rose-500/10 dark:text-rose-100">
          <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
          <span>{tally.failed > 1 ? `${tally.failed} e-mails n’ont pas pu être envoyés` : 'Un e-mail n’a pas pu être envoyé'} (la raison est indiquée sur chaque ligne). Copiez leur lien ci-dessous, ou renvoyez l’e-mail depuis la fiche du cours.</span>
        </p>
      )}

      {any && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h4 className="text-sm font-semibold text-slate-950 dark:text-slate-50">Liens personnels</h4>
              <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Visibles seulement ici : après la fermeture, un nouveau lien se génère depuis la fiche du cours.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => void copy('all', result.created.map((c) => `${c.name} <${c.email}> : ${fullLink(c.path)}`).join('\n'))} className={button}>{copied === 'all' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === 'all' ? 'Copié' : 'Tout copier'}</button>
              <button type="button" onClick={downloadCsv} className={button}><Download size={15} aria-hidden />CSV</button>
            </div>
          </div>
          <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {result.created.map((c) => (
              <li key={c.assignmentId} className="flex items-center justify-between gap-3 px-4 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-950 dark:text-slate-50">{c.name}</p>
                  <p className="truncate text-xs text-slate-600 dark:text-slate-400">{c.email}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {sendEmail && <InviteBadge status={statusOf(c.assignmentId, c.invite)} error={errorOf(c.assignmentId)} />}
                  <button type="button" onClick={() => void copy(c.assignmentId, fullLink(c.path))} aria-label={`Copier le lien de ${c.name}`} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-violet-800 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10">{copied === c.assignmentId ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}{copied === c.assignmentId ? 'Copié' : 'Copier'}</button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
