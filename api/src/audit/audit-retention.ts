// Pure (Jest-testable): how long the audit log is kept.
//
// Two rules, on purpose:
//  - an organisation's own entries (who changed which right, setting, export…) are KEPT 12 MONTHS, then erased. It is the order of magnitude the
//    CNIL gives for the log of access and administrative actions (6 months to 1 year): long enough for an investigation or an audit of the year,
//    short enough that the log — which names people by e-mail address — does not become a permanent file about them. Configurable with
//    AUDIT_LOG_RETENTION_DAYS, never below 90 days (a typo must not wipe the log).
//  - the platform's own entries (no organisation: "organisation X was deleted, on request, on that date, by whom") are the proof that an
//    erasure was carried out. They hold no tenant data and are kept 5 years.
// An organisation that is erased takes its own entries with it at once (OrganizationDeletionService): the retention only governs the living ones.

export const AUDIT_RETENTION_DEFAULT_DAYS = 365;
export const AUDIT_RETENTION_MIN_DAYS = 90;
export const PLATFORM_AUDIT_RETENTION_DAYS = 1825;

export function auditRetentionDays(raw: string | undefined | null): number {
  if (raw === undefined || raw === null || raw.trim() === '') return AUDIT_RETENTION_DEFAULT_DAYS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return AUDIT_RETENTION_DEFAULT_DAYS;
  return Math.max(AUDIT_RETENTION_MIN_DAYS, Math.floor(parsed));
}

export function auditCutoff(days: number, now: Date = new Date()): Date {
  return new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
}
