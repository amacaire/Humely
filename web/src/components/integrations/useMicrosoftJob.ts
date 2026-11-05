'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';

export type MicrosoftJobCounts = Partial<Record<'fetched' | 'created' | 'updated' | 'linked' | 'deactivated' | 'skipped' | 'missing' | 'errors' | 'held', number>>;
export type MicrosoftJob = { id: string; kind: 'SYNC' | 'IMPORT'; status: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED'; counts: MicrosoftJobCounts; errorCode: string | null };

/** Polls a directory job until it finishes. Polling stops by itself on COMPLETED or FAILED. */
export function useMicrosoftJob(jobId: string | null) {
  return useQuery<MicrosoftJob>({
    queryKey: ['microsoft-job', jobId],
    queryFn: () => apiFetch(`/integrations/microsoft/jobs/${jobId}`),
    enabled: Boolean(jobId),
    refetchInterval: (query) => (query.state.data && (query.state.data.status === 'COMPLETED' || query.state.data.status === 'FAILED') ? false : 2000),
  });
}

/** Business message for a finished job, without any technical detail. */
export function jobSummary(job: MicrosoftJob): string {
  const c = job.counts;
  const base = `${c.created ?? 0} créé${(c.created ?? 0) > 1 ? 's' : ''} · ${c.linked ?? 0} relié${(c.linked ?? 0) > 1 ? 's' : ''} · ${c.updated ?? 0} mis à jour · ${c.skipped ?? 0} ignoré${(c.skipped ?? 0) > 1 ? 's' : ''} · ${c.errors ?? 0} erreur${(c.errors ?? 0) > 1 ? 's' : ''}`;
  // Departures only when there are some: deactivated (disabled or deleted in the directory) and, separately, held back for safety.
  const departures = (c.deactivated ?? 0) > 0 ? ` · ${c.deactivated} désactivé${(c.deactivated ?? 0) > 1 ? 's' : ''} (départs)` : '';
  const held = (c.held ?? 0) > 0 ? ` · ${c.held} départ${(c.held ?? 0) > 1 ? 's' : ''} non appliqué${(c.held ?? 0) > 1 ? 's' : ''} par précaution` : '';
  return base + departures + held;
}
