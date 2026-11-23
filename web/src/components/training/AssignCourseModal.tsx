"use client";

import { GraduationCap, Loader2 } from 'lucide-react';
import { useState } from 'react';
import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import type { AssignResult as AssignResultData, CourseDetail, EmailStatus } from '../../lib/course-learning';
import { friendlyError, type TrainingCardData, type TrainingPage } from '../../lib/training';
import { useToast } from '../../lib/toast-context';
import { useDebouncedValue } from '../../lib/use-debounced-value';
import { Modal } from '../ui/Modal';
import { AssignResult } from './AssignResult';
import { AssignSection } from './AssignSection';
import { CoursePicker, SelectedCourse } from './CoursePicker';
import { DeliveryChoice } from './DeliveryChoice';
import { DueDateField } from './DueDateField';
import { EmployeeChecklist, type ChecklistEmployee } from './EmployeeChecklist';

export type AssignPerson = { id: string; firstName: string; lastName: string; email: string };

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-900 dark:disabled:bg-slate-800 dark:disabled:text-slate-500';
const ghost = 'inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold text-slate-700 outline-none transition-colors hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800';
const CHUNK = 500; // the API accepts at most 500 people per request; a bigger selection is simply sent in several
const COURSES_PER_PAGE = 50; // the API's own maximum

/** The server's own sentence when it refused for a reason the person can act on (no recipient, access), the generic one otherwise. */
const assignError = (cause: unknown) => (cause instanceof HttpError && cause.status >= 400 && cause.status < 500 && cause.status !== 401 && cause.status !== 429 && cause.message ? cause.message : friendlyError(cause, 'update'));
/** Assignable = the organization's own published courses AND Humely's studio-authored ones (a legacy Humely course has no studio version). */
const isAssignable = (c: TrainingCardData) => !c.isPlatform || c.studio;

/**
 * Assigns a published course, in four short steps on one screen: the course (a list that searches and pages on the server, so it holds however many there are), the people (every
 * active person with a checkbox — search, filter by group, paste e-mails; those who already have the course are shown ticked and disabled), an optional deadline, and how each person
 * gets their link. Each new person has a personal secret link (there is no employee login) and, unless switched off, receives it BY E-MAIL from the organization's own configured
 * sender; the result screen follows each delivery live and still offers copying / a CSV as a fallback.
 */
