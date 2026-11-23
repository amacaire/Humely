"use client";

import { Check, ChevronDown, CircleCheck, Loader2, Mail, MailX } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { friendlyError } from '../../lib/training';
import { ASSIGNMENT_STATUS_LABEL, type StaleAssignment } from '../../lib/course-learning';
import { followUpSummary, inviteLabel, lateness, STALE_THRESHOLDS } from '../../lib/training-report-model';
import { SectionHead, surface } from './report-parts';
import type { FollowUps } from './use-follow-ups';

const COLLAPSED_COUNT = 5;
const person = (id: string) => `/formations/reports/users/${id}`;
const course = (id: string) => `/formations/reports/courses/${id}`;
const link = 'rounded-sm font-semibold text-slate-950 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-50 dark:hover:text-violet-300';
const DAYS_TONE = { high: 'text-rose-700 dark:text-rose-400', medium: 'text-amber-800 dark:text-amber-400', low: 'text-slate-700 dark:text-slate-300' } as const;

/** Where the e-mail with the personal link stands, in words and an icon (never colour alone). "Aucun e-mail envoyé": the system knows whether one was sent, not whether the person has an address. */
function MailState({ status }: { status: StaleAssignment['inviteStatus'] }) {
  const { label, tone } = inviteLabel(status);
  const cls = 'inline-flex items-center gap-1.5 text-[13px]';
  if (tone === 'sent') return <span className={`${cls} text-emerald-800 dark:text-emerald-400`}><Check size={14} aria-hidden />{label}</span>;
  if (tone === 'pending') return <span className={`${cls} text-slate-700 dark:text-slate-300`}><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />{label}</span>;
  if (tone === 'failed') return <span className={`${cls} text-rose-700 dark:text-rose-400`}><MailX size={14} aria-hidden />{label}</span>;
  return <span className={`${cls} text-slate-600 dark:text-slate-400`}><Mail size={14} aria-hidden />{label}</span>;
}

/**
 * "Who do I need to follow up with today": the assignments nobody has finished after 7, 14 or 30 days, one line each — who, for which course, where it stands, for how long,
 * and whether an e-mail ever went out — with the one action, "Relancer" (a new e-mail with a new link; the old link stops working). The threshold is a plain filter on the age
 * of the assignment and says how many people each choice holds. Someone deactivated is not listed (the API leaves them out: they cannot be e-mailed).
 */
