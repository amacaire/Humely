// Compatibility view over the commercial catalogue and pricing engine (commercial/*). It used to be a hand-kept mirror of the web price file; it is now
// a few lines that ask the one engine, so there is nothing left to keep in sync by hand. New code should import from `../commercial/*` directly.
import { ACTIVE_PRICE_BOOK, PLAN_MARKETING, SELF_SERVE_PLAN_IDS, priceBook, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';
import { HARD_MAX_EMPLOYEES, quote } from '../commercial/pricing-engine';

export type PlanId = SelfServePlanId;
export type { BillingPeriod };

export const MIN_EMPLOYEES = priceBook(ACTIVE_PRICE_BOOK).minEmployees;
export const MAX_EMPLOYEES = HARD_MAX_EMPLOYEES;
export const ANNUAL_MONTHS_OFFERED = priceBook(ACTIVE_PRICE_BOOK).annualMonthsOffered;
export const BILLED_MONTHS_ANNUAL = 12 - ANNUAL_MONTHS_OFFERED;

/** The first tier's rate and the floor of the ACTIVE book, in euros: what the flat grid used to be. Informational; amounts are computed by the engine. */
export const PRICING_PLANS = SELF_SERVE_PLAN_IDS.map((id) => {
  const price = priceBook(ACTIVE_PRICE_BOOK).plans[id];
  return { id, name: PLAN_MARKETING[id].name, perEmployee: price.tiers[0].unitCents / 100, minimum: price.floorCents / 100 };
});

export function planById(id: PlanId) {
  const plan = PRICING_PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Offre inconnue : ${id}`);
  return plan;
}

/** What Stripe charges per billing cycle, in euro cents: the engine's `chargeCents`. `bookVersion` defaults to the active book. */
export function chargeAmountCents(planId: PlanId, employees: number, billing: BillingPeriod, bookVersion?: string | null): number {
  planById(planId);
  return quote({ plan: planId, employees, billing, bookVersion }).chargeCents;
}
