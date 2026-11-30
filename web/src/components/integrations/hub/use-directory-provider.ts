'use client';

import { useCallback, useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { useAuth } from '../../../lib/auth-context';
import { useToast } from '../../../lib/toast-context';
import { tr } from '../../../lib/i18n';
import type { DirectoryConnectionData } from '../../../lib/integrations-status';
import { useDirectoryJob } from '../useMicrosoftJob';
import { DIRECTORY_PROVIDERS, directoryMessage, type DirectoryProvider } from '../directory-providers';

export type DirectoryStatus = { configured: boolean; connections: DirectoryConnectionData[] };
export type Notice = { tone: 'ok' | 'error'; text: string };

/**
 * Everything the page needs about ONE directory provider: its connections (same query keys as before, so the dialogs and the employees page stay
 * in step), what the OAuth return left in the address bar, and the actions on a connection. The routes, bodies and messages are unchanged from the
 * former per-provider card — only the screen that shows them was redesigned.
 */
export function useDirectoryProvider(provider: DirectoryProvider) {
  const info = DIRECTORY_PROVIDERS[provider];
  const { hasPermission } = useAuth();
  const canManage = hasPermission('organization.settings.manage');
  const toast = useToast();
  const queryClient = useQueryClient();
  const [syncing, setSyncing] = useState<{ connectionId: string; jobId: string | null } | null>(null);
  const [dismissed, setDismissed] = useState(false);

  // The result of the OAuth return, read once (the address bar is cleaned right after).
  const [notice] = useState<Notice | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    if (params.get(info.successParam) === 'connected') return { tone: 'ok', text: tr('L’annuaire est relié. Choisissez les collaborateurs à importer.') };
    if (params.get(info.successParam) === 'renewed') return { tone: 'ok', text: tr('L’autorisation est renouvelée : la synchronisation reprend.') };
    const failed = params.get(info.errorParam);
    return failed ? { tone: 'error', text: directoryMessage(provider, failed) } : null;
  });

  const query = useQuery<DirectoryStatus>({ queryKey: info.statusKey, queryFn: () => apiFetch(info.apiBase) });
  const refresh = useCallback(() => queryClient.invalidateQueries({ queryKey: info.statusKey }), [queryClient, info]);

  useEffect(() => {
    if (!notice) return;
    // Only this provider's parameters are removed: the other provider may still have to read its own.
    const params = new URLSearchParams(window.location.search);
    params.delete(info.successParam);
    params.delete(info.errorParam);
    const rest = params.toString();
    window.history.replaceState(null, '', `${window.location.pathname}${rest ? `?${rest}` : ''}`);
    void refresh();
  }, [notice, refresh, info]);

  const job = useDirectoryJob(provider, syncing?.jobId ?? null);
  useEffect(() => {
    if (job.data?.status === 'COMPLETED' || job.data?.status === 'FAILED') {
      void refresh();
      void queryClient.invalidateQueries({ queryKey: ['employees'] });
    }
  }, [job.data?.status, queryClient, refresh]);

  const sync = useMutation({
    mutationFn: (connectionId: string) => apiFetch<{ jobId: string }>(`${info.apiBase}/connections/${connectionId}/sync`, { method: 'POST' }),
    onMutate: (connectionId) => setSyncing({ connectionId, jobId: null }),
    onSuccess: ({ jobId }, connectionId) => setSyncing({ connectionId, jobId }),
    onError: (cause) => { setSyncing(null); toast.error(cause instanceof Error ? cause.message : tr('Synchronisation impossible')); },
  });

  const disconnect = useMutation({
    mutationFn: (connectionId: string) => apiFetch(`${info.apiBase}/connections/${connectionId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast.success(provider === 'google' ? tr('Annuaire déconnecté et autorisation retirée chez Google. Les collaborateurs déjà importés restent dans Humely.') : tr('Annuaire déconnecté. Les collaborateurs déjà importés restent dans Humely.'));
      void refresh();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Déconnexion impossible')),
  });

  const autoSync = useMutation({
    mutationFn: ({ connectionId, enabled, intervalHours }: { connectionId: string; enabled: boolean; intervalHours?: number }) =>
      apiFetch(`${info.apiBase}/connections/${connectionId}/auto-sync`, { method: 'PATCH', body: JSON.stringify({ enabled, ...(intervalHours ? { intervalHours } : {}) }) }),
    onSuccess: (_data, { enabled }) => {
      toast.success(enabled ? tr('Synchronisation automatique enregistrée.') : tr('Synchronisation automatique désactivée. Utilisez « Synchroniser maintenant » pour mettre à jour à la main.'));
      void refresh();
    },
    onError: (cause) => toast.error(cause instanceof Error ? cause.message : tr('Réglage impossible')),
  });

  // A job id without its first answer yet counts as running: the button must not come back for a moment between the two.
  const jobRunning = Boolean(syncing?.jobId) && (!job.data || job.data.status === 'QUEUED' || job.data.status === 'RUNNING');
  /** True while THIS connection's sync has been asked for and is not finished: the button of another connection stays available. */
  const isSyncing = (connectionId: string) => syncing?.connectionId === connectionId && (sync.isPending || jobRunning);

  return {
    provider,
    info,
    canManage,
    status: query.data,
    connections: query.data?.connections ?? [],
    isLoading: query.isLoading,
    isError: query.isError,
    refetch: query.refetch,
    notice: dismissed ? null : notice,
    dismissNotice: () => setDismissed(true),
    sync,
    disconnect,
    autoSync,
    isSyncing,
    /** The outcome of the last sync started from this page, for the connection it concerns. */
    lastJob: syncing?.jobId && job.data ? { connectionId: syncing.connectionId, job: job.data } : null,
  };
}

export type DirectoryProviderState = ReturnType<typeof useDirectoryProvider>;
