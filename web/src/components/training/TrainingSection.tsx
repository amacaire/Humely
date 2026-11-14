"use client";

import { RotateCcw } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { friendlyError } from '../../lib/training';
import { useToast } from '../../lib/toast-context';
import { Pagination } from '../ui/Pagination';
import type { LibrarySort, TrainingCardData, TrainingPage } from '../../lib/training';
import { AssignCourseModal } from './AssignCourseModal';
import { TrainingCard } from './TrainingCard';
import { TrainingList } from './TrainingList';
import { TrainingGridSkeleton } from './TrainingSkeletons';

/** One section of the library (Humely's, or the organization's): title, count, then loading, error, empty or the grid with its pagination. */
export function TrainingSection({
  id, label, page, isLoading, isFetching, error, onRetry, onPage, pageSize, canCreate, canEdit, empty, hasFilters, onReset, viewSwitch, view, sort, onSort, showStatus, showOrigin,
}: {
  id: string;
  /** The catalogue's name, for the screen-reader label of the results. */
  label: string;
  page: TrainingPage | undefined;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
  onRetry: () => void;
  onPage: (page: number) => void;
  pageSize: number;
  canCreate: boolean;
  canEdit: boolean;
  empty: ReactNode;
  hasFilters: boolean;
  onReset: () => void;
  viewSwitch: ReactNode;
  view: 'grid' | 'list';
  sort: LibrarySort;
  onSort: (next: LibrarySort) => void;
  showStatus: boolean;
  /** The "Humely" badge on each card — pointless in the Humely library itself, where every course is one. */
  showOrigin: boolean;
}) {
  const total = page?.pagination.total ?? 0;
  const [assigning, setAssigning] = useState<TrainingCardData | null>(null);
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  // The copy opens straight in the studio, where it can be renamed and edited before anything else happens.
  const duplicate = useMutation({
    mutationFn: (training: TrainingCardData) => apiFetch<{ id: string }>(`/trainings/${training.id}/duplicate`, { method: 'POST' }),
    onSuccess: (copy) => { toast.success('Copie créée en brouillon.'); router.push(`/formations/${copy.id}/edit`); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Duplication impossible'),
  });
  const onDuplicate = canCreate ? (training: TrainingCardData) => duplicate.mutate(training) : undefined;
  // Published right from the catalogue, without the studio's own review checklist — the server still re-validates
  // (a course with no content, or a question with no correct answer, comes back as a clear error toast either way),
  // this just skips the trip through the editor for a course that's already finished and only needs its status flipped.
  const publish = useMutation({
    mutationFn: (training: TrainingCardData) => apiFetch<{ status: string }>(`/trainings/${training.id}/publish`, { method: 'POST' }),
    onSuccess: () => { toast.success('Formation publiée — elle peut être assignée dès maintenant.'); void queryClient.invalidateQueries({ queryKey: ['trainings', 'library'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Publication impossible'),
  });
  const onPublish = canEdit ? (training: TrainingCardData) => publish.mutate(training) : undefined;
  // The published version and the still-open draft are both left exactly as they are (see the endpoint's own doc
  // comment) — nobody already assigned is affected, only new assignments stop being possible until it's published
  // again, which is instant since nothing needs to be redone.
  const unpublish = useMutation({
    mutationFn: (training: TrainingCardData) => apiFetch<{ status: string }>(`/trainings/${training.id}/unpublish`, { method: 'POST' }),
    onSuccess: () => { toast.success('Formation repassée en brouillon.'); void queryClient.invalidateQueries({ queryKey: ['trainings', 'library'] }); },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : 'Remise en brouillon impossible'),
  });
  const onUnpublish = canEdit ? (training: TrainingCardData) => unpublish.mutate(training) : undefined;
  // Permanent deletion of a draft that never reached learners (the server refuses anything else). Gated by its own permission.
  const { hasPermission } = useAuth();
  const removeDraft = useMutation({
    mutationFn: (training: TrainingCardData) => apiFetch(`/trainings/${training.id}/draft`, { method: 'DELETE' }),
    onSuccess: () => { toast.success('Brouillon supprimé.'); void queryClient.invalidateQueries({ queryKey: ['trainings', 'library'] }); },
    onError: (cause) => toast.error(friendlyError(cause, 'delete')),
  });
  const onDeleteDraft = hasPermission('training.delete') ? (training: TrainingCardData) => removeDraft.mutate(training) : undefined;
  return (
    <section id={id} aria-label={`${label} — résultats`} className="space-y-3">
      <div className="flex min-h-9 flex-wrap items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
        <p aria-live="polite">
          {page && total > 0 ? `${total} formation${total > 1 ? 's' : ''}${hasFilters ? ' correspondant à ces filtres' : ''}` : ''}
          {page && total > 0 && hasFilters && <> · <button type="button" onClick={onReset} className="font-semibold text-violet-700 hover:underline dark:text-violet-300">Réinitialiser les filtres</button></>}
        </p>
        {viewSwitch}
      </div>

      {isLoading ? (
        <TrainingGridSkeleton />
      ) : error ? (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
          <p>{error}</p>
          <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-10 items-center gap-2 rounded-xl border border-rose-200 bg-white dark:bg-slate-900 px-4 font-semibold text-rose-700 hover:bg-rose-100 dark:border-rose-500/30 dark:text-rose-300 dark:hover:bg-rose-500/10"><RotateCcw size={14} aria-hidden />Réessayer</button>
        </div>
      ) : !page || page.data.length === 0 ? (
        hasFilters ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">Aucune formation ne correspond à ces filtres.</p>
            <button type="button" onClick={onReset} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
          </div>
        ) : empty
      ) : (
        <div className={`space-y-2 transition-opacity motion-reduce:transition-none ${isFetching ? 'opacity-60' : ''}`}>
          {view === 'list' ? (
            <TrainingList courses={page.data} canEdit={canEdit} sort={sort} onSort={onSort} onAssign={setAssigning} onDuplicate={onDuplicate} showStatus={showStatus} />
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {page.data.map((training) => <TrainingCard key={training.id} training={training} canEdit={canEdit} showOrigin={showOrigin} onAssign={setAssigning} onDuplicate={onDuplicate} onPublish={onPublish} onUnpublish={onUnpublish} onDeleteDraft={onDeleteDraft} />)}
            </div>
          )}
          {page.pagination.totalPages > 1 && <Pagination page={page.pagination.page} pageSize={pageSize} total={total} onPageChange={onPage} />}
        </div>
      )}
      {assigning && <AssignCourseModal open onClose={() => setAssigning(null)} trainingId={assigning.id} title={assigning.title} />}
    </section>
  );
}
