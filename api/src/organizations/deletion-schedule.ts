/** Grace period between an owner requesting deletion and a platform admin being allowed to execute it — long enough to catch a
 * mistaken or malicious request, short enough to mean something as a "right to erasure" response time. Pure: shared by the deletion
 * service and the organisation profile (which tells every manager, in the app, that a deletion is pending). */
export const DELETION_GRACE_PERIOD_DAYS = 30;

export function computeScheduledDeletionAt(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + DELETION_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The platform's own actor for what it does without anyone asking (same `system@` convention as the other automatic jobs: they are shown as « Plateforme »). */
export const AUTOMATIC_DELETION_ACTOR = 'system@humely';

/** True once the whole grace period has elapsed since the request: from then on the deletion runs by itself, at the next nightly pass. */
export function isDeletionDue(requestedAt: Date, now: Date): boolean {
  return computeScheduledDeletionAt(requestedAt).getTime() <= now.getTime();
}

/** Whole days left to cancel — a day that has started counts as a day — and 0 once the request is due. */
export function deletionDaysLeft(requestedAt: Date, now: Date): number {
  return Math.max(0, Math.ceil((computeScheduledDeletionAt(requestedAt).getTime() - now.getTime()) / DAY_MS));
}

/** The days before the deletion on which the people who manage the organisation are reminded, in the app and by e-mail: an irreversible, unattended action is announced again. */
export const DELETION_REMINDER_DAYS: readonly number[] = [7, 1];

/** The reminder due on this nightly pass, if any (one pass a day, so each reminder is sent once). */
export function deletionReminderDue(requestedAt: Date, now: Date): number | null {
  if (isDeletionDue(requestedAt, now)) return null;
  const left = deletionDaysLeft(requestedAt, now);
  return DELETION_REMINDER_DAYS.includes(left) ? left : null;
}

/**
 * Whether the platform deletes organisations by itself once their grace period has elapsed. On in production (that is the product's rule); anywhere else it must be asked for with
 * ORGANIZATION_AUTO_DELETION=true, so that a development or test database never loses an organisation to a job nobody started. ORGANIZATION_AUTO_DELETION=false switches it off everywhere.
 */
export function autoDeletionEnabled(env: Record<string, string | undefined>): boolean {
  if (env.ORGANIZATION_AUTO_DELETION === 'true') return true;
  if (env.ORGANIZATION_AUTO_DELETION === 'false') return false;
  return env.NODE_ENV === 'production';
}
