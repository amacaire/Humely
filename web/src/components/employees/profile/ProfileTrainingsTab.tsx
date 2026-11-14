"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, GraduationCap, Mail, RefreshCw } from 'lucide-react';
import { apiFetch, HttpError } from '../../../lib/api';
import { assignmentWords, dueWords, inviteWords, originWords, relativeDay, sortTrainings, type EmployeeTraining, type TrainingsResponse } from '../../../lib/employee-learning';
import { useToast } from '../../../lib/toast-context';
import { EmployeeProgressBlock } from '../../gamification/EmployeeProgressBlock';
import { ToneChip } from '../LearningCell';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/**
 * The centre of a person's training follow-up: every Studio course with its status, deadline, origin and invitation, sorted so that what needs
 * attention reads first. Each line only shows what the record holds — nothing is filled in for display.
 */
export function ProfileTrainingsTab({ employeeId, data, canAssign, active, showProgress, onAssign, onRemind }: { employeeId: string; data: TrainingsResponse; canAssign: boolean; active: boolean; showProgress: boolean; onAssign: () => void; onRemind: () => void }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [resending, setResending] = useState<string | null>(null);
  const items = sortTrainings(data.items);
  const open = items.filter((t) => t.status !== 'COMPLETED').length;

  const resend = useMutation({
    mutationFn: (assignmentId: string) => { setResending(assignmentId); return apiFetch(`/training-assignments/${assignmentId}/resend`, { method: 'POST' }); },
    onSuccess: () => { toast.success('E-mail renvoyé, avec un nouveau lien (l’ancien ne fonctionne plus).'); void queryClient.invalidateQueries({ queryKey: ['employee-trainings', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); },
    onError: (cause) => toast.error(cause instanceof HttpError ? cause.message : 'Envoi impossible'),
    onSettled: () => setResending(null),
  });

  return (
    <div className="space-y-5">
      {(canAssign || items.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600 dark:text-slate-300">{items.length === 0 ? 'Aucune formation assignée.' : `${items.length} formation${items.length > 1 ? 's' : ''} · ${open === 0 ? 'toutes terminées' : `${open} à terminer`}`}</p>
          {canAssign && (
            <div className="flex flex-wrap gap-2">
              {open > 0 && active && <button type="button" onClick={onRemind} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><Mail size={14} aria-hidden />Relancer</button>}
              {active && <button type="button" onClick={onAssign} className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-violet-600 px-3.5 text-sm font-semibold text-white hover:bg-violet-700"><GraduationCap size={14} aria-hidden />Assigner une formation</button>}
            </div>
          )}
        </div>
      )}
      {!active && items.length > 0 && <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">Cette personne est en pause : elle ne reçoit ni formation ni rappel tant qu’elle n’est pas réactivée.</p>}

      {items.length === 0 ? (
        <section className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-slate-900">
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">Aucune formation pour le moment</p>
          <p className="mx-auto mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">Assignez un cours à cette personne, ou laissez un programme le faire à votre place.</p>
        </section>
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900" aria-label="Formations de la personne">
          {items.map((t) => <TrainingLine key={t.assignmentId} t={t} canResend={canAssign && active && t.status !== 'COMPLETED'} resending={resending === t.assignmentId} onResend={() => resend.mutate(t.assignmentId)} />)}
        </ul>
      )}

      {data.legacy.length > 0 && (
        <details className="rounded-2xl border border-slate-200/80 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <summary className="cursor-pointer text-xs font-semibold text-slate-600 dark:text-slate-300">Formations plus anciennes ({data.legacy.length})</summary>
          <ul className="mt-3 divide-y divide-slate-100 dark:divide-slate-800">
            {data.legacy.map((l, i) => <li key={`${l.trainingId}-${i}`} className="flex items-center justify-between gap-3 py-2 text-xs"><span className="min-w-0 truncate text-slate-700 dark:text-slate-200">{l.title}</span><span className="shrink-0 text-slate-500 dark:text-slate-400">{l.score !== null ? `${l.score} % · ` : ''}{l.completedAt ? `terminée le ${day(l.completedAt)}` : `assignée le ${day(l.assignedAt)}`}</span></li>)}
          </ul>
        </details>
      )}

      {showProgress && <section className="max-w-xl rounded-2xl border border-slate-200/80 bg-white p-5 dark:border-slate-800 dark:bg-slate-900"><EmployeeProgressBlock employeeId={employeeId} /></section>}
    </div>
  );
}

function TrainingLine({ t, canResend, resending, onResend }: { t: EmployeeTraining; canResend: boolean; resending: boolean; onResend: () => void }) {
  const { label, tone } = assignmentWords(t);
  const invite = inviteWords(t.invite);
  return (
    <li className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 px-5 py-4">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/formations/${t.trainingId}`} className="inline-flex min-w-0 items-center gap-1.5 text-sm font-semibold text-slate-900 hover:text-violet-700 dark:text-slate-100 dark:hover:text-violet-300"><span className="truncate">{t.title}</span><ExternalLink size={12} aria-hidden className="shrink-0 text-slate-400" /></Link>
          <ToneChip tone={tone}>{label}</ToneChip>
        </div>
        <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{originWords(t.origin)} · assignée le {day(t.assignedAt)}</p>
        <dl className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600 dark:text-slate-300">
          {t.status !== 'COMPLETED' && <div className="flex gap-1.5"><dt className="text-slate-400 dark:text-slate-500">Échéance</dt><dd className={t.status === 'OVERDUE' ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}>{t.dueAt ? `${day(t.dueAt)} (${dueWords(t.dueAt)})` : 'aucune'}</dd></div>}
          {t.completedAt && <div className="flex gap-1.5"><dt className="text-slate-400 dark:text-slate-500">Terminée le</dt><dd>{day(t.completedAt)}</dd></div>}
          {t.lastActivityAt && t.status !== 'COMPLETED' && <div className="flex gap-1.5"><dt className="text-slate-400 dark:text-slate-500">Dernière activité</dt><dd>{relativeDay(t.lastActivityAt)}</dd></div>}
          {t.reminderSentAt && t.status !== 'COMPLETED' && <div className="flex gap-1.5"><dt className="text-slate-400 dark:text-slate-500">Relancée</dt><dd>{relativeDay(t.reminderSentAt)}</dd></div>}
        </dl>
        {invite && <p className={`mt-1.5 text-xs ${t.invite.status === 'FAILED' ? 'text-amber-800 dark:text-amber-300' : 'text-slate-500 dark:text-slate-400'}`}>{invite}</p>}
      </div>
      {canResend && (
        <button type="button" onClick={onResend} disabled={resending} title="Renvoie l’e-mail de cette formation avec un nouveau lien (l’ancien ne fonctionnera plus)" className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"><RefreshCw size={12} aria-hidden className={resending ? 'animate-spin motion-reduce:animate-none' : ''} />{resending ? 'Envoi…' : 'Renvoyer l’e-mail'}</button>
      )}
    </li>
  );
}
