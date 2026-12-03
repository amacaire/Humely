'use client';

import { useId } from 'react';
import { AlertTriangle, Archive, ChevronRight, CreditCard, Users, CheckCircle2, Clock, FileBarChart, Mail, MailOpen, Radar, RefreshCw, ShieldAlert, Undo2, XOctagon, type LucideIcon } from 'lucide-react';
import { useT } from '../../lib/i18n';
import { countLabel, formatAbsolute, formatRelativeTime, isUnread, notificationHeadline, parseReportReady, safeLink, SEVERITY_LABEL, stateLabel, type Notification, type NotificationType, type Severity } from '../../lib/notifications';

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

/** Colour carries the severity, and so do the icon and the word in the first line (and the wording a screen reader hears): never the colour alone. */
const TILE: Record<Severity, string> = {
  CRITICAL: 'bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300',
  ACTION: 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
  INFO: 'bg-violet-50 text-violet-700 dark:bg-violet-500/15 dark:text-violet-300',
};
/** In the bell's panel the icon has no tile: it is a quiet glyph, coloured only when the notification needs someone. */
const GLYPH: Record<Severity, string> = {
  CRITICAL: 'text-rose-600 dark:text-rose-400',
  ACTION: 'text-amber-600 dark:text-amber-400',
  INFO: 'text-slate-400 dark:text-slate-500',
};
const KICKER: Record<Severity, string> = {
  CRITICAL: 'text-rose-700 dark:text-rose-300',
  ACTION: 'text-amber-800 dark:text-amber-300',
  INFO: 'text-slate-500 dark:text-slate-400',
};

/** A hover-less screen (a phone, a tablet) has no hover to reveal the two actions: they are then shown, as words, under the notification. */
const actionButton = `inline-flex h-8 whitespace-nowrap items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-slate-500 outline-none transition-colors hover:bg-slate-200/70 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-400 dark:hover:bg-slate-700 dark:hover:text-slate-100 [@media(hover:none)]:h-10 [@media(hover:none)]:px-3 [@media(hover:none)]:text-[13px]`;

type Props = {
  notification: Notification;
  onOpen: (notification: Notification) => void;
  onToggleRead: (notification: Notification) => void;
  /** Handled → out of the inbox; for an already handled one, back in. */
  onArchiveOrRestore: (notification: Notification) => void;
  /** One clock for the whole list, so that every row is dated against the same instant. */
  now?: number;
  /** In the bell's panel, read at a glance: the detail line is cut to one line (the page and the report show the whole text). */
  compact?: boolean;
};

