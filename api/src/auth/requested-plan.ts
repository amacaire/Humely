// What a visitor configured on /tarification's calculator before clicking through to /signup — see
// db/schema.ts's doc comment on `organizations.requestedPlan` for why this exists and what it is NOT (a
// subscription). Pure and dependency-free on purpose (same discipline as training/course-content.ts and
// marketing-events/marketing-event.ts): Jest can unit-test it directly without loading a decorated Nest class.
//
// Deliberately permissive, not strict: signup must never fail because of a stray or tampered query
// parameter. An unrecognized value is silently dropped (the organization is simply created with no
// requested plan), never a rejected signup — see auth.controller.ts's SignupDto, which accepts these three
// fields as loosely-typed so a malformed one can't 400 the whole request before it even reaches this function.

export const REQUESTED_PLAN_IDS = ['essentiel', 'pro', 'entreprise'] as const;
export const REQUESTED_BILLING_PERIODS = ['monthly', 'annual'] as const;

const MAX_EMPLOYEES = 1_000_000;

export type RequestedPlan = { plan: (typeof REQUESTED_PLAN_IDS)[number]; employees: number | null; billing: (typeof REQUESTED_BILLING_PERIODS)[number] | null; requestedAt: string };

export function sanitizeRequestedPlan(input: { plan?: unknown; employees?: unknown; billing?: unknown } | null | undefined, now: Date = new Date()): RequestedPlan | null {
  if (typeof input !== 'object' || input === null) return null;
  if (typeof input.plan !== 'string' || !(REQUESTED_PLAN_IDS as readonly string[]).includes(input.plan)) return null;
  const employees = typeof input.employees === 'number' && Number.isInteger(input.employees) && input.employees > 0 && input.employees <= MAX_EMPLOYEES ? input.employees : null;
  const billing = typeof input.billing === 'string' && (REQUESTED_BILLING_PERIODS as readonly string[]).includes(input.billing) ? (input.billing as (typeof REQUESTED_BILLING_PERIODS)[number]) : null;
  return { plan: input.plan as (typeof REQUESTED_PLAN_IDS)[number], employees, billing, requestedAt: now.toISOString() };
}
