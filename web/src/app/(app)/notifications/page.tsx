"use client";

import { useRouter } from 'next/navigation';
import { Archive, CheckCheck } from 'lucide-react';
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../lib/api';
import { isUnread, safeLink, TYPE_LABEL, type ListFilter, type Notification, type NotificationList, type NotificationType } from '../../../lib/notifications';
import { Pagination } from '../../../components/ui/Pagination';
import { NotificationRow } from '../../../components/notifications/NotificationRow';
import { useNotificationActions } from '../../../components/notifications/use-notification-actions';

const FILTERS: Array<{ id: ListFilter; label: string }> = [
  { id: 'open', label: 'Toutes' },
  { id: 'unread', label: 'Non lues' },
  { id: 'archived', label: 'Traitées' },
];
const EMPTY: Record<ListFilter, string> = {
  open: 'Aucune notification pour le moment. Les échecs, les décisions à prendre et les rapports prêts apparaîtront ici.',
  unread: 'Tout est lu.',
  archived: 'Aucune notification traitée. Une notification traitée est conservée un mois, puis supprimée.',
};

const buttonClass = 'inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800';

export default function NotificationsPage() {
  const router = useRouter();
  const actions = useNotificationActions();
  const [filter, setFilter] = useState<ListFilter>('open');
  const [type, setType] = useState<NotificationType | ''>('');
  const [page, setPage] = useState(1);
  const pageSize = 25;

  const { data, isLoading, isError, refetch } = useQuery<NotificationList>({
    queryKey: ['notifications', 'list', filter, type, page],
    queryFn: () => apiFetch(`/notifications?page=${page}&limit=${pageSize}&filter=${filter}${type ? `&type=${type}` : ''}`),
    refetchInterval: 30_000,
  });

  const items = data?.items ?? [];
  const hasUnread = items.some(isUnread);
  const hasRead = items.some((n) => !isUnread(n));

  function handleOpen(notification: Notification) {
    if (isUnread(notification)) actions.markRead.mutate(notification.id);
    const target = safeLink(notification.link);
    if (target) router.push(target);
  }
  const rowProps = {
    onOpen: handleOpen,
    onToggleRead: (n: Notification) => (isUnread(n) ? actions.markRead.mutate(n.id) : actions.markUnread.mutate(n.id)),
    onArchiveOrRestore: (n: Notification) => (n.archivedAt ? actions.restore.mutate(n.id) : actions.archive.mutate(n.id)),
    busy: actions.busy,
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Notifications</h2>
        {filter !== 'archived' && (
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => actions.markAllRead.mutate()} disabled={actions.busy || !hasUnread} className={buttonClass}><CheckCheck size={14} aria-hidden />Tout marquer comme lu</button>
            <button type="button" onClick={() => actions.archiveRead.mutate()} disabled={actions.busy || !hasRead} className={buttonClass}><Archive size={14} aria-hidden />Archiver les lues</button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Afficher" className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => { setFilter(f.id); setPage(1); }} className={`min-h-9 rounded-lg px-3.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${filter === f.id ? 'bg-slate-950 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800'}`}>{f.label}</button>
          ))}
        </div>
        <label className="flex items-center gap-2 text-xs font-medium text-slate-600 dark:text-slate-300">
          Type
          <select value={type} onChange={(e) => { setType(e.target.value as NotificationType | ''); setPage(1); }} className="min-h-10 rounded-xl border border-slate-200 bg-white px-3 text-xs text-slate-800 outline-none focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100">
            <option value="">Tous les types</option>
            {(Object.keys(TYPE_LABEL) as NotificationType[]).filter((t) => t !== 'CAMPAIGN_COMPLETED').map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </label>
      </div>

      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        {isLoading && <p role="status" className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">Chargement…</p>}
        {isError && <p role="alert" className="px-4 py-10 text-center text-sm text-slate-600 dark:text-slate-300">Impossible de charger les notifications. <button type="button" onClick={() => void refetch()} className="font-semibold text-violet-700 underline dark:text-violet-300">Réessayer</button></p>}
        {!isLoading && !isError && items.length === 0 && <p className="px-4 py-10 text-center text-sm text-slate-500 dark:text-slate-400">{EMPTY[filter]}</p>}
        {items.length > 0 && <ul className="divide-y divide-slate-100 dark:divide-slate-800">{items.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>}
        {data && data.total > pageSize && <div className="border-t border-slate-100 dark:border-slate-800"><Pagination page={page} pageSize={pageSize} total={data.total} onPageChange={setPage} /></div>}
      </div>
    </div>
  );
}
