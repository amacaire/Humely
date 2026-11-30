// Pure module (Vitest-testable): what the notification centre shows and says. Types and severities mirror api/src/notifications/notification-rules.ts.
import { currentLocale, tr, tx } from './i18n';

export type NotificationType =
  | 'CAMPAIGN_COMPLETED' | 'REAL_PHISHING_REPORT' | 'PROGRAM_APPROVAL_NEEDED' | 'DIRECTORY_SYNC_ATTENTION' | 'ORGANIZATION_DELETION' | 'SECURITY_POLICY_CHANGED'
  | 'CAMPAIGN_REPORT_READY' | 'CAMPAIGN_FAILED' | 'PROGRAM_RUN_FAILED' | 'SENTINEL_ATTENTION' | 'BILLING_ATTENTION' | 'TRIAL_ENDING' | 'SEAT_LIMIT_REACHED';
/** `CRITICAL`: something stopped or is at risk. `ACTION`: a decision is waiting. `INFO`: nothing to do. */
export type Severity = 'CRITICAL' | 'ACTION' | 'INFO';

export type Notification = {
  id: string;
  type: NotificationType;
  severity: Severity;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  archivedAt: string | null;
  /** How many times the same situation happened (a message reported by several people): 1 when it stands alone. */
  eventCount: number;
  createdAt: string;
  updatedAt: string;
};

/** What each status holds, counted by the server. `counts` follow the type and the search; `totals` ignore them (what the bulk actions really act on). */
export type StatusCounts = { open: number; unread: number; archived: number };
/** `types`: how many of each type the current status and search would show (the type filter itself is not applied, so it can be switched). */
export type NotificationList = { items: Notification[]; total: number; counts: StatusCounts; totals: StatusCounts; types: Array<{ type: NotificationType; count: number }> };
export type NotificationPanel = { todo: Notification[]; recent: Notification[]; todoTotal: number; recentTotal: number };
export type UnreadCount = { count: number; critical: number; others: Array<{ organizationId: string; name: string; count: number }> };
export type ListFilter = 'open' | 'unread' | 'archived';

/** Every notification type, for what must list them all. */
export const NOTIFICATION_TYPE_LIST: NotificationType[] = ['CAMPAIGN_COMPLETED', 'CAMPAIGN_REPORT_READY', 'CAMPAIGN_FAILED', 'REAL_PHISHING_REPORT', 'PROGRAM_APPROVAL_NEEDED', 'PROGRAM_RUN_FAILED', 'DIRECTORY_SYNC_ATTENTION', 'SENTINEL_ATTENTION', 'ORGANIZATION_DELETION', 'SECURITY_POLICY_CHANGED', 'BILLING_ATTENTION', 'TRIAL_ENDING', 'SEAT_LIMIT_REACHED'];

export const TYPE_LABEL: Record<NotificationType, string> = {
  CAMPAIGN_COMPLETED: tx('Campagne'),
  CAMPAIGN_REPORT_READY: tx('Rapport de campagne'),
  CAMPAIGN_FAILED: tx('Campagne en échec'),
  REAL_PHISHING_REPORT: tx('Signalement'),
  PROGRAM_APPROVAL_NEEDED: tx('Approbation'),
  PROGRAM_RUN_FAILED: tx('Programme en échec'),
  DIRECTORY_SYNC_ATTENTION: tx('Annuaire'),
  SENTINEL_ATTENTION: tx('Sentinel'),
  ORGANIZATION_DELETION: tx('Organisation'),
  SECURITY_POLICY_CHANGED: tx('Sécurité'),
  BILLING_ATTENTION: tx('Facturation'),
  TRIAL_ENDING: tx('Essai gratuit'),
  SEAT_LIMIT_REACHED: tx('Collaborateurs'),
};

