// Pure module (Jest-testable): how long a campaign's public report link stays valid.

/** The durations an admin can pick when creating the link. A link always expires: a forgotten demo link must not keep a
 * campaign's results public for years. */
export const SHARE_DURATIONS_DAYS = [7, 30, 90] as const;
export type ShareDurationDays = (typeof SHARE_DURATIONS_DAYS)[number];
export const DEFAULT_SHARE_DURATION_DAYS: ShareDurationDays = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export function shareExpiresAt(createdAt: Date, days: ShareDurationDays = DEFAULT_SHARE_DURATION_DAYS): Date {
  return new Date(createdAt.getTime() + days * DAY_MS);
}

/** A link without an expiry date is treated as expired — never as "valid forever". */
export function isShareActive(expiresAt: Date | null | undefined, now: Date = new Date()): boolean {
  return expiresAt instanceof Date && expiresAt.getTime() > now.getTime();
}
