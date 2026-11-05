/** Grace period between an owner requesting deletion and a platform admin being allowed to execute it — long enough to catch a
 * mistaken or malicious request, short enough to mean something as a "right to erasure" response time. Pure: shared by the deletion
 * service and the organisation profile (which tells every manager, in the app, that a deletion is pending). */
export const DELETION_GRACE_PERIOD_DAYS = 30;

export function computeScheduledDeletionAt(requestedAt: Date): Date {
  return new Date(requestedAt.getTime() + DELETION_GRACE_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}