export function FollowUpList({ followUps, canResend }: { followUps: FollowUps; canResend: boolean }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [expanded, setExpanded] = useState(false);
  const { days, setDays, rows: unsorted, isLoading, isError } = followUps;
  const rows = [...unsorted].sort((a, b) => b.daysSinceAssigned - a.daysSinceAssigned || a.employeeName.localeCompare(b.employeeName, 'fr'));
  const { people, assignments } = followUpSummary(rows);
  const visible = expanded ? rows : rows.slice(0, COLLAPSED_COUNT);

  const resend = useMutation({
    mutationFn: (assignmentId: string) => apiFetch(`/training-assignments/${assignmentId}/resend`, { method: 'POST' }),
    onSuccess: () => { toast.success('E-mail en cours d’envoi (nouveau lien).'); void queryClient.invalidateQueries({ queryKey: ['training-reports'] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'update')),
  });
  const sending = (id: string) => resend.isPending && resend.variables === id;
  const action = (r: StaleAssignment) => (
    <button type="button" onClick={() => resend.mutate(r.assignmentId)} disabled={sending(r.assignmentId) || r.inviteStatus === 'PENDING'} aria-label={`Relancer ${r.employeeName} pour « ${r.trainingTitle} »`} title="Envoyer à nouveau l’e-mail (avec un nouveau lien : l’ancien ne fonctionnera plus)" className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-[13px] font-semibold text-slate-800 outline-none transition-colors hover:border-violet-400 hover:text-violet-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:hover:border-violet-500 dark:hover:text-violet-300">
      {sending(r.assignmentId) ? <><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Envoi…</> : <><Mail size={14} aria-hidden />Relancer</>}
    </button>
  );

  const selector = (
    <div role="group" aria-label="Seuil de relance : non terminé depuis au moins" className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
      {STALE_THRESHOLDS.map((t) => {
        const list = followUps.at(t);
        return (
          <button key={t} type="button" aria-pressed={days === t} onClick={() => { setDays(t); setExpanded(false); }} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${days === t ? 'bg-white text-violet-800 shadow-sm ring-1 ring-violet-500 dark:bg-slate-900 dark:text-violet-200 dark:ring-violet-400' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-50'}`}>
            {t} j{list && <span className={`tabular-nums ${days === t ? 'text-violet-700 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`} aria-label={`, ${followUpSummary(list).people} personne${followUpSummary(list).people > 1 ? 's' : ''}`}>{followUpSummary(list).people}</span>}
          </button>
        );
      })}
    </div>
  );

  const otherWithRows = STALE_THRESHOLDS.filter((t) => t < days).map((t) => ({ t, summary: followUpSummary(followUps.at(t) ?? []) })).find((x) => x.summary.people > 0);

  return (
    <section id="relances" aria-labelledby="relances-title" className="scroll-mt-6 space-y-4">
      <SectionHead
        id="relances-title"
        title={isLoading ? 'Personnes à relancer' : people === 0 ? 'Personne à relancer' : `${people} personne${people > 1 ? 's' : ''} à relancer`}
        hint={people > 0 ? `${assignments} assignation${assignments > 1 ? 's' : ''} non terminée${assignments > 1 ? 's' : ''} depuis au moins ${days} jours, de la plus ancienne à la plus récente.` : `Une assignation non terminée depuis au moins ${days} jours apparaît ici.`}
        aside={selector}
      />

      {isLoading ? (
        <div role="status" aria-label="Chargement des relances" className="h-40 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />
      ) : isError ? (
        <div role="alert" className={`${surface} px-6 py-8 text-center`}>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">La liste des relances n’a pas pu se charger.</p>
          <button type="button" onClick={followUps.refetch} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Réessayer</button>
        </div>
      ) : rows.length === 0 ? (
        <div className={`${surface} flex items-start gap-3.5 px-5 py-6`}>
          <span aria-hidden className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300"><CircleCheck size={19} /></span>
          <div className="min-w-0">
            <p className="text-[15px] font-semibold text-slate-950 dark:text-slate-50">Tout le monde est à jour sur ce seuil</p>
            <p className="mt-0.5 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Aucune assignation n’attend depuis {days} jours ou plus.</p>
            {otherWithRows && <button type="button" onClick={() => setDays(otherWithRows.t)} className="mt-2 text-[13px] font-semibold text-violet-700 hover:underline focus-visible:underline dark:text-violet-300">Avec un seuil de {otherWithRows.t} jours : {otherWithRows.summary.people} personne{otherWithRows.summary.people > 1 ? 's' : ''}</button>}
          </div>
        </div>
      ) : (
        <div className={surface}>
          <table className="hidden w-full table-fixed border-collapse text-left md:table">
            <caption className="sr-only">Assignations non terminées depuis au moins {days} jours</caption>
            <thead>
              <tr className="border-b border-slate-200 text-xs font-medium text-slate-600 dark:border-slate-800 dark:text-slate-400">
                <th scope="col" className="w-[22%] px-5 py-3 font-medium">Personne</th>
                <th scope="col" className="w-[28%] px-3 py-3 font-medium">Formation</th>
                <th scope="col" className="w-[12%] px-3 py-3 font-medium">Statut</th>
                <th scope="col" className="w-[10%] px-3 py-3 font-medium">Depuis</th>
                <th scope="col" className="px-3 py-3 font-medium">E-mail</th>
                {canResend && <th scope="col" className="w-[8.5rem] px-5 py-3"><span className="sr-only">Action</span></th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {visible.map((r) => (
                <tr key={r.assignmentId}>
                  <td className="max-w-0 px-5 py-3.5 text-sm"><Link href={person(r.employeeId)} className={`${link} block truncate`} title={r.employeeName}>{r.employeeName}</Link></td>
                  <td className="max-w-0 px-3 py-3.5 text-sm"><Link href={course(r.trainingId)} className="block truncate rounded-sm text-slate-800 outline-none hover:text-violet-700 hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:text-violet-300" title={r.trainingTitle}>{r.trainingTitle}</Link></td>
                  <td className="px-3 py-3.5 text-[13px] text-slate-700 dark:text-slate-300">{ASSIGNMENT_STATUS_LABEL[r.status]}</td>
                  <td className={`px-3 py-3.5 text-sm font-semibold tabular-nums ${DAYS_TONE[lateness(r.daysSinceAssigned)]}`}>{r.daysSinceAssigned} jours</td>
                  <td className="px-3 py-3.5"><MailState status={r.inviteStatus} /></td>
                  {canResend && <td className="px-5 py-3 text-right">{action(r)}</td>}
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
            {visible.map((r) => (
              <li key={r.assignmentId} className="px-4 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <Link href={person(r.employeeId)} className={`${link} min-w-0 truncate text-[15px]`}>{r.employeeName}</Link>
                  <span className={`shrink-0 text-sm font-semibold tabular-nums ${DAYS_TONE[lateness(r.daysSinceAssigned)]}`}>{r.daysSinceAssigned} jours</span>
                </div>
                <Link href={course(r.trainingId)} className="mt-0.5 block truncate text-sm text-slate-700 hover:underline dark:text-slate-300">{r.trainingTitle}</Link>
                <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-slate-700 dark:text-slate-300">{ASSIGNMENT_STATUS_LABEL[r.status]}<span aria-hidden className="text-slate-300 dark:text-slate-600">·</span><MailState status={r.inviteStatus} /></p>
                {canResend && <div className="mt-3">{action(r)}</div>}
              </li>
            ))}
          </ul>

          {rows.length > COLLAPSED_COUNT && (
            <div className="border-t border-slate-100 px-5 py-2.5 dark:border-slate-800">
              <button type="button" onClick={() => setExpanded((v) => !v)} aria-expanded={expanded} className="inline-flex min-h-9 items-center gap-1 text-[13px] font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">
                {expanded ? 'Voir moins' : `Voir les ${rows.length - COLLAPSED_COUNT} autres`}<ChevronDown size={14} aria-hidden className={expanded ? 'rotate-180' : ''} />
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
