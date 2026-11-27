"use client";

import Link from 'next/link';
import { ChevronDown } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { ASSIGNMENT_STATUS_LABEL } from '../../lib/course-learning';
import { dateParts } from '../automation-detail/automation-detail-model';
import { Section, secondaryButton } from '../automation-detail/parts';
import { assignmentReasonsOf, inviteSentence, plural, runView, type RunLike, type RunState } from './training-detail-model';

export type HistoryRun = RunLike & { completedAt?: string | null };

type Recipient = {
  employeeId: string; employeeName: string; email: string; trainingId: string; trainingTitle: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED'; score: number | null;
  inviteStatus: 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED'; inviteError: string | null; completedAt: string | null; dueAt: string | null;
};

const INVITE_LABEL: Record<Recipient['inviteStatus'], string> = { SENT: 'E-mail envoyé', FAILED: 'Échec d’envoi', PENDING: 'Envoi en cours', NOT_SENT: 'Pas encore envoyé' };
const INVITE_CLASS: Record<Recipient['inviteStatus'], string> = { SENT: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', FAILED: 'bg-rose-50 text-rose-800 dark:bg-rose-500/15 dark:text-rose-300', PENDING: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300', NOT_SENT: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
const PROGRESS_CLASS: Record<Recipient['status'], string> = { COMPLETED: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300', IN_PROGRESS: 'bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300', RETAKE_REQUIRED: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300', ASSIGNED: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300' };
const chip = 'inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold';

// A state is a word and a dot — never the colour alone. "Nothing to assign" is neutral: it is the rules at work, not a problem.
const DOT: Record<RunState, string> = { assigned: 'bg-emerald-500', nothing: 'bg-slate-400', proposal: 'bg-violet-500', failed: 'bg-rose-500', skipped: 'bg-slate-300', cancelled: 'bg-slate-300', running: 'bg-sky-500' };
const LABEL_TEXT: Record<RunState, string> = { assigned: 'text-emerald-700 dark:text-emerald-300', nothing: 'text-slate-600 dark:text-slate-300', proposal: 'text-violet-700 dark:text-violet-300', failed: 'text-rose-700 dark:text-rose-300', skipped: 'text-slate-500 dark:text-slate-400', cancelled: 'text-slate-500 dark:text-slate-400', running: 'text-sky-700 dark:text-sky-300' };

/** The people of one cycle, fetched only once it is opened: who got which course, did the e-mail leave, where they stand. Stacked on a phone, a grid from `sm`. */
function Recipients({ programId, runId }: { programId: string; runId: string }) {
  const { data, isLoading, isError, refetch } = useQuery<{ items: Recipient[] }>({ queryKey: ['awareness-program-run-recipients', programId, runId], queryFn: () => apiFetch(`/awareness-programs/${programId}/runs/${runId}/recipients`) });
  const items = data?.items ?? [];
  if (isLoading) return <div role="status" className="h-20 animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800"><span className="sr-only">Chargement des destinataires…</span></div>;
  if (isError) return <p role="alert" className="text-sm text-slate-600 dark:text-slate-300">Les destinataires n’ont pas pu être chargés. <button type="button" onClick={() => refetch()} className="font-semibold text-violet-700 underline underline-offset-2 dark:text-violet-300">Réessayer</button></p>;
  if (items.length === 0) return <p className="text-sm text-slate-500 dark:text-slate-400">Aucun destinataire enregistré pour ce cycle.</p>;
  return (
    <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 dark:divide-slate-800 dark:border-slate-800">
      {items.map((r) => (
        <li key={`${r.employeeId}-${r.trainingId}`} className="grid gap-x-4 gap-y-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_auto] sm:items-center">
          <div className="min-w-0"><Link href={`/formations/reports/users/${r.employeeId}`} className="block truncate font-medium text-slate-900 hover:text-violet-700 hover:underline dark:text-slate-100">{r.employeeName}</Link><p className="truncate text-xs text-slate-500 dark:text-slate-400">{r.email}</p></div>
          <Link href={`/formations/reports/courses/${r.trainingId}`} className="min-w-0 truncate text-slate-700 hover:text-violet-700 hover:underline dark:text-slate-300">{r.trainingTitle}</Link>
          <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
            <span className={`${chip} ${INVITE_CLASS[r.inviteStatus]}`}>{INVITE_LABEL[r.inviteStatus]}</span>
            <span className={`${chip} ${PROGRESS_CLASS[r.status]}`}>{ASSIGNMENT_STATUS_LABEL[r.status]}</span>
            {r.score !== null && <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-300">{r.score}&nbsp;%</span>}
          </div>
          {r.inviteStatus === 'FAILED' && r.inviteError && <p className="text-xs text-rose-700 sm:col-span-3 dark:text-rose-300">{r.inviteError}</p>}
        </li>
      ))}
    </ul>
  );
}

function RunDetail({ run, programId }: { run: HistoryRun; programId: string }) {
  const v = runView(run);
  const invites = inviteSentence(run.inviteSummary);
  const why = assignmentReasonsOf(run.decisionContext.reasonCounts);
  return (
    <div className="lx-rise space-y-5 border-t border-slate-100 px-4 py-4 sm:px-5 dark:border-slate-800">
      {v.state === 'nothing' && v.note && <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">{v.note}</p>}
      {v.targeted !== null && (
        <dl className="grid grid-cols-3 gap-4 text-sm">
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">Personnes ciblées</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950 dark:text-slate-50">{v.targeted}</dd></div>
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">Formations assignées</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950 dark:text-slate-50">{v.assigned}</dd></div>
          <div><dt className="text-xs text-slate-500 dark:text-slate-400">Sans formation</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums text-slate-950 dark:text-slate-50">{v.withoutTraining ?? 0}</dd></div>
        </dl>
      )}
      {v.exclusions.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pourquoi {plural(v.withoutTraining ?? v.exclusions.reduce((n, e) => n + e.people, 0), 'personne n’a rien reçu', 'personnes n’ont rien reçu')}</h4>
          <ul className="mt-2 space-y-2">{v.exclusions.map((e) => <li key={e.code} className="text-sm leading-5 text-slate-600 dark:text-slate-300"><span className="font-semibold tabular-nums text-slate-950 dark:text-slate-50">{e.people}</span> · {e.title}<span className="block text-slate-500 dark:text-slate-400">{e.detail}</span></li>)}</ul>
        </div>
      )}
      {why.length > 0 && (
        <div>
          <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Pourquoi ces formations</h4>
          <ul className="mt-2 space-y-1">{why.map((w) => <li key={w.code} className="text-sm text-slate-600 dark:text-slate-300"><span className="font-semibold tabular-nums text-slate-950 dark:text-slate-50">{w.people}</span> · {w.label}</li>)}</ul>
        </div>
      )}
      {invites && <p className={`text-sm ${run.inviteSummary && run.inviteSummary.failed > 0 ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-600 dark:text-slate-300'}`}>{invites}</p>}
      {v.hasRecipients && <div><h4 className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">Qui a reçu quoi</h4><Recipients programId={programId} runId={run.id} /></div>}
    </div>
  );
}

/**
 * Every cycle the programme has had, newest first: when, what it did in one sentence (the record's own words — a cycle that assigned nothing says why, calmly), and a detail that opens in place
 * with the numbers, the reasons and the people. The number of cycles is the true total (not only the page loaded), and older cycles load on request.
 */
export function TrainingRunHistory({ runs, total, tz, programId, expanded, flashId, onToggle, canLoadMore, loadingMore, onLoadMore }: {
  runs: HistoryRun[]; total: number; tz: string; programId: string; expanded: Set<string>; flashId: string | null;
  onToggle: (id: string) => void; canLoadMore: boolean; loadingMore: boolean; onLoadMore: () => void;
}) {
  return (
    <Section id="history" title="Historique" lead={total > 0 ? `${plural(total, 'cycle', 'cycles')} depuis la création · heures en ${tz.split('/').pop()?.replace(/_/g, ' ')}` : undefined}>
      {runs.length === 0 ? (
        <p className="text-sm leading-5 text-slate-600 dark:text-slate-300">Aucun cycle pour le moment. Chaque exécution du programme apparaîtra ici, avec ce qu’elle a fait et pourquoi.</p>
      ) : (
        <ol className="-mt-2 divide-y divide-slate-100 dark:divide-slate-800">
          {runs.map((run) => {
            const v = runView(run);
            const d = dateParts(run.scheduledAt, tz);
            const open = expanded.has(run.id);
            const invites = inviteSentence(run.inviteSummary);
            return (
              <li key={run.id} className={`py-4 ${flashId === run.id ? 'lx-halo rounded-xl' : ''}`}>
                <div className="flex flex-col gap-x-6 gap-y-2 sm:flex-row sm:items-start">
                  <div className="shrink-0 sm:w-32">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{d.short}</p>
                    <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400">{d.time}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className={`inline-flex items-center gap-2 text-sm font-semibold ${LABEL_TEXT[v.state]}`}><span aria-hidden className={`size-2 rounded-full ${DOT[v.state]}`} />{v.label}</p>
                    <p className="mt-1 text-sm leading-5 text-slate-800 dark:text-slate-200">{v.summary}</p>
                    {/* The rules-at-work explanation of a cycle that assigned nothing lives in its detail; the line only says why, once. */}
                    {v.note && v.state !== 'nothing' && <p className={`mt-1 text-sm leading-5 ${v.state === 'failed' ? 'font-medium text-rose-700 dark:text-rose-300' : 'text-slate-500 dark:text-slate-400'}`}>{v.note}</p>}
                    {v.state === 'nothing' && v.exclusions.length > 0 && <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{v.exclusions.map((e) => `${e.title}${v.exclusions.length > 1 || e.people > 1 ? ` (${e.people})` : ''}`).join(' · ')}</p>}
                    {!open && invites && <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{invites}</p>}
                  </div>
                  {v.expandable && (
                    <button type="button" onClick={() => onToggle(run.id)} aria-expanded={open} aria-controls={`run-${run.id}`} className={`${secondaryButton} min-h-9 shrink-0 self-start px-3 text-xs`}>
                      {open ? 'Masquer le détail' : 'Voir le détail'}<ChevronDown size={14} aria-hidden className={`transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
                    </button>
                  )}
                </div>
                {open && <div id={`run-${run.id}`} className="mt-3 rounded-xl border border-slate-100 dark:border-slate-800"><RunDetail run={run} programId={programId} /></div>}
              </li>
            );
          })}
        </ol>
      )}
      {runs.length > 0 && canLoadMore && (
        <div className="mt-4 flex flex-col items-center gap-1 border-t border-slate-100 pt-4 dark:border-slate-800">
          <button type="button" onClick={onLoadMore} disabled={loadingMore} className={`${secondaryButton} min-h-10`}>{loadingMore ? 'Chargement…' : 'Afficher les cycles précédents'}</button>
          <p className="text-xs text-slate-500 dark:text-slate-400">{runs.length} sur {total} affichés</p>
        </div>
      )}
    </Section>
  );
}
