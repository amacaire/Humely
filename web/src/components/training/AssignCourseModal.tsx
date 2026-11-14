"use client";

import { Check, CheckCircle2, Copy, Download, Eye, Mail, TriangleAlert } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { linksCsv } from '../../lib/assign';
import type { AssignResult, CourseDetail, EmailStatus } from '../../lib/course-learning';
import { HttpError } from '../../lib/api';
import { friendlyError, type TrainingPage } from '../../lib/training';
import { useToast } from '../../lib/toast-context';
import { Modal } from '../ui/Modal';
import { EmployeeChecklist, type ChecklistEmployee } from './EmployeeChecklist';
import { InviteBadge } from './InviteBadge';

export type AssignPerson = { id: string; firstName: string; lastName: string; email: string };

const fullLink = (path: string) => `${window.location.origin}${path}`;
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const secondary = 'inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800';
const CHUNK = 500; // the API accepts at most 500 people per request; a bigger selection is simply sent in several

/**
 * Assigns a published course. Every active person of the organization is listed with a checkbox — search, filter by group, tick or
 * untick everything shown in one click (see EmployeeChecklist). People who already have the course are shown ticked and disabled.
 * Each new person gets a personal secret link (there is no employee login) and, unless unticked, receives it BY E-MAIL from the
 * organization's own configured sender; the result screen follows each delivery live and still offers copying / a CSV as a fallback.
 */