/** The same types named for a list of them ("Rapports prêts"), as the type filter shows them. */
export const TYPE_PLURAL_LABEL: Record<NotificationType, string> = {
  CAMPAIGN_COMPLETED: tx('Campagnes terminées'),
  CAMPAIGN_REPORT_READY: tx('Rapports prêts'),
  CAMPAIGN_FAILED: tx('Campagnes en échec'),
  REAL_PHISHING_REPORT: tx('Signalements'),
  PROGRAM_APPROVAL_NEEDED: tx('Approbations'),
  PROGRAM_RUN_FAILED: tx('Programmes en échec'),
  DIRECTORY_SYNC_ATTENTION: tx('Annuaire'),
  SENTINEL_ATTENTION: tx('Sentinel'),
  ORGANIZATION_DELETION: tx('Organisation'),
  SECURITY_POLICY_CHANGED: tx('Sécurité'),
  BILLING_ATTENTION: tx('Facturation'),
  TRIAL_ENDING: tx('Essai gratuit'),
  SEAT_LIMIT_REACHED: tx('Collaborateurs'),
};

export const SEVERITY_LABEL: Record<Severity, string> = { CRITICAL: tx('Critique'), ACTION: tx('À traiter'), INFO: tx('Information') };

/** The badge: nothing for zero, the number up to 99, then "99+". The exact number is in the button's accessible name. */
export function badgeText(count: number): string {
  if (count <= 0) return '';
  return count > 99 ? '99+' : String(count);
}

/** What a screen reader says for the bell: the count and, when it matters, that part of it is critical. */
export function bellLabel(count: number, critical: number): string {
  if (count <= 0) return tr('Notifications, aucune non lue');
  return critical > 0
    ? tr('Notifications, {count} {count, plural, one {non lue} other {non lues}} dont {critical} {critical, plural, one {critique} other {critiques}}', { count, critical })
    : tr('Notifications, {count} {count, plural, one {non lue} other {non lues}}', { count });
}

const DAY_MS = 86_400_000;
const startOfDay = (ms: number) => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };

/** Whole calendar days between a moment and now, in the reader's time zone: 0 = today, 1 = yesterday. */
export function calendarDaysAgo(iso: string, now = Date.now()): number {
  return Math.max(0, Math.round((startOfDay(now) - startOfDay(new Date(iso).getTime())) / DAY_MS));
}

/**
 * How long ago, in the unit a person would use: "à l'instant", minutes, hours (same calendar day), "hier", days (up to six), then a short date.
 * The day words follow the calendar, not 24-hour blocks: what happened at 11 pm yesterday is "hier" at 8 am, not "il y a 9 heures".
 */
export function formatRelativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  if (minutes < 1) return tr('à l’instant');
  if (minutes < 60) return tr('il y a {n} min', { n: minutes });
  const days = calendarDaysAgo(iso, now);
  if (days === 0) return tr('il y a {n} {n, plural, one {heure} other {heures}}', { n: Math.floor(minutes / 60) });
  if (days === 1) return tr('hier');
  if (days < 7) return tr('il y a {n} jours', { n: days });
  return new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
}

export type DayGroupKey = 'today' | 'yesterday' | 'week' | 'older';
export const DAY_GROUP_LABEL: Record<DayGroupKey, string> = { today: tx('Aujourd’hui'), yesterday: tx('Hier'), week: tx('Les 7 derniers jours'), older: tx('Plus ancien') };

export function dayGroupOf(iso: string, now = Date.now()): DayGroupKey {
  const days = calendarDaysAgo(iso, now);
  return days === 0 ? 'today' : days === 1 ? 'yesterday' : days < 7 ? 'week' : 'older';
}

/**
 * Consecutive groups of a list already sorted from the newest. The caller labels them only when there are at least two: a single group
 * (everything arrived today) needs no heading.
 */
