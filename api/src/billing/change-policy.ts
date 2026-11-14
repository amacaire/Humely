// WHEN a change to a running subscription takes effect. Pure (no framework, no database) so the rules are unit-tested, and applied by BillingService.
//
// Founder decisions: an ADDED collaborator (or a higher plan) is charged pro rata from the day of the change, the customer seeing the exact amount before
// confirming; anything that LOWERS what the customer pays (fewer collaborators, a lower plan, a switch from annual to monthly) takes effect at the next
// renewal, with no credit: what was paid for the period stays valid until its end (the rights, the seat cap) and no refund is made on a period that has started.
import type { BillingPeriod } from '../commercial/catalog';

export type Timing = 'IMMEDIATE' | 'AT_RENEWAL';
export type PricePoint = { baseMonthlyCents: number; billing: BillingPeriod };

/** `current` is null when the state we hold cannot be priced (then the change is treated as immediate and Stripe's own preview shows the figure before anyone confirms). */
export function changeTiming(current: PricePoint | null, next: PricePoint): Timing {
  if (current === null) return 'IMMEDIATE';
  if (current.billing === 'annual' && next.billing === 'monthly') return 'AT_RENEWAL';
  return next.baseMonthlyCents < current.baseMonthlyCents ? 'AT_RENEWAL' : 'IMMEDIATE';
}
