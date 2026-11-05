// Server-side mirror of web/src/lib/pricing.ts's PRICING_PLANS + estimatePrice — kept in sync by hand, same
// discipline already applied everywhere else two packages need the same shape (course-content.ts, the
// marketing-event whitelist). This copy exists for ONE reason: a Stripe Checkout Session's price must be
// computed by the SERVER from (plan, employees, billing), never accepted as a number from the client — a
// visitor controls their own browser, so a client-supplied amount can never be trusted for anything that
// charges a card. If you change a price on the web side, change it here too, in the same commit.

export type PlanId = 'essentiel' | 'pro' | 'academie';
export type BillingPeriod = 'monthly' | 'annual';

type Plan = { id: PlanId; name: string; perEmployee: number; minimum: number };

// 'academie' (PROVISOIRE, voir web/src/lib/pricing.ts) is the only standalone, single-module offer —
// see modules/plan-modules.ts for what it actually grants. Essentiel/Pro remain the full three-module
// bundle at two support/automation tiers, unchanged.
export const PRICING_PLANS: Plan[] = [
  { id: 'essentiel', name: 'Essentiel', perEmployee: 2, minimum: 39 },
  { id: 'pro', name: 'Pro', perEmployee: 4, minimum: 79 },
  { id: 'academie', name: 'Académie', perEmployee: 1, minimum: 19 },
];

export const ANNUAL_MONTHS_OFFERED = 2;
export const BILLED_MONTHS_ANNUAL = 12 - ANNUAL_MONTHS_OFFERED;

export const MIN_EMPLOYEES = 1;
export const MAX_EMPLOYEES = 10_000;

export function planById(id: PlanId): Plan {
  const plan = PRICING_PLANS.find((p) => p.id === id);
  if (!plan) throw new Error(`Offre inconnue : ${id}`);
  return plan;
}

function clampEmployees(n: number): number {
  if (!Number.isFinite(n)) return MIN_EMPLOYEES;
  return Math.min(MAX_EMPLOYEES, Math.max(MIN_EMPLOYEES, Math.round(n)));
}

/** What Stripe actually charges per billing cycle, in whole euro cents (Stripe's `unit_amount` is always the
 * smallest currency unit). Mirrors estimatePrice()'s baseMonthly/chargePerCycle exactly — same minimum-fee
 * floor, same "one annual charge covers BILLED_MONTHS_ANNUAL months" rule. */
export function chargeAmountCents(planId: PlanId, employeesInput: number, billing: BillingPeriod): number {
  const plan = planById(planId);
  const employees = clampEmployees(employeesInput);
  const baseMonthly = Math.max(plan.minimum, plan.perEmployee * employees);
  const chargeEuros = billing === 'monthly' ? baseMonthly : baseMonthly * BILLED_MONTHS_ANNUAL;
  return Math.round(chargeEuros * 100);
}