export function AssignCourseModal({ open, onClose, trainingId, title, initialPeople = [] }: { open: boolean; onClose: () => void; trainingId?: string; title?: string; initialPeople?: AssignPerson[] }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [picked, setPicked] = useState<TrainingCardData | null>(null);
  const [courseSearch, setCourseSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initialPeople.map((p) => p.id)));
  const [result, setResult] = useState<AssignResultData | null>(null);
  const [sendChoice, setSendChoice] = useState<boolean | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [partial, setPartial] = useState<{ count: number; message: string } | null>(null);

  const courseId = trainingId ?? picked?.id ?? '';
  const term = useDebouncedValue(courseSearch.trim(), 300);

  const coursesQuery = useInfiniteQuery<TrainingPage>({
    queryKey: ['trainings', 'assignable', term],
    queryFn: ({ pageParam }) => apiFetch(`/trainings?status=PUBLISHED&limit=${COURSES_PER_PAGE}&page=${pageParam}${term ? `&search=${encodeURIComponent(term)}` : ''}`),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.pagination.page < last.pagination.totalPages ? last.pagination.page + 1 : undefined),
    placeholderData: keepPreviousData,
    enabled: open && !trainingId,
  });
  const courses = coursesQuery.data?.pages.flatMap((page) => page.data).filter(isAssignable);
  const coursesTotal = coursesQuery.data?.pages[0]?.pagination.total;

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
    mutationFn: async (): Promise<AssignResultData & { failed?: { count: number; message: string } }> => {
      const merged: AssignResultData & { failed?: { count: number; message: string } } = { created: [], alreadyAssigned: 0 };
      for (let i = 0; i < toSend.length; i += CHUNK) {
        const chunk = toSend.slice(i, i + CHUNK);
        try {
          const r = await apiFetch<AssignResultData>('/training-assignments', { method: 'POST', body: JSON.stringify({ trainingId: courseId, employeeIds: chunk, sendEmail, ...(dueDate ? { dueDate } : {}) }) });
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

  const close = () => { setShowPreview(false); setSendChoice(null); setResult(null); setDueDate(''); setPartial(null); setSelected(new Set(initialPeople.map((p) => p.id))); setPicked(null); setCourseSearch(''); onClose(); };

  const liveRows = new Map((existing?.people ?? []).map((p) => [p.assignmentId, p]));
  const statusOf = (assignmentId: string, fallback: 'PENDING' | 'NOT_SENT') => liveRows.get(assignmentId)?.inviteStatus ?? fallback;
  const count = toSend.length;
  const alreadyCount = assignedIds.size;
  // People handed in by the page that opened this dialog but who are not in the list of ACTIVE people (on pause, gone): they cannot be assigned, and it is said.
  const everyoneIds = new Set(employees.map((e) => e.id));
  const leftOut = !loadingPeople && everyone ? initialPeople.filter((p) => !everyoneIds.has(p.id)).length : 0;

  return (
    <Modal open={open} onClose={close} variant="form" icon={<GraduationCap size={19} />} width="lg"
      title={result ? 'Formation assignée' : showPreview ? 'E-mail que recevront les personnes' : title ? `Assigner « ${title} »` : 'Assigner une formation'}
      description={result || showPreview ? undefined : !courseId ? 'Choisissez le cours à attribuer : vous sélectionnerez ensuite les personnes.' : 'Choisissez les personnes, une échéance si besoin, et comment elles reçoivent leur lien.'}
      footer={result
        ? <><span /><button type="button" onClick={close} className={primary}>Terminé</button></>
        : showPreview ? <><span /><button type="button" onClick={() => setShowPreview(false)} className={primary}>Retour</button></>
        : <>
            <p role="status" aria-live="polite" className="min-w-0 flex-1 basis-44 text-[13px] leading-5 text-slate-600 dark:text-slate-400">
              {courseId && (
                <>
                  <strong className="font-semibold text-slate-950 dark:text-slate-50">{plural(count, 'personne sélectionnée', 'personnes sélectionnées')}</strong>
                  {alreadyCount > 0 ? <span> · {plural(alreadyCount, 'a déjà cette formation', 'ont déjà cette formation')}</span> : null}
                  {leftOut > 0 ? <span className="text-amber-800 dark:text-amber-300"> · {plural(leftOut, 'personne de votre sélection est ignorée', 'personnes de votre sélection sont ignorées')} (en pause ou parties)</span> : null}
                </>
              )}
            </p>
            <div className="flex flex-wrap items-center justify-end gap-2 max-sm:w-full max-sm:flex-col-reverse max-sm:[&>*]:w-full">
              <button type="button" onClick={close} className={ghost}>Annuler</button>
              <button type="button" onClick={() => assign.mutate()} disabled={!courseId || count === 0 || assign.isPending} className={primary}>
                {assign.isPending ? <><Loader2 size={16} className="animate-spin motion-reduce:animate-none" aria-hidden />Assignation…</> : count > 0 ? `Assigner à ${plural(count, 'personne', 'personnes')}${sendEmail ? ' et envoyer l’e-mail' : ''}` : 'Assigner'}
              </button>
            </div>
          </>}>
      {result ? (
        <AssignResult result={result} sendEmail={sendEmail} dueDate={dueDate} partial={partial} statusOf={statusOf} errorOf={(id) => liveRows.get(id)?.inviteError} onCopyError={() => toast.error('Copie impossible : sélectionnez le lien manuellement.')} />
      ) : showPreview ? (
        <div className="space-y-3">
          {loadingPreview || !mailPreview ? <div role="status" aria-label="Chargement de l’aperçu" className="h-80 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /> : (
            <>
              <p className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">Objet : <strong className="font-semibold text-slate-950 dark:text-slate-50">{mailPreview.subject}</strong> <span>(exemple avec un prénom et un lien fictifs)</span></p>
              <iframe title="Aperçu de l’e-mail" sandbox="" srcDoc={mailPreview.html} className="h-[60vh] w-full rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900" />
            </>
          )}
        </div>
      ) : (
        <div className="space-y-7">
          {!trainingId && (picked
            ? <SelectedCourse course={picked} onChange={() => setPicked(null)} />
            : <CoursePicker
                courses={courses}
                total={coursesTotal}
                loading={coursesQuery.isLoading}
                error={coursesQuery.isError && !coursesQuery.isFetchNextPageError}
                onRetry={() => void coursesQuery.refetch()}
                search={courseSearch}
                onSearch={setCourseSearch}
                searching={coursesQuery.isPlaceholderData}
                hasMore={Boolean(coursesQuery.hasNextPage)}
                loadingMore={coursesQuery.isFetchingNextPage}
                moreFailed={coursesQuery.isFetchNextPageError}
                onLoadMore={() => void coursesQuery.fetchNextPage()}
                value=""
                onChange={setPicked}
              />)}
          {courseId && (
            <>
              <AssignSection title="Personnes" hint="Cochez celles et ceux qui doivent suivre cette formation. Vous pouvez aussi coller une liste d’adresses e-mail.">
                <EmployeeChecklist employees={employees} assignedIds={assignedIds} selected={selected} onChange={setSelected} loading={loadingPeople} />
              </AssignSection>
              <AssignSection title="Échéance" optional>
                <DueDateField value={dueDate} onChange={setDueDate} />
              </AssignSection>
              <AssignSection title="Envoi du lien">
                <DeliveryChoice status={emailStatus} sendEmail={sendEmail} onChange={setSendChoice} onPreview={() => setShowPreview(true)} />
              </AssignSection>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}
