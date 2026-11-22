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

export type NotificationList = { items: Notification[]; total: number };
export type NotificationPanel = { todo: Notification[]; recent: Notification[]; todoTotal: number; recentTotal: number };
export type UnreadCount = { count: number; critical: number; others: Array<{ organizationId: string; name: string; count: number }> };
export type ListFilter = 'open' | 'unread' | 'archived';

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

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const minutes = Math.floor((now - new Date(iso).getTime()) / 60_000);
  if (minutes < 1) return tr('à l’instant');
  if (minutes < 60) return tr('il y a {n} min', { n: minutes });
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tr('il y a {n} h', { n: hours });
  const days = Math.floor(hours / 24);
  if (days < 7) return tr('il y a {n} j', { n: days });
  return new Date(iso).toLocaleDateString(currentLocale(), { day: 'numeric', month: 'short', year: new Date(iso).getFullYear() === new Date(now).getFullYear() ? undefined : 'numeric' });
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
