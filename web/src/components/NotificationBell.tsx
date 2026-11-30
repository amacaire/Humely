"use client";

import { useRouter } from 'next/navigation';
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { Bell, BellRing } from 'lucide-react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { useAuth } from '../lib/auth-context';
import { useT } from '../lib/i18n';
import { useToast } from '../lib/toast-context';
import { badgeText, bellLabel, isUnread, safeLink, type Notification, type NotificationPanel, type UnreadCount } from '../lib/notifications';
import { NotificationPanelView } from './notifications/NotificationPanel';
import { useNotificationActions, useNotificationsSync } from './notifications/use-notification-actions';
import type { MyOrganization } from './OrgSwitcher';

const PANEL_KEY = ['notifications', 'panel'] as const;
const PHONE = '(max-width: 639px)';
const subscribePhone = (notify: () => void) => { const media = window.matchMedia(PHONE); media.addEventListener('change', notify); return () => media.removeEventListener('change', notify); };
/** Under 640 px the panel is a full screen; the answer follows the window (rotation, resizing). */
const usePhone = () => useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE).matches, () => false);
const fetchPanel = () => apiFetch<NotificationPanel>('/notifications/panel');

/** The bell of the top bar: how many notifications wait, and — opened — what needs handling first, then the latest information. */
export function NotificationBell() {
  const t = useT();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const router = useRouter();
  const phone = usePhone();
  const { switchOrganization } = useAuth();
  const actions = useNotificationActions();
  useNotificationsSync();

  // Closes on a click outside, on Escape (the focus goes back to the bell) and when the focus leaves for another part of the page (Tab out of
  // the panel); opening moves the focus into the panel, so a keyboard user lands in it. On a phone the panel is the whole screen: the page
  // behind must not scroll under it.
  useEffect(() => {
    if (!open) return;
    panelRef.current?.focus();
    // Inside = the bell and its panel (which, on a phone, lives outside the bell's own element).
    const within = (target: EventTarget | null) => target instanceof Node && Boolean(rootRef.current?.contains(target) || panelRef.current?.contains(target));
    const onPointer = (event: PointerEvent) => { if (!within(event.target)) setOpen(false); };
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); triggerRef.current?.focus(); } };
    const onFocusIn = (event: FocusEvent) => { if (event.target instanceof Node && !within(event.target)) setOpen(false); };
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocusIn);
    const previousOverflow = document.documentElement.style.overflow;
    if (phone) document.documentElement.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocusIn);
      document.documentElement.style.overflow = previousOverflow;
    };
  }, [open, phone]);

  // The badge is polled (a tab in the background stops, and catches up when it is shown again).
  const { data: unread } = useQuery<UnreadCount>({ queryKey: ['notifications', 'unread-count'], queryFn: () => apiFetch('/notifications/unread-count'), refetchInterval: 30_000, refetchOnWindowFocus: true });
  // The panel is refreshed while it is open, so that what arrives is seen without closing it.
  const { data: panel, isLoading, isError, refetch } = useQuery<NotificationPanel>({ queryKey: PANEL_KEY, queryFn: fetchPanel, enabled: open, refetchInterval: open ? 30_000 : false });
  // The logos of the organisations: the list the top bar already loaded (same key, so no new request).
  const { data: mine } = useQuery<MyOrganization[]>({ queryKey: ['organizations', 'mine'], queryFn: () => apiFetch('/organizations/mine'), staleTime: 60_000 });
  const logos = Object.fromEntries((mine ?? []).map((o) => [o.id, o.logoUrl]));

  const count = unread?.count ?? 0;
  const critical = unread?.critical ?? 0;

  // A new notification arriving while the page is open makes the badge pop once. Not on the first reading, not when the number goes down.
  const [seen, setSeen] = useState<number | null>(null);
  const [popKey, setPopKey] = useState(0);
  if (unread && seen !== count) {
    setSeen(count);
    if (seen !== null && count > seen) setPopKey((k) => k + 1);
  }

  // The panel opens with what was already fetched when the pointer or the keyboard reaches the bell.
  const warm = () => { void queryClient.prefetchQuery({ queryKey: PANEL_KEY, queryFn: fetchPanel, staleTime: 15_000 }); };

  function handleOpen(notification: Notification) {
    // Opening a notification reads it — only that one; opening the panel itself reads nothing.
    if (isUnread(notification)) actions.markRead.mutate(notification.id);
    setOpen(false);
    const target = safeLink(notification.link);
    if (target) router.push(target);
  }

  async function goToOrganization(organizationId: string) {
    if (switchingId) return;
    setSwitchingId(organizationId);
    try {
      const next = await switchOrganization(organizationId);
      if (next) { setOpen(false); router.push('/notifications'); }
      else toast.error(t('Impossible de changer d’organisation.'));
    } catch {
      toast.error(t('Impossible de changer d’organisation.'));
    } finally {
      setSwitchingId(null);
    }
  }

  const panelView = open ? (
    <NotificationPanelView
      panelRef={panelRef}
      id={panelId}
      unread={unread}
      data={panel}
      isLoading={isLoading}
      isError={isError}
      onRetry={() => void refetch()}
      onClose={() => setOpen(false)}
      onOpenNotification={handleOpen}
      onToggleRead={(n) => (isUnread(n) ? actions.markRead.mutate(n.id) : actions.markUnread.mutate(n.id))}
      onArchiveOrRestore={(n) => (n.archivedAt ? actions.restore.mutate(n.id) : actions.archive.mutate(n.id))}
      onMarkAllRead={() => actions.markAllRead.mutate()}
      onOpenOrganization={(id) => void goToOrganization(id)}
      switchingId={switchingId}
      logos={logos}
      phone={phone}
    />
  ) : null;

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        onPointerEnter={warm}
        onFocus={warm}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={bellLabel(count, critical)}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full border text-slate-500 outline-none transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:border-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 ${open ? 'border-violet-300 bg-violet-50 text-violet-700 dark:border-violet-500/50 dark:bg-violet-500/10 dark:text-violet-300' : 'border-slate-200 dark:border-slate-700'}`}
      >
        {critical > 0 ? <BellRing size={17} aria-hidden /> : <Bell size={17} aria-hidden />}
        {count > 0 && (
          <span key={popKey} aria-hidden className={`absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums text-white ${critical > 0 ? 'bg-rose-600' : 'bg-violet-600'} ${popKey > 0 ? 'lx-badge-pop' : ''}`}>{badgeText(count)}</span>
        )}
      </button>
      {/* Said when the count changes while the page is open (the button's own name is read when it is focused). */}
      <span className="sr-only" role="status" aria-live="polite">{count > 0 ? t('{count} {count, plural, one {notification non lue} other {notifications non lues}}', { count }) : ''}</span>

      {panelView && (phone ? createPortal(panelView, document.body) : panelView)}
    </div>
  );
}
