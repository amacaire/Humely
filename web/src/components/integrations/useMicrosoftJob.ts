'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { tr } from '../../lib/i18n';
import { DIRECTORY_PROVIDERS, type DirectoryProvider } from './directory-providers';

export type MicrosoftJobCounts = Partial<Record<'fetched' | 'created' | 'updated' | 'linked' | 'deactivated' | 'skipped' | 'missing' | 'errors' | 'held', number>>;
export type MicrosoftJob = { id: string; kind: 'SYNC' | 'IMPORT'; status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'; counts: MicrosoftJobCounts; errorCode: string | null };
export type DirectoryJob = MicrosoftJob;

/** Polls a directory job (Microsoft or Google) until it finishes. Polling stops by itself on COMPLETED or FAILED. */
export function useDirectoryJob(provider: DirectoryProvider, jobId: string | null) {
  const info = DIRECTORY_PROVIDERS[provider];
  return useQuery<DirectoryJob>({
    queryKey: [info.jobKey, jobId],
    queryFn: () => apiFetch(`${info.apiBase}/jobs/${jobId}`),
    enabled: Boolean(jobId),
    refetchInterval: (query) => (query.state.data && (query.state.data.status === 'COMPLETED' || query.state.data.status === 'FAILED') ? false : 2000),
  });
}

/** Microsoft directory job (kept for the existing call sites). */
export function useMicrosoftJob(jobId: string | null) {
  return useDirectoryJob('microsoft', jobId);
}

/** Business message for a finished job, without any technical detail. */
export function jobSummary(job: MicrosoftJob): string {
  const c = job.counts;
  const base = [
    tr('{count, plural, one {# créé} other {# créés}}', { count: c.created ?? 0 }),
    tr('{count, plural, one {# relié} other {# reliés}}', { count: c.linked ?? 0 }),
    tr('{count, plural, one {# mis à jour} other {# mis à jour}}', { count: c.updated ?? 0 }),
    tr('{count, plural, one {# ignoré} other {# ignorés}}', { count: c.skipped ?? 0 }),
    tr('{count, plural, one {# erreur} other {# erreurs}}', { count: c.errors ?? 0 }),
  ].join(' · ');
  // Departures only when there are some: deactivated (disabled or deleted in the directory) and, separately, held back for safety.
  const departures = (c.deactivated ?? 0) > 0 ? ` · ${tr('{count, plural, one {# désactivé (départs)} other {# désactivés (départs)}}', { count: c.deactivated ?? 0 })}` : '';
  const held = (c.held ?? 0) > 0 ? ` · ${tr('{count, plural, one {# départ non appliqué par précaution} other {# départs non appliqués par précaution}}', { count: c.held ?? 0 })}` : '';
  return base + departures + held;
}
