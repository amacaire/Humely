"use client";

import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Archive, BarChart3, Clock, FileText, Info, Pencil, Play, RotateCcw, Send, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useDeclareNavEntry } from '../../../../components/nav/nav-hint';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import { useToast } from '../../../../lib/toast-context';
import { friendlyError, metaLine, relativeDate, type TrainingDetail } from '../../../../lib/training';
import { AssignCourseModal } from '../../../../components/training/AssignCourseModal';
import { CourseAssignmentsPanel } from '../../../../components/training/CourseAssignmentsPanel';
import { HumelyBadge, StatusBadge } from '../../../../components/training/TrainingCard';
import { TrainingThumbnail } from '../../../../components/training/TrainingThumbnail';

export default function TrainingDetailPage() {
  const { trainingId } = useParams<{ trainingId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const toast = useToast();
  const { hasPermission } = useAuth();
  const canManage = hasPermission('training.edit');
  // Arriving from the publish dialog (?assign=1), the assignment dialog opens by itself: assigning is the natural next step of a publication.
  const searchParams = useSearchParams();
  const [assignOpen, setAssignOpen] = useState(() => searchParams.get('assign') === '1');

  const { data: training, isLoading, error, refetch } = useQuery<TrainingDetail>({ queryKey: ['trainings', 'detail', trainingId], queryFn: () => apiFetch(`/trainings/${trainingId}`), retry: (count, cause) => !(cause instanceof HttpError && cause.status < 500) && count < 1 });

  // The sidebar cannot tell a Humely course from the organization's own by the URL: say which entry this page belongs to.
  const ownCourse = Boolean(training && !training.isPlatform);
  useDeclareNavEntry(training ? (ownCourse ? '/formations/mes-cours' : '/formations') : null);
  const listHref = ownCourse ? '/formations/mes-cours' : '/formations';

  const archive = useMutation({
    mutationFn: () => apiFetch(`/trainings/${trainingId}`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['trainings'] }); toast.success('Formation archivée.'); router.push('/formations/mes-cours'); },
    onError: (cause) => toast.error(friendlyError(cause, 'archive')),
  });

  const removeDraft = useMutation({
    mutationFn: () => apiFetch(`/trainings/${trainingId}/draft`, { method: 'DELETE' }),
    onSuccess: () => { void queryClient.invalidateQueries({ queryKey: ['trainings'] }); toast.success('Brouillon supprimé.'); router.push('/formations/mes-cours'); },
    onError: (cause) => toast.error(friendlyError(cause, 'delete')),
  });

  const back = <Link href={listHref} className="inline-flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200"><ArrowLeft size={14} aria-hidden />{ownCourse ? 'Retour à mes cours' : 'Retour à la bibliothèque'}</Link>;

  if (isLoading) return <div className="mx-auto max-w-3xl space-y-4" role="status" aria-label="Chargement de la formation">{back}<div className="h-48 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-8 w-2/3 animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /><div className="h-4 w-full animate-pulse rounded bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;

  if (error || !training) {
    const notFound = error instanceof HttpError && (error.status === 404 || error.status === 400);
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        {back}
        <div role="alert" className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">{notFound ? 'Formation introuvable' : 'Impossible d’afficher la formation'}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{friendlyError(error)}</p>
          {!notFound && <button type="button" onClick={() => void refetch()} className="mt-4 inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><RotateCcw size={14} aria-hidden />Réessayer</button>}
        </div>
      </div>
    );
  }

  const meta = metaLine(training);
  const editable = training.canEdit && canManage && training.status !== 'ARCHIVED';
  const startable = training.status === 'PUBLISHED';
  // A published Humely course authored in the studio can be assigned like the organization's own; a legacy one (no studio version) cannot.
  const assignable = startable && canManage && (training.canEdit || (training.isPlatform && training.studio));
  const { steps, questions } = training.contentSummary;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {back}

      <article className="overflow-hidden rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-[0_2px_10px_rgba(15,23,42,0.025)]">
        <TrainingThumbnail url={training.thumbnailUrl} category={training.category} className="aspect-video border-b border-slate-100 dark:border-slate-800" />
        <div className="space-y-5 p-6 sm:p-8">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {training.isPlatform ? <HumelyBadge /> : <StatusBadge status={training.status} />}
              <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">{training.category}</span>
            </div>
            <h2 className="mt-3 text-2xl font-bold leading-tight tracking-tight text-slate-950 dark:text-slate-100">{training.title}</h2>
            {meta && <p className="mt-2 flex items-center gap-1.5 text-sm font-medium text-slate-600 dark:text-slate-400"><Clock size={14} aria-hidden />{meta}</p>}
          </div>

          <p className="max-w-2xl text-[15px] leading-7 text-slate-600 dark:text-slate-400">{training.description || 'Aucune description pour le moment.'}</p>

          {!training.isPlatform && (
            <p className="text-xs text-slate-400 dark:text-slate-500">Créée par {training.authorName ?? 'un membre de l’organisation'} · modifiée {relativeDate(training.updatedAt)}</p>
          )}

          {steps > 0 && (
            <Link href={`/training/${training.id}`} className="inline-flex items-center gap-2 text-xs font-semibold text-violet-700 hover:underline"><FileText size={14} aria-hidden />Aperçu du contenu · {steps} étape{steps > 1 ? 's' : ''}, {questions} question{questions > 1 ? 's' : ''}</Link>
          )}

          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-100 dark:border-slate-800 pt-5">
            {assignable && (
              <>
                <button type="button" onClick={() => setAssignOpen(true)} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white hover:bg-violet-700"><Send size={14} aria-hidden />Assigner à des employés</button>
                <Link href="/formations/reports" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><BarChart3 size={14} aria-hidden />Voir les résultats</Link>
              </>
            )}
            {startable && !assignable && !training.studio && (
              // No disabled button pretending to do something: this content predates the Course Studio (an inline
              // steps/quiz model with no training_versions row — see training-library.md) and the library reader
              // genuinely cannot play it yet. Said plainly, at the same visual weight as the other actions here,
              // pointing at the one thing that IS already possible (the content preview above) instead of a dead end.
              <p className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-4 text-sm leading-5 text-slate-600 dark:text-slate-400">
                <Info size={15} aria-hidden className="shrink-0 text-slate-400 dark:text-slate-500" />
                Contenu historique, créé avant l’atelier de création actuel — {steps > 0 ? 'consultez-le via l’aperçu ci-dessus ; le suivre depuis cette fiche n’est pas encore possible.' : 'le suivre depuis cette fiche n’est pas encore possible.'}
              </p>
            )}
            {startable && training.studio && (
              <a href={`/formations/${training.id}/preview?published=1`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Play size={14} aria-hidden />Commencer le cours</a>
            )}
            {editable && (
              <Link href={`/formations/${training.id}/edit`} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"><Pencil size={14} aria-hidden />{training.status === 'DRAFT' ? 'Continuer' : 'Modifier'}</Link>
            )}
            {editable && (
              <button type="button" disabled={archive.isPending} onClick={() => { if (confirm('Archiver cette formation ? Elle ne sera plus proposée, mais les campagnes qui l’utilisent déjà continueront de fonctionner.')) archive.mutate(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Archive size={14} aria-hidden />Archiver</button>
            )}
            {editable && training.status === 'DRAFT' && (
              <button type="button" disabled={removeDraft.isPending} onClick={() => { if (confirm('Supprimer définitivement ce brouillon ? Son contenu sera perdu. Cette action est irréversible.')) removeDraft.mutate(); }} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-200 px-4 text-sm font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><Trash2 size={14} aria-hidden />Supprimer le brouillon</button>
            )}
          </div>
        </div>
      </article>
      {assignable && <CourseAssignmentsPanel trainingId={training.id} onAssign={() => setAssignOpen(true)} />}
      {assignable && <AssignCourseModal open={assignOpen} onClose={() => setAssignOpen(false)} trainingId={training.id} title={training.title} />}
    </div>
  );
}
