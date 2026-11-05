// Pure, dependency-free decision logic for whether an organization may use a paid product module right now —
// kept separate from modules.service.ts (which does the DB I/O) so the rule itself is directly unit-testable,
// same discipline as billing/pricing.ts and training/course-content.ts.

/** Grace period granted to every organization from the moment it's created (see auth.service.ts#signup,
 * organizations.service.ts#create) — independent of whatever a trial length marketing copy may advertise;
 * keep the two in sync by hand if that copy ever states a specific number of days. */
export const TRIAL_PERIOD_DAYS = 14;

const ACTIVE_SUBSCRIPTION_STATUSES = new Set(['active', 'trialing']);

export type OrganizationAccessState = {
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
};

export function computeTrialEndsAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Three ways to pass, checked in order: (1) Stripe reports an active/trialing subscription; (2) `trialEndsAt`
 * is null — the grandfathering case for every organization that existed before this column, never auto-expired;
 * (3) `trialEndsAt` is set but still in the future — a new organization inside its grace period. Anything else
 * (trialEndsAt in the past, no active subscription) fails.
 */
export function hasProductAccess(org: OrganizationAccessState, now: Date = new Date()): boolean {
  if (org.subscriptionStatus && ACTIVE_SUBSCRIPTION_STATUSES.has(org.subscriptionStatus)) return true;
  if (org.trialEndsAt === null) return true;
  return org.trialEndsAt.getTime() > now.getTime();
}
