"use client";

import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch, HttpError } from '../../lib/api';
import { friendlyError, type TrainingDetail } from '../../lib/training';
import type { CourseDocument } from '../../lib/course-content';
import { AccessDenied } from '../training/AccessDenied';
import { ORG_SCOPE, type TrainingScopeConfig } from '../../lib/training-scope';
import type { ContentResponse } from './Studio';

// `@dnd-kit` (used by the outline's section reordering) generates ids that aren't SSR-safe — the exact same issue already
// fixed for the template block editor. See components/course-studio/Studio.tsx.
const Studio = dynamic(() => import('./Studio').then((m) => m.Studio), {
  ssr: false,
  loading: () => <div role="status" aria-label="Chargement du studio" className="mx-auto max-w-[1600px]"><div className="h-[70vh] animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>,
});

/** The studio page for either catalogue. `allowed` is the caller's permission check (a tenant permission, or Humely staff). */
export function StudioPage({ scope = ORG_SCOPE, allowed }: { scope?: TrainingScopeConfig; allowed: boolean }) {
  const { trainingId } = useParams<{ trainingId: string }>();
  const canManage = allowed;
  const retryOnce = (count: number, cause: unknown) => !(cause instanceof HttpError && cause.status < 500) && count < 1;

  const trainingQuery = useQuery<TrainingDetail>({ queryKey: [scope.queryRoot, 'detail', trainingId], queryFn: () => apiFetch(`${scope.apiBase}/${trainingId}`), enabled: canManage, retry: retryOnce });
  const contentQuery = useQuery<ContentResponse & { content: CourseDocument }>({ queryKey: [scope.queryRoot, 'content', trainingId], queryFn: () => apiFetch(`${scope.apiBase}/${trainingId}/content`), enabled: canManage, retry: retryOnce });

  if (!canManage) return <AccessDenied message={scope.editDeniedMessage} />;
  if (trainingQuery.isLoading || contentQuery.isLoading) return <div role="status" aria-label="Chargement" className="mx-auto max-w-[1600px]"><div className="h-[70vh] animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-800 motion-reduce:animate-none" /></div>;

  const error = trainingQuery.error ?? contentQuery.error;
  if (error || !trainingQuery.data || !contentQuery.data) {
    return (
      <div role="alert" className="mx-auto max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center">
        <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Formation introuvable</h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{friendlyError(error)}</p>
      </div>
    );
  }
  if (!trainingQuery.data.canEdit) return <AccessDenied message="Cette formation est fournie par Humely : elle ne peut pas être modifiée." />;

  return <Studio key={trainingId} training={trainingQuery.data} initial={contentQuery.data} scope={scope} />;
}
