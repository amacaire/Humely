"use client";

import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, ChevronDown, Circle, ExternalLink, GraduationCap, Mail, MailWarning, PlayCircle, RefreshCw, RotateCcw } from 'lucide-react';
import { apiFetch, HttpError } from '../../../lib/api';
import { dueWords, inviteWords, originWords, relativeDay, splitTrainings, type AssignmentLineState, type EmployeeTraining, type TrainingsResponse } from '../../../lib/employee-learning';
import { useLocale, useT } from '../../../lib/i18n';
import { useToast } from '../../../lib/toast-context';
import { EmployeeProgressBlock } from '../../gamification/EmployeeProgressBlock';
import { Modal } from '../../ui/Modal';
import { Reveal } from '../../ui/Reveal';

const DONE_SHOWN = 5;
const dayOf = (iso: string | null, locale: string) => (iso ? new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** The icon and the colour of a course's state. The words always say it too: the colour only carries urgency. */
const STATE: Record<AssignmentLineState, { icon: typeof Circle; tone: string }> = {
  OVERDUE: { icon: AlertCircle, tone: 'text-rose-600 dark:text-rose-400' },
  INVITE_FAILED: { icon: MailWarning, tone: 'text-amber-600 dark:text-amber-400' },
  RETAKE_REQUIRED: { icon: RotateCcw, tone: 'text-amber-600 dark:text-amber-400' },
  IN_PROGRESS: { icon: PlayCircle, tone: 'text-sky-600 dark:text-sky-400' },
  NOT_STARTED: { icon: Circle, tone: 'text-slate-400 dark:text-slate-500' },
  COMPLETED: { icon: CheckCircle2, tone: 'text-emerald-600 dark:text-emerald-400' },
};
const WORD_TONE: Partial<Record<AssignmentLineState, string>> = { OVERDUE: 'text-rose-700 dark:text-rose-300', INVITE_FAILED: 'text-amber-800 dark:text-amber-300', RETAKE_REQUIRED: 'text-amber-800 dark:text-amber-300' };

/**
 * A person's training follow-up, in the order an administrator acts: what is still to do first (late, then by deadline) with its details open and its action at hand,
 * then what is done — one quiet line each, details a click away — then the older, pre-Studio courses folded. Every course stays its own line: two courses with the same
 * title are two assignments. « Relancer » (the whole list of what is open) and « Renvoyer l'e-mail » (one course) both say what they will send before sending.
 */
export function ProfileTrainingsTab({ employeeId, personName, personEmail, data, canAssign, active, showProgress, onAssign, onRemind }: { employeeId: string; personName: string; personEmail: string; data: TrainingsResponse; canAssign: boolean; active: boolean; showProgress: boolean; onAssign: () => void; onRemind: () => void }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { todo, done } = splitTrainings(data.items);
  const [allDone, setAllDone] = useState(false);
  const [olderOpen, setOlderOpen] = useState(false);
  const [resendTarget, setResendTarget] = useState<EmployeeTraining | null>(null);
  const doneShown = allDone ? done : done.slice(0, DONE_SHOWN);

  const resend = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/training-assignments/${assignmentId}/resend`, { method: 'POST' }),
    onSuccess: () => { toast.success(t('E-mail renvoyé, avec un nouveau lien (l’ancien ne fonctionne plus).')); setResendTarget(null); void queryClient.invalidateQueries({ queryKey: ['employee-trainings', employeeId] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); },
    onError: (cause) => toast.error(cause instanceof HttpError ? cause.message : t('Envoi impossible')),
  });

  if (data.items.length === 0 && data.legacy.length === 0) {
    return (
      <div className="space-y-6">
        <section className="rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-12 text-center dark:border-slate-800 dark:bg-slate-900">
          <span aria-hidden className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-300"><GraduationCap size={18} /></span>
          <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Aucune formation pour le moment')}</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-400">{t('Assignez un cours à cette personne, ou laissez un programme le faire à votre place.')}</p>
          {canAssign && active && <button type="button" onClick={onAssign} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800">{t('Assigner une formation')}</button>}
        </section>
        {showProgress && <ProgressSection employeeId={employeeId} />}
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {todo.length > 0 && (
        <section aria-labelledby="trainings-todo">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <h3 id="trainings-todo" className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t('À terminer')} <span className="ml-1 font-normal tabular-nums text-slate-600 dark:text-slate-400">{todo.length}</span></h3>
            {canAssign && active && <button type="button" onClick={onRemind} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"><Mail size={14} aria-hidden />{t('Relancer')}</button>}
          </div>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="trainings-todo">
            {todo.map((item) => <TrainingRow key={item.assignmentId} item={item} startOpen={item.status === 'OVERDUE' || item.status === 'INVITE_FAILED' || item.status === 'RETAKE_REQUIRED'} canResend={canAssign && active} onResend={() => setResendTarget(item)} />)}
          </ul>
        </section>
      )}

      {done.length > 0 && (
        <section aria-labelledby="trainings-done">
          <h3 id="trainings-done" className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{todo.length === 0 ? t('Toutes terminées') : t('Terminées')} <span className="ml-1 font-normal tabular-nums text-slate-600 dark:text-slate-400">{done.length}</span></h3>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900" aria-labelledby="trainings-done">
            {doneShown.map((item) => <TrainingRow key={item.assignmentId} item={item} startOpen={false} canResend={false} onResend={() => undefined} />)}
          </ul>
          {done.length > DONE_SHOWN && !allDone && <button type="button" onClick={() => setAllDone(true)} className="mt-2 min-h-9 rounded-lg px-2 text-sm font-medium text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">{t('Afficher les {count} autres', { count: done.length - DONE_SHOWN })}</button>}
        </section>
      )}

      {data.legacy.length > 0 && (
        <section aria-labelledby="trainings-older">
          <h3 id="trainings-older" className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            <button type="button" aria-expanded={olderOpen} aria-controls="trainings-older-list" onClick={() => setOlderOpen((v) => !v)} className="-ml-1 inline-flex min-h-9 items-center gap-1.5 rounded-lg px-1 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:text-violet-300">
              {t('Formations plus anciennes')} <span className="font-normal tabular-nums text-slate-600 dark:text-slate-400">{data.legacy.length}</span>
              <ChevronDown size={15} aria-hidden className={`text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${olderOpen ? 'rotate-180' : ''}`} />
            </button>
          </h3>
          <Reveal open={olderOpen} id="trainings-older-list">
            <p className="mb-2 mt-1 text-xs text-slate-500 dark:text-slate-400">{t('Assignées avant la création du suivi actuel : sans échéance ni e-mail, conservées telles quelles.')}</p>
            <ul className="mb-1 divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
              {data.legacy.map((l, i) => (
                <li key={`${l.trainingId}-${i}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-5 py-3 text-sm">
                  <span className="min-w-0 text-slate-800 dark:text-slate-100">{l.title}</span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">{l.score !== null ? `${t('Score {score} %', { score: l.score })} · ` : ''}{l.completedAt ? t('terminée le {date}', { date: dayOf(l.completedAt, locale) }) : t('assignée le {date}', { date: dayOf(l.assignedAt, locale) })}</span>
                </li>
              ))}
            </ul>
          </Reveal>
        </section>
      )}

      {showProgress && <ProgressSection employeeId={employeeId} />}

      <Modal
        open={resendTarget !== null}
        onClose={() => { if (!resend.isPending) setResendTarget(null); }}
        title={t('Renvoyer l’e-mail de cette formation ?')}
        description={resendTarget ? t('« {title} » — pour {name}', { title: resendTarget.title, name: personName }) : undefined}
        footer={<>
          <button type="button" onClick={() => setResendTarget(null)} disabled={resend.isPending} className="min-h-10 rounded-lg border border-slate-200 px-3.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">{t('Annuler')}</button>
          <button type="button" onClick={() => resendTarget && resend.mutate(resendTarget.assignmentId)} disabled={resend.isPending} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-violet-600 px-4 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-60">{resend.isPending && <RefreshCw size={14} aria-hidden className="animate-spin motion-reduce:animate-none" />}{resend.isPending ? t('Envoi…') : t('Envoyer l’e-mail')}</button>
        </>}
      >
        <ul className="list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
          <li>{t('L’e-mail part à {email}.', { email: personEmail })}</li>
          <li>{t('Il contient un nouveau lien : l’ancien ne fonctionnera plus.')}</li>
        </ul>
      </Modal>
    </div>
  );
}

