// Pure access rule, now a thin view over commercial/entitlements.ts#resolvePhase (the single implementation). Kept for the callers and specs that
// only have a subscription status and a trial date; anything that knows the organisation (billing mode, grants, grace) must use EntitlementsService.
import { COMMERCIAL_RULES } from '../commercial/catalog';
import { resolvePhase } from '../commercial/entitlements';

/** Length of the free trial: the value of the commercial catalogue (commercial/catalog.ts, COMMERCIAL_RULES.trialDays). */
export const TRIAL_PERIOD_DAYS = COMMERCIAL_RULES.trialDays;

export type OrganizationAccessState = {
  subscriptionStatus: string | null;
  trialEndsAt: Date | null;
};

export function computeTrialEndsAt(from: Date = new Date()): Date {
  return new Date(from.getTime() + TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000);
}

/**
 * Three ways to pass, checked in order: (1) Stripe reports an active/trialing subscription; (2) `trialEndsAt` is null — the grandfathering case
 * for every organisation that existed before this column, never auto-expired; (3) `trialEndsAt` is set but still in the future. Anything else fails.
 */
export function hasProductAccess(org: OrganizationAccessState, now: Date = new Date()): boolean {
  return resolvePhase(
    { plan: null, subscriptionStatus: org.subscriptionStatus, trialEndsAt: org.trialEndsAt, currentPeriodEnd: null, cancelAtPeriodEnd: false, pastDueSince: null, subscriptionEmployees: null, billingMode: 'DIRECT', partnerPlan: null, partnerSeatCap: null, orgStatus: 'ACTIVE' },
    now,
  ).hasAccess;
}