export function groupByDay<T extends { updatedAt: string }>(items: T[], now = Date.now()): Array<{ key: DayGroupKey; items: T[] }> {
  const groups: Array<{ key: DayGroupKey; items: T[] }> = [];
  for (const item of items) {
    const key = dayGroupOf(item.updatedAt, now);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

export type ReportFigures = { clickRate: number; reportRate: number; recipients: number | null };

/**
 * The "report ready" notification is stored as two sentences written by the server (`reportReadyBody`, api/src/notifications): the title names the
 * campaign, the body gives the figures. Read here so that they can be laid out as figures; any other wording is returned untouched (null), and
 * the row then shows the text as written. Nothing is invented: a value is only ever read from the stored sentence.
 */
export function parseReportReady(n: Pick<Notification, 'type' | 'title' | 'body'>): { campaignName: string | null; figures: ReportFigures | null } {
  if (n.type !== 'CAMPAIGN_REPORT_READY') return { campaignName: null, figures: null };
  const name = /^Rapport prêt : « ([\s\S]+) »$/.exec(n.title)?.[1] ?? null;
  const match = n.body ? /^(\d{1,3}) % ont cliqué, (\d{1,3}) % ont signalé(?: \((\d+) destinataires?\))?\.$/.exec(n.body) : null;
  return { campaignName: name, figures: match ? { clickRate: Number(match[1]), reportRate: Number(match[2]), recipients: match[3] !== undefined ? Number(match[3]) : null } : null };
}

/** The headline under the panel's title: how many wait here and how many are critical, or that everything is read. */
export function unreadSummary(count: number, critical: number): string {
  if (count <= 0) return tr('Tout est lu');
  return critical > 0
    ? tr('{count} {count, plural, one {non lue} other {non lues}} · {critical} {critical, plural, one {critique} other {critiques}}', { count, critical })
    : tr('{count} {count, plural, one {non lue} other {non lues}}', { count });
}

/** The exact moment, for the tooltip: a relative date alone ("il y a 3 j") cannot be quoted. */
export function formatAbsolute(iso: string): string {
  return new Date(iso).toLocaleString(currentLocale(), { dateStyle: 'long', timeStyle: 'short' });
}

/**
 * Where a notification leads. The server writes it, but it is still an address the app navigates to: only a path inside the app is
 * followed, never another site or a protocol-relative address.
 */
export function safeLink(link: string | null | undefined): string | null {
  if (!link || !link.startsWith('/') || link.startsWith('//') || link.startsWith('/\\')) return null;
  return link;
}

export const isUnread = (n: Pick<Notification, 'readAt'>) => !n.readAt;

/** What the row says about being grouped: nothing when it stands alone. */
export function countLabel(eventCount: number): string | null {
  return eventCount > 1 ? `×${eventCount}` : null;
}

/** What a screen reader hears before the title: its state and how serious it is, since a dot or a colour is not said. */
export function stateLabel(n: Pick<Notification, 'readAt' | 'severity' | 'archivedAt'>): string {
  return [n.archivedAt ? tr('Traitée.') : n.readAt ? '' : tr('Non lue.'), n.severity === 'CRITICAL' ? tr('Critique.') : n.severity === 'ACTION' ? tr('À traiter.') : ''].filter(Boolean).join(' ');
}

/**
 * What a notification is about and what happened, separated, so that the line says each once: the campaign (or the sentence) as the title and the event
 * above it. A report and a finished campaign are stored as one sentence by the server; the campaign's name is read out of it, anything else is
 * shown as written.
 */
export function notificationHeadline(n: Pick<Notification, 'type' | 'title' | 'body'>): { title: string; event: string } {
  if (n.type === 'CAMPAIGN_REPORT_READY') return { title: parseReportReady(n).campaignName ?? n.title, event: tr('Rapport prêt') };
  if (n.type === 'CAMPAIGN_COMPLETED') return { title: /^Campagne « ([\s\S]+) » terminée$/.exec(n.title)?.[1] ?? n.title, event: tr('Campagne terminée') };
  return { title: n.title, event: tr(TYPE_LABEL[n.type]) };
}