/** `YYYY-MM-DD` of today in the browser's calendar — the earliest due date offered. */
const todayInput = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const longDate = (yyyyMmDd: string) => new Date(`${yyyyMmDd}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
/** The server's own sentence when it refused for a reason the person can act on (no recipient, access), the generic one otherwise. */
const assignError = (cause: unknown) => (cause instanceof HttpError && cause.status >= 400 && cause.status < 500 && cause.status !== 401 && cause.status !== 429 && cause.message ? cause.message : friendlyError(cause, 'update'));

export function AssignCourseModal({ open, onClose, trainingId, title, initialPeople = [] }: { open: boolean; onClose: () => void; trainingId?: string; title?: string; initialPeople?: AssignPerson[] }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pickedCourse, setPickedCourse] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialPeople.map((p) => p.id)));
  const [result, setResult] = useState<AssignResult | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [sendChoice, setSendChoice] = useState<boolean | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [partial, setPartial] = useState<{ count: number; message: string } | null>(null);

  const courseId = trainingId ?? pickedCourse;

  const { data: fetched } = useQuery<TrainingPage>({ queryKey: ['trainings', 'assignable'], queryFn: () => apiFetch('/trainings?status=PUBLISHED&limit=50'), enabled: open && !trainingId });
  // Assignable = the organization's own published courses AND Humely's studio-authored ones (a legacy Humely course has no studio version).
  const courses = fetched && { ...fetched, data: fetched.data.filter((c) => !c.isPlatform || c.studio) };
  const { data: everyone, isLoading: loadingPeople } = useQuery<{ data: ChecklistEmployee[] }>({ queryKey: ['employees', 'assign-all'], queryFn: () => apiFetch('/employees?status=ACTIVE'), enabled: open });
  const { data: existing } = useQuery<CourseDetail>({ queryKey: ['training-reports', 'detail', 'course', courseId], queryFn: () => apiFetch(`/training-reports/courses/${courseId}`), enabled: open && Boolean(courseId), refetchInterval: (query) => (query.state.data?.people.some((p) => p.inviteStatus === 'PENDING') ? 1500 : false) });
  const { data: emailStatus } = useQuery<EmailStatus>({ queryKey: ['training-assignments', 'email-status'], queryFn: () => apiFetch('/training-assignments/email-status'), enabled: open });
  const sendEmail = emailStatus?.canSend ? (sendChoice ?? true) : false;
  const { data: mailPreview, isLoading: loadingPreview } = useQuery<{ subject: string; html: string }>({ queryKey: ['training-assignments', 'email-preview', courseId], queryFn: () => apiFetch('/training-assignments/email-preview', { method: 'POST', body: JSON.stringify({ trainingId: courseId }) }), enabled: open && showPreview && Boolean(courseId) });
  const assignedIds = new Set((existing?.people ?? []).map((p) => p.employeeId));
  const employees = everyone?.data ?? [];
  // Only people still needing the course count: an "already assigned" person is never sent.
  const toSend = employees.filter((e) => selected.has(e.id) && !assignedIds.has(e.id)).map((e) => e.id);

  const assign = useMutation({
    // People are sent in chunks of CHUNK. If a later chunk is refused, the earlier ones ARE assigned: the result says so, with the exact number
    // left out, instead of an error that would suggest nothing happened.
    mutationFn: async (): Promise<AssignResult & { failed?: { count: number; message: string } }> => {
      const merged: AssignResult & { failed?: { count: number; message: string } } = { created: [], alreadyAssigned: 0 };
      for (let i = 0; i < toSend.length; i += CHUNK) {
        const chunk = toSend.slice(i, i + CHUNK);
        try {
          const r = await apiFetch<AssignResult>('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: courseId, employeeIds: chunk, sendEmail, ...(dueDate ? { dueDate } : {}) }) });
          merged.created.push(...r.created);
          merged.alreadyAssigned += r.alreadyAssigned;
        } catch (cause) {
          if (i === 0) throw cause;
          merged.failed = { count: toSend.length - i, message: assignError(cause) };
          break;
        }
      }
      return merged;
    },
    onSuccess: (r) => { setPartial(r.failed ?? null); setResult(r); void queryClient.invalidateQueries({ queryKey: ['training-reports'] }); void queryClient.invalidateQueries({ queryKey: ['employees'] }); void queryClient.invalidateQueries({ queryKey: ['employee-trainings'] }); },
    onError: (cause) => toast.error(assignError(cause)),
  });

  const close = () => { setShowPreview(false); setSendChoice(null); setResult(null); setDueDate(''); setPartial(null); setSelected(new Set(initialPeople.map((p) => p.id))); setPickedCourse(''); onClose(); };
  const copy = async (key: string, text: string) => {
    try { await navigator.clipboard.writeText(text); setCopied(key); setTimeout(() => setCopied(null), 1500); } catch { toast.error('Copie impossible : sélectionnez le lien manuellement.'); }
  };
  const downloadCsv = (r: AssignResult) => {
    const url = URL.createObjectURL(new Blob([linksCsv(r.created.map((c) => ({ name: c.name, email: c.email, url: fullLink(c.path) })))], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'liens-formation.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const liveRows = new Map((existing?.people ?? []).map((p) => [p.assignmentId, p]));
  const statusOf = (assignmentId: string, fallback: 'PENDING' | 'NOT_SENT') => liveRows.get(assignmentId)?.inviteStatus ?? fallback;
  const pendingInvites = result ? result.created.filter((c) => statusOf(c.assignmentId, c.invite) === 'PENDING').length : 0;
  const sentInvites = result ? result.created.filter((c) => statusOf(c.assignmentId, c.invite) === 'SENT').length : 0;
  const failedInvites = result ? result.created.filter((c) => statusOf(c.assignmentId, c.invite) === 'FAILED').length : 0;
  const count = toSend.length;
  const alreadyCount = assignedIds.size;
  // People handed in by the page that opened this dialog but who are not in the list of ACTIVE people (on pause, gone): they cannot be assigned, and it is said.
  const everyoneIds = new Set(employees.map((e) => e.id));
  const leftOut = !loadingPeople && everyone ? initialPeople.filter((p) => !everyoneIds.has(p.id)).length : 0;
  const courseTitle = title ?? courses?.data.find((c) => c.id === courseId)?.title;

  return (
    <Modal open={open} onClose={close} title={result ? 'Formation assignée' : courseTitle ? `Assigner « ${courseTitle} »` : 'Assigner une formation'} width="xl"
      footer={result
        ? <button type="button" onClick={close} className="inline-flex min-h-10 items-center rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800">Terminé</button>
        : showPreview ? <button type="button" onClick={() => setShowPreview(false)} className="inline-flex min-h-10 items-center rounded-lg bg-slate-950 px-5 text-sm font-semibold text-white hover:bg-slate-800">Retour</button>
        : <><button type="button" onClick={close} className="inline-flex min-h-10 items-center rounded-lg px-4 text-sm font-semibold text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800">Annuler</button><button type="button" onClick={() => assign.mutate()} disabled={!courseId || count === 0 || assign.isPending} className="inline-flex min-h-10 items-center rounded-lg bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700 disabled:opacity-40">{assign.isPending ? 'Assignation…' : count > 0 ? `Assigner à ${plural(count, 'personne', 'personnes')}${sendEmail ? ' et envoyer l’e-mail' : ''}` : 'Assigner'}</button></>}>
      {result ? (
        <div className="space-y-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={22} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden />
            <div>
              <p className="text-base font-semibold text-slate-900 dark:text-slate-100">{plural(result.created.length, 'personne assignée', 'personnes assignées')}</p>
              {dueDate && <p className="text-xs text-slate-500 dark:text-slate-400">À terminer avant le {longDate(dueDate)}.</p>}
              {result.alreadyAssigned > 0 && <p className="text-xs text-slate-500 dark:text-slate-400">{plural(result.alreadyAssigned, 'l’était déjà', 'l’étaient déjà')} (ignoré{result.alreadyAssigned > 1 ? 'es' : 'e'}).</p>}
              {sendEmail && result.created.length > 0 && (
                <p role="status" aria-live="polite" className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  {pendingInvites > 0 ? `E-mails : ${sentInvites} envoyé${sentInvites > 1 ? 's' : ''}, ${pendingInvites} en cours…` : failedInvites === 0 ? `Chaque personne a reçu son lien par e-mail (${sentInvites}).` : `${plural(sentInvites, 'e-mail envoyé', 'e-mails envoyés')} · ${plural(failedInvites, 'échec', 'échecs')}`}
                </p>
              )}
            </div>
          </div>
          {partial && <p role="alert" className="flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2.5 text-xs leading-5 text-amber-900"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden /><span><strong className="font-semibold">{plural(partial.count, 'personne n’a pas été assignée', 'personnes n’ont pas été assignées')}</strong> : {partial.message} Rouvrez l’assignation pour réessayer : celles qui l’ont déjà sont ignorées.</span></p>}
          {result.created.length > 0 && (
            <>
              {failedInvites > 0 && pendingInvites === 0 && <p className="flex items-start gap-2 rounded-lg bg-rose-50 px-3 py-2.5 text-xs leading-5 text-rose-800"><TriangleAlert size={14} className="mt-0.5 shrink-0" aria-hidden />{failedInvites > 1 ? `${failedInvites} e-mails n’ont pas pu être envoyés` : 'Un e-mail n’a pas pu être envoyé'} (raison ci-dessous). Copiez leur lien ci-dessous, ou renvoyez l’e-mail depuis la fiche du cours.</p>}
              <p className="rounded-lg bg-slate-50 dark:bg-slate-800 px-3 py-2.5 text-xs leading-5 text-slate-600 dark:text-slate-400">{sendEmail ? <>Les liens ont été envoyés par e-mail. </> : <>Aucun e-mail n’a été envoyé : chaque personne a <strong className="font-semibold">son lien personnel</strong>. </>}Vous pouvez aussi les copier ou les exporter maintenant — ils ne seront plus affichés ensuite (vous pourrez en générer un nouveau depuis la fiche du cours).</p>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => void copy('all', result.created.map((c) => `${c.name} <${c.email}> : ${fullLink(c.path)}`).join('\n'))} className={secondary}>{copied === 'all' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === 'all' ? 'Copié' : 'Copier tous les liens'}</button>
                <button type="button" onClick={() => downloadCsv(result)} className={secondary}><Download size={15} aria-hidden />Exporter en CSV</button>
              </div>
              <ul className="max-h-60 divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                {result.created.map((c) => (
                  <li key={c.assignmentId} className="flex items-center justify-between gap-3 px-3 py-2">
                    <div className="min-w-0"><p className="truncate text-sm font-medium text-slate-800 dark:text-slate-200">{c.name}</p><p className="truncate text-[11px] text-slate-400 dark:text-slate-500">{c.email}</p></div>
                    <div className="flex shrink-0 items-center gap-2">
                      {sendEmail && <InviteBadge status={statusOf(c.assignmentId, c.invite)} error={liveRows.get(c.assignmentId)?.inviteError} />}
                      <button type="button" onClick={() => void copy(c.assignmentId, fullLink(c.path))} className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold text-violet-600 hover:bg-violet-50">{copied === c.assignmentId ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />}{copied === c.assignmentId ? 'Copié' : 'Copier'}</button>
                    </div>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      ) : showPreview ? (
        <div className="space-y-3">
          <button type="button" onClick={() => setShowPreview(false)} className="text-xs font-semibold text-violet-600 hover:underline">← Retour à la sélection</button>
          {loadingPreview || !mailPreview ? <div role="status" aria-label="Chargement de l’aperçu" className="h-80 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /> : (
            <>
              <p className="text-xs text-slate-500 dark:text-slate-400">Objet : <strong className="font-semibold text-slate-800 dark:text-slate-200">{mailPreview.subject}</strong> <span className="text-slate-400 dark:text-slate-500">(exemple avec un prénom et un lien fictifs)</span></p>
              <iframe title="Aperçu de l’e-mail" sandbox="" srcDoc={mailPreview.html} className="h-[60vh] w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900" />
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {!trainingId && (
            <div>
              <label htmlFor="assign-course" className="text-xs font-semibold text-slate-700 dark:text-slate-300">Formation</label>
              <select id="assign-course" value={pickedCourse} onChange={(e) => setPickedCourse(e.target.value)} className="mt-1.5 w-full rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-3 py-2.5 text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100">
                <option value="">Choisir une formation publiée…</option>
                {courses?.data.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
              </select>
              {courses && courses.data.length === 0 && <p className="mt-1.5 text-xs text-slate-400 dark:text-slate-500">Aucune formation publiée. Publiez une formation depuis le studio pour pouvoir l’assigner.</p>}
            </div>
          )}
          {courseId
            ? <EmployeeChecklist employees={employees} assignedIds={assignedIds} selected={selected} onChange={setSelected} loading={loadingPeople} />
            : <p className="rounded-xl bg-slate-50 dark:bg-slate-800 px-4 py-6 text-center text-sm text-slate-400 dark:text-slate-500">Choisissez d’abord le cours à assigner.</p>}
          {courseId && (
            <div>
              <label htmlFor="assign-due" className="text-xs font-semibold text-slate-700 dark:text-slate-300">À terminer avant le <span className="font-normal text-slate-500 dark:text-slate-400">(facultatif)</span></label>
              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <input id="assign-due" type="date" min={todayInput()} value={dueDate} onChange={(e) => setDueDate(e.target.value)} className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
                {dueDate && <button type="button" onClick={() => setDueDate('')} className="text-xs font-semibold text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200">Retirer l’échéance</button>}
              </div>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{dueDate ? `Passé le ${longDate(dueDate)} (fin de journée), la formation non terminée apparaît « en retard ».` : 'Sans échéance, la formation ne peut pas être « en retard » : elle reste seulement à terminer.'}</p>
            </div>
          )}
          {courseId && (
            <div className={`rounded-xl border px-4 py-3 ${emailStatus && !emailStatus.canSend ? 'border-amber-200 bg-amber-50' : 'border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-800'}`}>
              {emailStatus?.canSend ? (
                <>
                  <label className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={sendEmail} onChange={(e) => setSendChoice(e.target.checked)} className="mt-0.5 h-4 w-4 accent-violet-600" />
                    <span className="flex-1">
                      <span className="flex items-center gap-1.5 text-sm font-semibold text-slate-800 dark:text-slate-200"><Mail size={14} className="text-violet-600" aria-hidden />Envoyer à chaque personne son lien par e-mail</span>
                      <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">Depuis « {emailStatus.fromName} » &lt;{emailStatus.fromEmail}&gt; — l’adresse d’envoi de votre organisation.</span>
                    </span>
                  </label>
                  <button type="button" onClick={() => setShowPreview(true)} className="mt-2 ml-7 inline-flex items-center gap-1.5 text-xs font-semibold text-violet-600 hover:underline"><Eye size={13} aria-hidden />Voir l’e-mail que recevront les personnes</button>
                </>
              ) : emailStatus ? (
                <p className="flex items-start gap-2.5 text-xs leading-5 text-amber-900"><TriangleAlert size={15} className="mt-0.5 shrink-0" aria-hidden /><span><strong className="font-semibold">Aucun e-mail ne sera envoyé</strong> : votre organisation n’a pas de serveur d’envoi configuré. Les liens vous seront donnés à transmettre vous-même. <Link href="/settings/smtp" className="font-semibold underline">Configurer l’envoi d’e-mails</Link></span></p>
              ) : <p className="text-xs text-slate-400 dark:text-slate-500">Vérification de l’envoi d’e-mails…</p>}
            </div>
          )}
          {courseId && (
            <p role="status" aria-live="polite" className="text-sm text-slate-600 dark:text-slate-400">
              <strong className="font-semibold text-slate-900 dark:text-slate-100">{plural(count, 'personne sélectionnée', 'personnes sélectionnées')}</strong>
              {alreadyCount > 0 ? <span className="text-slate-400 dark:text-slate-500"> · {plural(alreadyCount, 'a déjà cette formation', 'ont déjà cette formation')}</span> : null}
              {leftOut > 0 ? <span className="text-amber-700 dark:text-amber-300"> · {plural(leftOut, 'personne de votre sélection est ignorée', 'personnes de votre sélection sont ignorées')} (en pause ou parties)</span> : null}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
}