function ProgressSection({ employeeId }: { employeeId: string }) {
  return <section className="max-w-xl"><EmployeeProgressBlock employeeId={employeeId} /></section>;
}

/** One course. Late, failed and open courses show their details; a finished one is a quiet line that opens on demand. */
function TrainingRow({ item, startOpen, canResend, onResend }: { item: EmployeeTraining; startOpen: boolean; canResend: boolean; onResend: () => void }) {
  const t = useT();
  const locale = useLocale();
  const [open, setOpen] = useState(startOpen);
  const state = STATE[item.status];
  const Icon = state.icon;
  const now = new Date();
  const done = item.status === 'COMPLETED';
  const word = {
    COMPLETED: item.completedAt ? t('Terminée le {date}', { date: dayOf(item.completedAt, locale) }) : t('Terminée'), OVERDUE: item.overdueDays > 1 ? t('En retard de {days} j', { days: item.overdueDays }) : t('En retard'), INVITE_FAILED: t('Invitation échouée'),
    RETAKE_REQUIRED: t('À recommencer'), IN_PROGRESS: t('En cours'), NOT_STARTED: t('Pas commencée'),
  }[item.status];
  // Open courses carry where they come from and what is due on the line itself; a finished one says when and with what score.
  const detail = done
    ? [item.score !== null ? t('Score {score} %', { score: item.score }) : null].filter(Boolean).join(' · ')
    : [originWords(item.origin, t), item.dueAt && item.status !== 'OVERDUE' ? t('échéance {due}', { due: dueWords(item.dueAt, now, t) }) : item.dueAt ? null : t('sans échéance'), item.lastActivityAt ? t('actif {when}', { when: relativeDay(item.lastActivityAt, now, t) }) : null].filter(Boolean).join(' · ');
  const invite = inviteWords(item.invite, t);
  const detailsId = `training-${item.assignmentId}`;

  return (
    <li>
      <div className="flex items-start gap-3 px-5 py-3.5">
        <Icon size={18} aria-hidden className={`mt-0.5 shrink-0 ${state.tone}`} />
        <div className="min-w-0 flex-1">
          <Link href={`/formations/${item.trainingId}`} className="group/title -my-1.5 inline-flex max-w-full items-center gap-1.5 rounded py-1.5 text-sm font-semibold text-slate-900 outline-none hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-100 dark:hover:text-violet-300"><span className="min-w-0 break-words">{item.title}</span><ExternalLink size={12} aria-hidden className="shrink-0 text-slate-400 opacity-0 transition-opacity group-hover/title:opacity-100 group-focus-visible/title:opacity-100" /></Link>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400"><span className={`font-semibold ${WORD_TONE[item.status] ?? 'text-slate-700 dark:text-slate-200'}`}>{word}</span>{detail ? ` · ${detail}` : ''}</p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canResend && !done && <button type="button" onClick={onResend} title={t('Renvoie l’e-mail de cette formation avec un nouveau lien (l’ancien ne fonctionnera plus)')} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold text-violet-700 outline-none transition-colors hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/10"><RefreshCw size={13} aria-hidden /><span className="max-sm:sr-only">{t('Renvoyer l’e-mail')}</span></button>}
          <button type="button" aria-expanded={open} aria-controls={detailsId} aria-label={t('Détails de « {title} »', { title: item.title })} onClick={() => setOpen((v) => !v)} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 outline-none transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"><ChevronDown size={16} aria-hidden className={`transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} /></button>
        </div>
      </div>
      <Reveal open={open} id={detailsId}>
        <dl className="grid gap-x-8 gap-y-2.5 pb-4 pl-[3.25rem] pr-5 text-xs sm:grid-cols-2">
          <Detail label={t('Origine')}>{originWords(item.origin, t)}</Detail>
          <Detail label={t('Assignée le')}>{dayOf(item.assignedAt, locale)}</Detail>
          {!done && <Detail label={t('Échéance')} tone={item.status === 'OVERDUE' ? 'danger' : undefined}>{item.dueAt ? `${dayOf(item.dueAt, locale)} (${dueWords(item.dueAt, now, t)})` : t('aucune')}</Detail>}
          {item.startedAt && <Detail label={t('Commencée le')}>{dayOf(item.startedAt, locale)}</Detail>}
          {item.completedAt && <Detail label={t('Terminée le')}>{dayOf(item.completedAt, locale)}</Detail>}
          {item.lastActivityAt && <Detail label={t('Dernière activité')}>{relativeDay(item.lastActivityAt, now, t)}</Detail>}
          {invite && <Detail label={t('E-mail')} tone={item.invite.status === 'FAILED' ? 'warning' : undefined}>{invite}</Detail>}
          {item.reminderSentAt && !done && <Detail label={t('Relancée')}>{relativeDay(item.reminderSentAt, now, t)}</Detail>}
        </dl>
      </Reveal>
    </li>
  );
}

function Detail({ label, tone, children }: { label: string; tone?: 'danger' | 'warning'; children: React.ReactNode }) {
  return <div className="flex gap-2"><dt className="w-28 shrink-0 text-slate-500 dark:text-slate-400">{label}</dt><dd className={tone === 'danger' ? 'font-semibold text-rose-700 dark:text-rose-300' : tone === 'warning' ? 'font-medium text-amber-800 dark:text-amber-300' : 'text-slate-800 dark:text-slate-200'}>{children}</dd></div>;
}
