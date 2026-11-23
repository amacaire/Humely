"use client";

import { useState } from 'react';
import { useQueries } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import type { StaleAssignment } from '../../lib/course-learning';
import { DEFAULT_STALE_DAYS, STALE_THRESHOLDS, type StaleThreshold } from '../../lib/training-report-model';

/**
 * The follow-up list at its three thresholds. All three are asked for (they are three short lists) so the selector can say how many people each threshold holds, and so the
 * overview's figure — always the default 14 days — never depends on which one is selected below. `days` is the selected threshold; `rows` its list.
 */
export function useFollowUps(enabled: boolean) {
  const [days, setDays] = useState<StaleThreshold>(DEFAULT_STALE_DAYS);
  const queries = useQueries({
    queries: STALE_THRESHOLDS.map((threshold) => ({
      queryKey: ['training-reports', 'stale', threshold],
      queryFn: () => apiFetch<StaleAssignment[]>(`/training-reports/stale?days=${threshold}`),
      enabled,
    })),
  });
  const of = (threshold: StaleThreshold) => queries[STALE_THRESHOLDS.indexOf(threshold)];
  const selected = of(days);
  return {
    days,
    setDays,
    rows: selected.data ?? [],
    isLoading: selected.isLoading,
    isError: selected.isError,
    refetch: () => void selected.refetch(),
    /** The list at each threshold, `undefined` while it loads. */
    at: (threshold: StaleThreshold): StaleAssignment[] | undefined => of(threshold).data,
    /** The default-threshold list, for the overview. */
    overview: { rows: of(DEFAULT_STALE_DAYS).data, isError: of(DEFAULT_STALE_DAYS).isError },
  };
}
export type FollowUps = ReturnType<typeof useFollowUps>;
