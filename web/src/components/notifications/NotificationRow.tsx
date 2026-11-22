'use client';

import { AlertTriangle, Archive, CreditCard, Users, CheckCircle2, Clock, FileBarChart, Mail, MailOpen, Radar, RefreshCw, ShieldAlert, Undo2, XOctagon, type LucideIcon } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { countLabel, formatAbsolute, formatRelativeTime, isUnread, stateLabel, TYPE_LABEL, type Notification, type NotificationType, type Severity } from '../../lib/notifications';

const ICON: Record<NotificationType, LucideIcon> = {
  CAMPAIGN_COMPLETED: CheckCircle2,
  CAMPAIGN_REPORT_READY: FileBarChart,
  CAMPAIGN_FAILED: XOctagon,
  REAL_PHISHING_REPORT: ShieldAlert,
  PROGRAM_APPROVAL_NEEDED: Clock,
  PROGRAM_RUN_FAILED: AlertTriangle,
  DIRECTORY_SYNC_ATTENTION: RefreshCw,
  SENTINEL_ATTENTION: Radar,
  ORGANIZATION_DELETION: AlertTriangle,
  SECURITY_POLICY_CHANGED: ShieldAlert,
  BILLING_ATTENTION: CreditCard,
  TRIAL_ENDING: Clock,
  SEAT_LIMIT_REACHED: Users,
};

/** Colour carries the severity, and so does the icon and the wording read by a screen reader: never the colour alone. */
const TONE: Record<Severity, string> = {
  CRITICAL: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  ACTION: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  INFO: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
};

const iconButton = 'flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100';

type Props = {
  notification: Notification;
  onOpen: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  /** Handled → out of the inbox; for an already handled one, back in. */
  onArchiveOrRestore: (notification: Notification) => void;
  busy: boolean;
};

export function NotificationRow({ notification, onOpen, onToggleRead, onArchiveOrRestore, busy }: Props) {
  const t = useT();
  const unread = isUnread(notification);
  const archived = Boolean(notification.archivedAt);
  const Icon = ICON[notification.type];
  const grouped = countLabel(notification.eventCount);
  return (
    <li className="group relative">
      <div className={`flex items-start gap-3 px-4 py-3.5 ${unread && !archived ? 'bg-violet-50/60 dark:bg-violet-500/10' : ''}`}>
        <span aria-hidden className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${TONE[notification.severity]}`}><Icon size={17} /></span>
        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => onOpen(notification)} className="block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-violet-400">
            <span className="sr-only">{stateLabel(notification)} </span>
            <span className="flex items-start gap-2">
              <span className={`text-[13.5px] leading-5 ${unread && !archived ? 'font-semibold text-slate-950 dark:text-white' : 'font-medium text-slate-700 dark:text-slate-300'}`}>{notification.title}</span>
              {grouped && <span aria-label={t('{count} fois', { count: notification.eventCount })} className="mt-0.5 shrink-0 rounded-full bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold leading-none text-slate-700 dark:bg-slate-700 dark:text-slate-200">{grouped}</span>}
              {unread && !archived && <span aria-hidden className="ml-auto mt-1.5 h-2 w-2 shrink-0 rounded-full bg-violet-600 dark:bg-violet-400" />}
            </span>
            {notification.body && <span className="mt-0.5 line-clamp-2 block text-[13px] leading-5 text-slate-600 dark:text-slate-400">{notification.body}</span>}
          </button>
          {/* The date and the type, and — at the right of the same line, so that they take no room from the text — the two things one can do. Shown on hover and on keyboard focus; always on a touch screen, where there is no hover. */}
          <div className="mt-1 flex min-h-5 items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="flex min-w-0 flex-wrap items-center gap-x-2">
              <time dateTime={notification.updatedAt} title={formatAbsolute(notification.updatedAt)}>{formatRelativeTime(notification.updatedAt)}</time>
              <span aria-hidden>·</span>
              <span>{t(TYPE_LABEL[notification.type])}</span>
            </span>
            <span className="-my-2 -mr-2 flex shrink-0 gap-0.5 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none [@media(hover:none)]:opacity-100">
              {!archived && (
                <button type="button" disabled={busy} onClick={() => onToggleRead(notification)} title={unread ? t('Marquer comme lue') : t('Marquer comme non lue')} aria-label={unread ? t('Marquer comme lue') : t('Marquer comme non lue')} className={iconButton}>
                  {unread ? <MailOpen size={16} aria-hidden /> : <Mail size={16} aria-hidden />}
                </button>
              )}
              <button type="button" disabled={busy} onClick={() => onArchiveOrRestore(notification)} title={archived ? t('Remettre dans la boîte') : t('Marquer comme traitée')} aria-label={archived ? t('Remettre dans la boîte') : t('Marquer comme traitée')} className={iconButton}>
                {archived ? <Undo2 size={16} aria-hidden /> : <Archive size={16} aria-hidden />}
              </button>
            </span>
          </div>
        </div>
      </div>
    </li>
  );
}
