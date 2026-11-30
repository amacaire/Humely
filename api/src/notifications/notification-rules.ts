/**
 * The rules of the notification centre that need no database, so they can be tested alone: which types exist and how serious each one is,
 * which personal preference may silence it, how long a notification is kept, and how repeated events of one situation are grouped.
 */

export const NOTIFICATION_TYPES = [
  'CAMPAIGN_COMPLETED', 'REAL_PHISHING_REPORT', 'PROGRAM_APPROVAL_NEEDED', 'DIRECTORY_SYNC_ATTENTION', 'ORGANIZATION_DELETION', 'SECURITY_POLICY_CHANGED',
  'CAMPAIGN_REPORT_READY', 'CAMPAIGN_FAILED', 'PROGRAM_RUN_FAILED', 'SENTINEL_ATTENTION', 'BILLING_ATTENTION', 'TRIAL_ENDING', 'SEAT_LIMIT_REACHED',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/**
 * `CRITICAL`: something stopped or is at risk, and someone must step in. `ACTION`: a decision is waiting for someone. `INFO`: nothing to do.
 * Critical and action notifications stay in the "À traiter" part of the inbox, read or not, until they are marked as handled.
 */
export type Severity = 'CRITICAL' | 'ACTION' | 'INFO';
export const SEVERITY_BY_TYPE: Record<NotificationType, Severity> = {
  CAMPAIGN_FAILED: 'CRITICAL',
  PROGRAM_RUN_FAILED: 'CRITICAL',
  DIRECTORY_SYNC_ATTENTION: 'CRITICAL',
  SENTINEL_ATTENTION: 'CRITICAL',
  BILLING_ATTENTION: 'CRITICAL',
  TRIAL_ENDING: 'ACTION',
  SEAT_LIMIT_REACHED: 'ACTION',
  ORGANIZATION_DELETION: 'CRITICAL',
  PROGRAM_APPROVAL_NEEDED: 'ACTION',
  REAL_PHISHING_REPORT: 'ACTION',
  SECURITY_POLICY_CHANGED: 'ACTION',
  CAMPAIGN_REPORT_READY: 'INFO',
  CAMPAIGN_COMPLETED: 'INFO',
};
export const severityOf = (type: NotificationType): Severity => SEVERITY_BY_TYPE[type];
export const CRITICAL_TYPES = NOTIFICATION_TYPES.filter((type) => SEVERITY_BY_TYPE[type] === 'CRITICAL');
/** Not silenced by a preference: the person may be the only one who can act, or the account's security depends on it. */
export const alwaysSent = (type: NotificationType) => PREFERENCE_COLUMN[type] === undefined;

/** The `user_notification_preferences` column that gates a type. A type not listed here is always sent. */
export type PreferenceColumn = 'campaignCompleted' | 'realPhishingReport' | 'programApprovalNeeded';
export const PREFERENCE_COLUMN: Partial<Record<NotificationType, PreferenceColumn>> = {
  CAMPAIGN_COMPLETED: 'campaignCompleted',
  CAMPAIGN_REPORT_READY: 'campaignCompleted',
  REAL_PHISHING_REPORT: 'realPhishingReport',
  PROGRAM_APPROVAL_NEEDED: 'programApprovalNeeded',
};

/** Search of the inbox: the longest query kept (a title is 255 characters; nobody searches a whole paragraph). */
export const SEARCH_MAX_LENGTH = 100;

/**
 * A search text as a SQL LIKE pattern that means "contains this text, literally": `%`, `_` and the escape character are escaped, so that
 * a person typing "100%" or "a_b" finds exactly that. Null when there is nothing to search for (empty, or blanks only).
 */
export function containsPattern(query: string | null | undefined): string | null {
  const text = (query ?? '').replace(/\s+/g, ' ').trim().slice(0, SEARCH_MAX_LENGTH);
  if (!text) return null;
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/** What the inbox lists: everything open (default), only what is unread, or what was handled. */
export const LIST_FILTERS = ['open', 'unread', 'archived'] as const;
export type ListFilter = (typeof LIST_FILTERS)[number];

/** How long things are kept. Handled: a month. Read: three months. Anything, read or not: a year. */
export const RETENTION = { archivedDays: 30, readDays: 90, maxDays: 365 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;
export function retentionCutoffs(now: Date) {
  return {
    archivedBefore: new Date(now.getTime() - RETENTION.archivedDays * DAY_MS),
    readBefore: new Date(now.getTime() - RETENTION.readDays * DAY_MS),
    createdBefore: new Date(now.getTime() - RETENTION.maxDays * DAY_MS),
  };
}

/** Group keys: one open notification per person and situation. Every key names the organisation or an id that is unique to it. */
export const groupKeys = {
  /** The same message reported by several people; a report that identifies nothing stands alone. */
  realReport: (organizationId: string, messageKey: string | null, reportId: string) => `real-report:${organizationId}:${messageKey ?? `report:${reportId}`}`.slice(0, 255),
  directorySync: (connectionId: string) => `directory-sync:${connectionId}`,
  directoryHeld: (connectionId: string) => `directory-held:${connectionId}`,
  programApproval: (programId: string) => `program-approval:${programId}`,
  programFailed: (programId: string) => `program-failed:${programId}`,
  programInvites: (programId: string) => `program-invites:${programId}`,
  programOverdue: (programId: string) => `program-overdue:${programId}`,
  programProposalStale: (programId: string) => `program-proposal-stale:${programId}`,
  campaignFailed: (campaignId: string) => `campaign-failed:${campaignId}`,
  sentinelRun: (connectionId: string) => `sentinel-run:${connectionId}`,
  billingAttention: (organizationId: string) => `billing-attention:${organizationId}`,
  trialEnding: (organizationId: string, daysLeft: number) => `trial-ending:${organizationId}:${daysLeft}`,
  seatLimit: (organizationId: string) => `seat-limit:${organizationId}`,
};

export function truncate(text: string, max: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

export function realReportTitle(subject: string | null | undefined): string {
  const clean = subject?.trim();
  return clean ? `Signalement de phishing : « ${truncate(clean, 110)} »` : 'Signalement de phishing : e-mail suspect';
}

/**
 * What the "report ready" notification says: the figures the report is about, so that the notification is worth opening.
 * The wording is a contract: the notification centre (web `parseReportReady`) reads these figures back out of the sentence — and the
 * title `Rapport prêt : « name »` — to lay them out; a change here must change it too (anything it does not recognise is shown as written).
 */
export function reportReadyBody(figures: { clickRatePercent: number; reportRatePercent: number; recipients: number } | null): string {
  if (!figures) return 'Les résultats définitifs de cette campagne sont disponibles.';
  const people = figures.recipients > 0 ? ` (${figures.recipients} destinataire${figures.recipients > 1 ? 's' : ''})` : '';
  return `${figures.clickRatePercent} % ont cliqué, ${figures.reportRatePercent} % ont signalé${people}.`;
}
