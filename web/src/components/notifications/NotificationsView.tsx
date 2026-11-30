'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Archive, CheckCheck, Loader2 } from 'lucide-react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useT } from '../../lib/i18n';
import { DAY_GROUP_LABEL, groupByDay, isUnread, safeLink, TYPE_PLURAL_LABEL, type ListFilter, type Notification, type NotificationList, type NotificationType } from '../../lib/notifications';
import { effectiveQuery, hasFilters, lastPage, parseView, viewQuery, type NotificationsView as View } from '../../lib/notifications-view';
import { Modal } from '../ui/Modal';
import { NotificationRow } from './NotificationRow';
import { NotificationsFilters } from './NotificationsFilters';
import { NotificationsPagination } from './NotificationsPagination';
import { NotificationsEmpty, NotificationsError, NotificationsSkeleton } from './NotificationsStates';
import { useNotificationActions } from './use-notification-actions';
import { useNow } from './use-now';

const focusRing = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-400';

/**
 * The notifications page: the whole inbox, one server page at a time. What is shown (status, type, search, page, page size) lives in the address,
 * so a view can be linked to and the back button works. Every figure — the tabs, the types, the bulk actions — is counted by the server over the whole
 * inbox, never over the rows loaded.
 */
export function NotificationsView() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const actions = useNotificationActions();
  const view = useMemo(() => parseView(params), [params]);
  const panelId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const now = useNow();
  const [confirmArchive, setConfirmArchive] = useState(false);

  // The search box holds what is typed; the address follows a moment later, and the box follows the address when it changes from elsewhere (back button, reset).
  const [search, setSearch] = useState(view.q);
  const [seenQuery, setSeenQuery] = useState(view.q);
  if (view.q !== seenQuery) { setSeenQuery(view.q); setSearch(view.q); }

  const go = useCallback((change: Partial<View>) => {
    router.replace(`${pathname}${viewQuery({ ...view, ...change })}`, { scroll: false });
  }, [router, pathname, view]);

  useEffect(() => {
    const clean = search.replace(/\s+/g, ' ').trim();
    if (clean === view.q) return;
    const timer = window.setTimeout(() => go({ q: clean, page: 1 }), 300);
    return () => window.clearTimeout(timer);
  }, [search, view.q, go]);

  const q = effectiveQuery(view.q);
  const { data, isLoading, isError, isFetching, isPlaceholderData, refetch } = useQuery<NotificationList>({
    queryKey: ['notifications', 'list', view.status, view.type, q, view.page, view.size],
    queryFn: () => apiFetch(`/notifications?page=${view.page}&limit=${view.size}&filter=${view.status}${view.type ? `&type=${view.type}` : ''}${q ? `&q=${encodeURIComponent(q)}` : ''}`),
    refetchInterval: 30_000,
    placeholderData: keepPreviousData,
  });

  // The results shrank under the page being looked at (the last item of the last page was handled): go to the last page that exists.
  const total = data?.total ?? 0;
  const pages = lastPage(total, view.size);
  useEffect(() => {
    if (data && !isPlaceholderData && data.total > 0 && view.page > pages) router.replace(`${pathname}${viewQuery({ ...view, page: pages })}`, { scroll: false });
  }, [data, isPlaceholderData, pages, view, router, pathname]);

  const items = data?.items ?? [];
  const totals = data?.totals;
  const readOpen = totals ? totals.open - totals.unread : 0;
  const filtered = hasFilters(view);
  const reset = () => { setSearch(''); go({ type: '', q: '', page: 1 }); };
  const groups = groupByDay(items, now);

  function handleOpen(notification: Notification) {
    if (isUnread(notification) && !notification.archivedAt) actions.markRead.mutate(notification.id);
    const target = safeLink(notification.link);
    if (target) router.push(target);
  }
  const rowProps = {
    onOpen: handleOpen,
    onToggleRead: (n: Notification) => (isUnread(n) ? actions.markRead.mutate(n.id) : actions.markUnread.mutate(n.id)),
    onArchiveOrRestore: (n: Notification) => (n.archivedAt ? actions.restore.mutate(n.id) : actions.archive.mutate(n.id)),
    now,
  };

  function changePage(page: number) {
    go({ page });
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    listRef.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' });
  }

  const staleView = isFetching && isPlaceholderData;
  const summary = filtered && data ? [
    t('{count} {count, plural, one {résultat} other {résultats}}', { count: total }),
    view.type ? t(TYPE_PLURAL_LABEL[view.type as NotificationType]) : null,
    q ? `« ${q} »` : null,
  ].filter(Boolean).join(' · ') : null;

  return (
    <div className="mx-auto max-w-4xl pb-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{t('Notifications')}</h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{t('Retrouvez et gérez les événements importants de votre espace.')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => actions.markAllRead.mutate()}
            disabled={!totals || totals.unread === 0 || actions.markAllRead.isPending}
            title={totals && totals.unread === 0 ? t('Aucune notification non lue') : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-white dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 dark:disabled:text-slate-500 ${focusRing}`}
          >
            {actions.markAllRead.isPending ? <Loader2 size={15} aria-hidden className="animate-spin motion-reduce:animate-none" /> : <CheckCheck size={15} aria-hidden />}
            {t('Tout marquer comme lu')}
          </button>
          <button
            type="button"
            onClick={() => setConfirmArchive(true)}
            disabled={!totals || readOpen === 0 || actions.archiveRead.isPending}
            title={totals && readOpen === 0 ? t('Aucune notification lue à traiter') : undefined}
            className={`inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-slate-600 max-sm:px-0 max-sm:hover:bg-transparent max-sm:hover:underline hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:text-slate-400 disabled:hover:bg-transparent dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:disabled:text-slate-500 ${focusRing}`}
          >
            <Archive size={15} aria-hidden />
            {t('Archiver les lues')}
          </button>
        </div>
      </header>

      <div className="mt-6">
        <NotificationsFilters
          status={view.status}
          type={view.type}
          search={search}
          counts={data?.counts}
          types={data?.types}
          onStatus={(status: ListFilter) => go({ status, page: 1 })}
          onType={(type) => go({ type, page: 1 })}
          onSearch={setSearch}
          panelId={panelId}
        />
      </div>

      <div className="mt-2 flex min-h-5 items-center justify-between gap-3 text-sm">
        {summary ? (
          <>
            <p className="text-slate-600 dark:text-slate-400">{summary}</p>
            <button type="button" onClick={reset} className={`shrink-0 rounded-md font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Réinitialiser')}</button>
          </>
        ) : null}
      </div>
      <p role="status" aria-live="polite" className="sr-only">{data && !staleView ? t('{count} {count, plural, one {notification affichée} other {notifications affichées}} sur {total}', { count: items.length, total }) : ''}</p>

      <div ref={listRef} id={panelId} role="tabpanel" aria-labelledby={`${panelId}-tab-${view.status}`} aria-busy={staleView} className="mt-1.5 scroll-mt-24">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          {isLoading && !data && <NotificationsSkeleton />}
          {isError && !data && <NotificationsError onRetry={() => void refetch()} />}
          {data && items.length === 0 && <NotificationsEmpty status={view.status} filtered={filtered} totals={totals} onReset={reset} onShow={(status) => go({ status, page: 1 })} />}
          {data && items.length > 0 && (
            <div className={`transition-opacity duration-150 motion-reduce:transition-none ${staleView ? 'opacity-60' : ''}`}>
              <h2 className="sr-only">{t('Liste des notifications')}</h2>
              {groups.length > 1 ? groups.map((group) => (
                <section key={group.key} aria-labelledby={`${panelId}-${group.key}`}>
                  <h3 id={`${panelId}-${group.key}`} className="border-b border-slate-100 bg-slate-50 px-5 py-2 text-xs font-semibold text-slate-600 first:border-t-0 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-300">{t(DAY_GROUP_LABEL[group.key])}</h3>
                  <ul>{group.items.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
                </section>
              )) : (
                <section aria-labelledby={`${panelId}-all`}>
                  <h3 id={`${panelId}-all`} className="sr-only">{t(DAY_GROUP_LABEL[groups[0].key])}</h3>
                  <ul>{items.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
                </section>
              )}
            </div>
          )}
        </div>
        {isError && data && <p role="alert" className="mt-3 text-center text-sm text-slate-600 dark:text-slate-400">{t('Actualisation impossible pour le moment.')} <button type="button" onClick={() => void refetch()} className="font-semibold text-violet-700 underline dark:text-violet-300">{t('Réessayer')}</button></p>}
      </div>

      {data && (
        <div className="mt-5">
          <NotificationsPagination page={Math.min(view.page, pages)} size={view.size} total={total} onPage={changePage} onSize={(size) => go({ size, page: 1 })} />
        </div>
      )}

      <Modal
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        title={t('Archiver les notifications lues ?')}
        description={t('{count} {count, plural, one {notification lue passera} other {notifications lues passeront}} dans l’onglet Traitées. Les {unread} non lues restent dans votre boîte.', { count: readOpen, unread: totals?.unread ?? 0 })}
        footer={(
          <>
            <button type="button" onClick={() => setConfirmArchive(false)} className={`min-h-10 rounded-lg border border-slate-200 px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800 ${focusRing}`}>{t('Annuler')}</button>
            <button
              type="button"
              onClick={() => actions.archiveRead.mutate(undefined, { onSettled: () => setConfirmArchive(false) })}
              disabled={actions.archiveRead.isPending}
              className={`min-h-10 rounded-lg bg-slate-950 px-3.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60 dark:bg-violet-600 dark:hover:bg-violet-500 ${focusRing}`}
            >
              {t('Archiver {count} {count, plural, one {notification} other {notifications}}', { count: readOpen })}
            </button>
          </>
        )}
      >
        <p className="text-sm leading-6 text-slate-600 dark:text-slate-400">{t('Une notification traitée est conservée un mois, puis supprimée. Vous pouvez la remettre dans la boîte tant qu’elle est conservée.')}</p>
      </Modal>
    </div>
  );
}