export function NotificationRow({ notification, onOpen, onToggleRead, onArchiveOrRestore, now, compact }: Props) {
  const t = useT();
  const descId = useId();
  const unread = isUnread(notification) && !notification.archivedAt;
  const archived = Boolean(notification.archivedAt);
  const Icon = ICON[notification.type];
  const grouped = countLabel(notification.eventCount);
  const report = parseReportReady(notification);
  const { title, event } = notificationHeadline(notification);
  const leads = safeLink(notification.link) !== null;
  // The line above the title says what happened (the campaign's report is ready, a campaign finished…); a notification that needs someone says
  // how serious it is first, and a handled one says so.
  const kicker = [archived ? t('Traitée') : null, notification.severity !== 'INFO' ? t(SEVERITY_LABEL[notification.severity]) : null, event].filter(Boolean).join(' · ');
  // A report's body only repeats its figures, which the row does not show; a body that only repeats the title says nothing more.
  const hasDetail = !report.figures && Boolean(notification.body) && notification.body !== notification.title;
  const toggleLabel = unread ? t('Marquer comme lue') : t('Marquer comme non lue');
  const archiveLabel = archived ? t('Remettre dans la boîte') : t('Marquer comme traitée');
  // Where there is no hover the actions are written out: short words, the full wording stays the accessible name and the tooltip.
  const toggleShort = unread ? t('Marquer lue') : t('Marquer non lue');
  const archiveShort = archived ? t('Remettre') : t('Traitée');

  return (
    <li className={`group relative before:absolute before:bottom-0 before:right-4 before:h-px before:bg-slate-100 last:before:hidden dark:before:bg-slate-800 ${compact ? 'before:left-12 before:opacity-60' : 'before:left-[4rem]'}`}>
      <div className={`relative flex items-start gap-3 py-3 pl-5 pr-4 transition-colors duration-300 motion-reduce:transition-none ${unread && !compact ? 'bg-violet-50/60 hover:bg-violet-50 dark:bg-violet-500/[0.08] dark:hover:bg-violet-500/[0.12]' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'}`}>
        {/* The unread mark sits in the left margin, out of the text: it is always there to scan down, and fades when the notification is read. */}
        <span aria-hidden className={`absolute left-2 ${compact ? 'top-[1.35rem] h-1.5 w-1.5' : 'top-[1.6rem] h-2 w-2'} rounded-full bg-violet-600 transition-all duration-300 motion-reduce:transition-none dark:bg-violet-400 ${unread ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`} />
        <span aria-hidden className={`mt-0.5 flex shrink-0 items-center justify-center ${compact ? `h-6 w-6 ${GLYPH[notification.severity]}` : `h-8 w-8 rounded-lg ${TILE[notification.severity]}`}`}><Icon size={compact ? 17 : 16} strokeWidth={compact ? 1.75 : 2} /></span>

        <div className="min-w-0 flex-1">
          <p className="flex items-center justify-between gap-3 text-xs leading-5">
            <span className={`flex min-w-0 items-center gap-1.5 ${compact && notification.severity === 'INFO' ? 'font-normal' : 'font-semibold'} ${KICKER[notification.severity]}`}>
              <span className="truncate">{kicker}</span>
              {grouped && <span aria-label={t('{count} fois', { count: notification.eventCount })} className="shrink-0 rounded-full bg-slate-200 px-1.5 text-[11px] font-bold leading-4 text-slate-700 dark:bg-slate-700 dark:text-slate-200">{grouped}</span>}
            </span>
            <time dateTime={notification.updatedAt} title={formatAbsolute(notification.updatedAt)} className={`shrink-0 tabular-nums text-slate-500 transition-opacity group-focus-within:opacity-0 group-hover:opacity-0 motion-reduce:transition-none dark:text-slate-400 [@media(hover:none)]:opacity-100 [@media(hover:none)]:group-focus-within:opacity-100 [@media(hover:none)]:group-hover:opacity-100`}>{formatRelativeTime(notification.updatedAt, now)}</time>
          </p>

          {/* The whole row is the click target (the button's ::after covers it): what opens is the title, and a screen reader hears the title, then the detail. */}
          <h4 className="mt-0.5 text-sm leading-5">
            <button
              type="button"
              onClick={() => onOpen(notification)}
              aria-describedby={hasDetail ? descId : undefined}
              className={`flex w-full items-start gap-1.5 text-left outline-none after:absolute after:inset-0 after:content-[''] focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-violet-400 ${unread ? 'font-semibold text-slate-950 dark:text-white' : compact ? 'font-normal text-slate-600 dark:text-slate-400' : 'font-medium text-slate-800 dark:text-slate-200'}`}
            >
              <span className="sr-only">{stateLabel(notification)} </span>
              <span className="line-clamp-2 min-w-0 flex-1 break-words">{title}</span>
              {leads && !compact && <ChevronRight size={15} aria-hidden className="mt-[3px] shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-violet-600 motion-reduce:transition-none dark:text-slate-500 dark:group-hover:text-violet-300" />}
            </button>
          </h4>

          {hasDetail && (
            <div id={descId} className="mt-1">
              <p className={`break-words text-[13px] leading-5 text-slate-600 dark:text-slate-400 ${compact ? 'line-clamp-1' : 'line-clamp-2'}`}>{notification.body}</p>
            </div>
          )}

          {/* The two things one can do, over the date on hover or keyboard focus (the row keeps its height); as words under the notification where there is no hover. */}
          <div className={`absolute right-2 top-1.5 z-10 flex items-center gap-0.5 rounded-lg bg-white/95 opacity-0 shadow-sm ring-1 ring-slate-200 transition-opacity focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none dark:bg-slate-900/95 dark:ring-slate-700 [@media(hover:none)]:static [@media(hover:none)]:mt-1 [@media(hover:none)]:-ml-3 [@media(hover:none)]:bg-transparent [@media(hover:none)]:opacity-100 [@media(hover:none)]:shadow-none [@media(hover:none)]:ring-0`}>
            {!archived && (
              <button type="button" onClick={() => onToggleRead(notification)} title={toggleLabel} aria-label={toggleLabel} className={actionButton}>
                {unread ? <MailOpen size={15} aria-hidden /> : <Mail size={15} aria-hidden />}
                <span className="hidden [@media(hover:none)]:inline">{toggleShort}</span>
              </button>
            )}
            <button type="button" onClick={() => onArchiveOrRestore(notification)} title={archiveLabel} aria-label={archiveLabel} className={actionButton}>
              {archived ? <Undo2 size={15} aria-hidden /> : <Archive size={15} aria-hidden />}
              <span className="hidden [@media(hover:none)]:inline">{archiveShort}</span>
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}
