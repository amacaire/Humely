'use client';

import { useEffect } from 'react';
import { useMutation, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useToast } from '../../lib/toast-context';
import { tr } from '../../lib/i18n';
import type { Notification, NotificationList, NotificationPanel, UnreadCount } from '../../lib/notifications';

const CHANNEL = 'humely-notifications';
const ROOT = ['notifications'] as const;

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
    channel.onmessage = () => { void queryClient.invalidateQueries({ queryKey: ROOT }); };
    return () => channel.close();
  }, [queryClient]);
}

/* ─── Optimistic reading state ──────────────────────────────────────────────────────────────────────────────────────── */
// Reading is idempotent and cheap: the panel, the page and the bell's badge show the result at once, then the server's answer replaces it
// (every action settles with a refetch, so a failed one is put back by the next read and says so in a toast). Archiving is not shown
// ahead: a row that vanishes before the server agrees is worse than a row that waits a moment.

type PanelCache = NotificationPanel | undefined;
type ListCache = NotificationList | undefined;

function mapRows(queryClient: QueryClient, change: (n: Notification) => Notification) {
  queryClient.setQueriesData<PanelCache>({ queryKey: [...ROOT, 'panel'] }, (panel) => panel && { ...panel, todo: panel.todo.map(change), recent: panel.recent.map(change) });
  queryClient.setQueriesData<ListCache>({ queryKey: [...ROOT, 'list'] }, (list) => list && { ...list, items: list.items.map(change) });
}

function known(queryClient: QueryClient, id: string): Notification | undefined {
  const panels = queryClient.getQueriesData<PanelCache>({ queryKey: [...ROOT, 'panel'] });
  const lists = queryClient.getQueriesData<ListCache>({ queryKey: [...ROOT, 'list'] });
  for (const [, panel] of panels) { const hit = [...(panel?.todo ?? []), ...(panel?.recent ?? [])].find((n) => n.id === id); if (hit) return hit; }
  for (const [, list] of lists) { const hit = list?.items.find((n) => n.id === id); if (hit) return hit; }
  return undefined;
}

function shiftBadge(queryClient: QueryClient, by: number, critical: number) {
  queryClient.setQueryData<UnreadCount | undefined>([...ROOT, 'unread-count'], (current) => current && { ...current, count: Math.max(0, current.count + by), critical: Math.max(0, current.critical + critical) });
}

/** Everything a person can do to their notifications. Each action refreshes every notification view, here and in the other tabs, and says so when it fails. */
export function useNotificationActions() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const settled = () => { void queryClient.invalidateQueries({ queryKey: ROOT }); broadcastChange(); };
  const failed = (cause: unknown) => toast.error(cause instanceof Error ? cause.message : tr('Action impossible'));
  const post = (path: string) => apiFetch(path, { method: 'POST' });
  const options = { onSettled: settled, onError: failed };

  const markRead = useMutation({
    mutationFn: (id: string) => post(`/notifications/${id}/read`),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ROOT });
      const before = known(queryClient, id);
      if (!before || before.readAt) return;
      mapRows(queryClient, (n) => (n.id === id ? { ...n, readAt: new Date().toISOString() } : n));
      if (!before.archivedAt) shiftBadge(queryClient, -1, before.severity === 'CRITICAL' ? -1 : 0);
    },
    ...options,
  });
  const markUnread = useMutation({
    mutationFn: (id: string) => post(`/notifications/${id}/unread`),
    onMutate: async (id: string) => {
      await queryClient.cancelQueries({ queryKey: ROOT });
      const before = known(queryClient, id);
      if (!before || !before.readAt) return;
      mapRows(queryClient, (n) => (n.id === id ? { ...n, readAt: null } : n));
      if (!before.archivedAt) shiftBadge(queryClient, 1, before.severity === 'CRITICAL' ? 1 : 0);
    },
    ...options,
  });
  // Reading is shown by the row itself; what takes a notification out of sight, or acts on many, says so — and a single archive can be taken back.
  const restore = useMutation({ mutationFn: (id: string) => post(`/notifications/${id}/restore`), onSuccess: () => toast.success(tr('Notification remise dans la boîte.')), ...options });
  const archive = useMutation({
    mutationFn: (id: string) => post(`/notifications/${id}/archive`),
    onSuccess: (_result, id) => toast.success(tr('Notification traitée.'), { label: tr('Annuler'), onClick: () => restore.mutate(id) }),
    ...options,
  });
  const markAllRead = useMutation({
    mutationFn: () => apiFetch<{ updated: number }>('/notifications/read-all', { method: 'POST' }),
    onSuccess: (result) => toast.success(result.updated > 0 ? tr('{count} {count, plural, one {notification marquée comme lue} other {notifications marquées comme lues}}.', { count: result.updated }) : tr('Tout était déjà lu.')),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: ROOT });
      const now = new Date().toISOString();
      mapRows(queryClient, (n) => (n.readAt || n.archivedAt ? n : { ...n, readAt: now }));
      // This organisation's badge goes to zero; the others are not touched by "read all" and keep their own counts.
      queryClient.setQueryData<UnreadCount | undefined>([...ROOT, 'unread-count'], (current) => current && { ...current, count: 0, critical: 0 });
    },
    ...options,
  });
  const archiveRead = useMutation({
    mutationFn: () => apiFetch<{ updated: number }>('/notifications/archive-read', { method: 'POST' }),
    onSuccess: (result) => toast.success(result.updated > 0 ? tr('{count} {count, plural, one {notification traitée} other {notifications traitées}}.', { count: result.updated }) : tr('Aucune notification lue à traiter.')),
    ...options,
  });
  const busy = [markRead, markUnread, archive, restore, markAllRead, archiveRead].some((m) => m.isPending);

  return { markRead, markUnread, archive, restore, markAllRead, archiveRead, busy };
}
