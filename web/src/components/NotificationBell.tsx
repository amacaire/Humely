"use client";

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Bell, BellRing, CheckCheck, Settings } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { useT } from '../lib/i18n';
import { badgeText, bellLabel, isUnread, safeLink, type Notification, type NotificationPanel, type UnreadCount } from '../lib/notifications';
import { NotificationRow } from './notifications/NotificationRow';
import { useNotificationActions, useNotificationsSync } from './notifications/use-notification-actions';

/** The bell of the top bar: how many notifications wait, and — opened — what needs handling first, then the latest information. */
export function NotificationBell() {
  const t = useT();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const router = useRouter();
  const { switchOrganization } = useAuth();
  const actions = useNotificationActions();
  useNotificationsSync();

  // Closes on a click outside and on Escape (focus goes back to the bell); opening moves the focus into the panel, so a keyboard user lands in it.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    const onPointer = (event: PointerEvent) => { if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onPointer); document.removeEventListener('keydown', onKey); };
  }, [open]);

  // The badge is polled (a tab in the background stops, and catches up when it is shown again).
  const { data: unread } = useQuery<UnreadCount>({ queryKey: ['notifications', 'unread-count'], queryFn: () => apiFetch('/notifications/unread-count'), refetchInterval: 30_000, refetchOnWindowFocus: true });
  // The panel is refreshed while it is open, so that what arrives is seen without closing it.
  const { data: panel, isLoading, isError, refetch } = useQuery<NotificationPanel>({ queryKey: ['notifications', 'panel'], queryFn: () => apiFetch('/notifications/panel'), enabled: open, refetchInterval: open ? 30_000 : false });

  const count = unread?.count ?? 0;
  const critical = unread?.critical ?? 0;
  const others = unread?.others ?? [];
  const empty = panel && panel.todo.length === 0 && panel.recent.length === 0;

  function handleOpen(notification: Notification) {
    if (isUnread(notification)) actions.markRead.mutate(notification.id);
    setOpen(false);
    const target = safeLink(notification.link);
    if (target) router.push(target);
  }
  const rowProps = {
    onOpen: handleOpen,
    onToggleRead: (n: Notification) => (isUnread(n) ? actions.markRead.mutate(n.id) : actions.markUnread.mutate(n.id)),
    onArchiveOrRestore: (n: Notification) => (n.archivedAt ? actions.restore.mutate(n.id) : actions.archive.mutate(n.id)),
    busy: actions.busy,
  };

  async function goToOrganization(organizationId: string) {
    setOpen(false);
    const next = await switchOrganization(organizationId);
    if (next) router.push('/notifications');
  }

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={bellLabel(count, critical)}
        className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 text-slate-500 outline-none transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-700 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
      >
        {critical > 0 ? <BellRing size={17} aria-hidden /> : <Bell size={17} aria-hidden />}
        {count > 0 && (
          <span aria-hidden className={`absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white ${critical > 0 ? 'bg-rose-600' : 'bg-violet-600'}`}>{badgeText(count)}</span>
        )}
      </button>
      {/* Said when the count changes while the page is open (the button's own name is read when it is focused). */}
      <span className="sr-only" role="status" aria-live="polite">{count > 0 ? t('{count} {count, plural, one {notification non lue} other {notifications non lues}}', { count }) : ''}</span>

      {open && (
        <div
          ref={panelRef}
          id={panelId}
          role="dialog"
          aria-label={t('Notifications')}
          tabIndex={-1}
          // A phone has no room for a 400 px panel hanging from the bell: it spans the screen under the top bar.
          className="fixed inset-x-2 top-[76px] z-40 flex max-h-[calc(100dvh-92px)] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl shadow-slate-900/10 outline-none sm:absolute sm:inset-x-auto sm:right-0 sm:top-[calc(100%+8px)] sm:w-[400px] dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/30"
        >
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <h3 className="text-sm font-bold text-slate-950 dark:text-white">{t('Notifications')}</h3>
            <div className="flex items-center gap-1">
              {count > 0 && (
                <button type="button" onClick={() => actions.markAllRead.mutate()} disabled={actions.busy} className="inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-violet-700 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 dark:text-violet-300 dark:hover:bg-violet-500/10"><CheckCheck size={14} aria-hidden />{t('Tout marquer comme lu')}</button>
              )}
              <Link href="/settings/account/notifications" onClick={() => setOpen(false)} aria-label={t('Préférences de notification')} title={t('Préférences de notification')} className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none hover:bg-slate-100 hover:text-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"><Settings size={16} aria-hidden /></Link>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            {isLoading && <p role="status" className="px-4 py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t('Chargement…')}</p>}
            {isError && (
              <p role="alert" className="px-4 py-8 text-center text-sm text-slate-600 dark:text-slate-300">{t('Impossible de charger les notifications.')} <button type="button" onClick={() => void refetch()} className="font-semibold text-violet-700 underline dark:text-violet-300">{t('Réessayer')}</button></p>
            )}
            {empty && (
              <div className="px-4 py-10 text-center">
                <span aria-hidden className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300"><CheckCheck size={20} /></span>
                <p className="mt-3 text-sm font-semibold text-slate-900 dark:text-slate-100">{t('Rien à traiter')}</p>
                <p className="mx-auto mt-1 max-w-[260px] text-[13px] leading-5 text-slate-500 dark:text-slate-400">{t('Les échecs, les décisions à prendre et les rapports prêts apparaîtront ici.')}</p>
              </div>
            )}
            {panel && panel.todo.length > 0 && (
              <section aria-labelledby={`${panelId}-todo`}>
                <h4 id={`${panelId}-todo`} className="sticky top-0 z-10 flex items-center justify-between bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('À traiter')}<span className="tabular-nums">{panel.todoTotal}</span></h4>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">{panel.todo.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
              </section>
            )}
            {panel && panel.recent.length > 0 && (
              <section aria-labelledby={`${panelId}-recent`}>
                <h4 id={`${panelId}-recent`} className="sticky top-0 z-10 flex items-center justify-between bg-slate-50 px-4 py-2 text-[11px] font-bold uppercase tracking-[0.12em] text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t('Dernières informations')}<span className="tabular-nums">{panel.recentTotal}</span></h4>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">{panel.recent.map((n) => <NotificationRow key={n.id} notification={n} {...rowProps} />)}</ul>
              </section>
            )}
            {others.length > 0 && (
              <section aria-label={t('Vos autres organisations')} className="border-t border-slate-100 px-4 py-3 dark:border-slate-800">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">{t('Dans vos autres organisations')}</p>
                <ul className="mt-1.5 space-y-1">
                  {others.map((o) => (
                    <li key={o.organizationId}>
                      <button type="button" onClick={() => void goToOrganization(o.organizationId)} className="flex min-h-9 w-full items-center justify-between gap-3 rounded-lg px-2 text-left text-[13px] text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-200 dark:hover:bg-slate-800">
                        <span className="min-w-0 truncate">{o.name}</span>
                        <span className="shrink-0 rounded-full bg-violet-100 px-2 py-0.5 text-xs font-bold text-violet-800 dark:bg-violet-500/20 dark:text-violet-200">{t('{count} {count, plural, one {non lue} other {non lues}}', { count: o.count })}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          <div className="shrink-0 border-t border-slate-100 p-1.5 dark:border-slate-800">
            <Link href="/notifications" onClick={() => setOpen(false)} className="flex min-h-10 items-center justify-center gap-1.5 rounded-lg px-2.5 text-[13px] font-semibold text-slate-700 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800">
              {t('Voir toutes les notifications')}<ArrowRight size={14} aria-hidden />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
