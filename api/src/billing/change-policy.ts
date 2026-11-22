// WHEN a change to a running subscription takes effect. Pure (no framework, no database) so the rules are unit-tested, and applied by BillingService.
//
// Founder decisions: an ADDED collaborator (or a higher plan) is charged pro rata from the day of the change, the customer seeing the exact amount before
// confirming; anything that LOWERS what the customer pays (fewer collaborators, a lower plan, a switch from annual to monthly) takes effect at the next
// renewal, with no credit: what was paid for the period stays valid until its end (the rights, the seat cap) and no refund is made on a period that has started.
import { PLAN_ORDER, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';

export type Timing = 'IMMEDIATE' | 'AT_RENEWAL';
/** `plan` is optional so the timing of a same-plan change can be asked without it; when both sides carry one, a change of plan follows the stricter rules of `planChangeTiming`. */
export type PricePoint = { baseMonthlyCents: number; billing: BillingPeriod; plan?: SelfServePlanId };

/** `current` is null when the state we hold cannot be priced (then the change is treated as immediate and Stripe's own preview shows the figure before anyone confirms). */
export function changeTiming(current: PricePoint | null, next: PricePoint): Timing {
  if (current === null) return 'IMMEDIATE';
  if (current.billing === 'annual' && next.billing === 'monthly') return 'AT_RENEWAL';
  return next.baseMonthlyCents < current.baseMonthlyCents ? 'AT_RENEWAL' : 'IMMEDIATE';
}

/**
 * `MIXED`: a change that raises one thing and lowers another at once (a higher plan with fewer collaborators or a switch to monthly; a lower plan with more collaborators),
 * which no single date can serve: the plan's rights change now while the price drop waits, or the other way round. Refused with a clear message, in two steps:
 * first the plan (or the seats), then the other at the next renewal. Everything else follows `changeTiming`.
 *
 * Why: moving to a higher plan must open its rights NOW, and nothing may be credited on a period already paid (a lower price taking effect now would mean a credit);
 * moving to a lower plan must keep the paid rights until the renewal, so it cannot also raise the headcount now.
 */
export function planChangeTiming(current: PricePoint | null, next: PricePoint): Timing | 'MIXED' {
  if (current === null) return 'IMMEDIATE';
  if (current.plan && next.plan && current.plan !== next.plan) {
    const up = PLAN_ORDER.indexOf(next.plan) > PLAN_ORDER.indexOf(current.plan);
    const lowers = next.baseMonthlyCents < current.baseMonthlyCents || (current.billing === 'annual' && next.billing === 'monthly');
    if (up) return lowers ? 'MIXED' : 'IMMEDIATE';
    return next.baseMonthlyCents > current.baseMonthlyCents ? 'MIXED' : 'AT_RENEWAL';
  }
  return changeTiming(current, next);
}
