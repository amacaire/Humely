'use client';

import { useEffect } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { tr } from '../../lib/i18n';

const CHANNEL = 'humely-notifications';

/** Tells the other tabs of the same browser that something changed, so that their badge and list are right at once, not at the next poll. */
function broadcastChange() {
  try {
    const channel = new BroadcastChannel(CHANNEL);
    channel.postMessage('changed');
    channel.close();
  } catch { /* no BroadcastChannel (old browser, private mode): the other tabs catch up at their next poll */ }
}

/** Listens for changes made in another tab. Mounted once, by the bell. */
export function useNotificationsSync() {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => { void queryClient.invalidateQueries({ queryKey: ['notifications'] }); };
    return () => channel.close();
  }, [queryClient]);
}

/** Everything a person can do to their notifications. Each action refreshes every notification view, here and in the other tabs, and says so when it fails. */
export function useNotificationActions() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settled = () => { void queryClient.invalidateQueries({ queryKey: ['notifications'] }); broadcastChange(); };
  const failed = (cause: unknown) => toast.error(cause instanceof Error ? cause.message : tr('Action impossible'));
  const post = (path: string) => apiFetch(path, { method: 'POST' });
  const options = { onSettled: settled, onError: failed };

  const markRead = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/read`), ...options });
  const markUnread = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/unread`), ...options });
  const archive = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/archive`), ...options });
  const restore = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/restore`), ...options });
  const markAllRead = useMutation({ mutationFn: () => post('/notifications/read-all'), ...options });
  const archiveRead = useMutation({ mutationFn: () => post('/notifications/archive-read'), ...options });
  const busy = [markRead, markUnread, archive, restore, markAllRead, archiveRead].some((m) => m.isPending);

  return { markRead, markUnread, archive, restore, markAllRead, archiveRead, busy };
}
