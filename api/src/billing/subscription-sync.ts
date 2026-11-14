// Pure: what a Stripe subscription means for an organisation's commercial columns. The webhook handler and every "refresh from Stripe" path use this
// single mapping, so the database can only ever hold what Stripe itself reports (never what the browser claims), validated against the catalogue.
import { BILLING_PERIODS, SELF_SERVE_PLAN_IDS, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';
import { HARD_MAX_EMPLOYEES, quote } from '../commercial/pricing-engine';

/** The fields of a Stripe.Subscription we read (kept structural so tests need no SDK object). */
export type SubscriptionLike = {
  id: string;
  customer: string | { id: string };
  status: string;
  cancel_at_period_end?: boolean | null;
  metadata?: Record<string, string> | null;
  /** The id of the schedule attached to the subscription, when a change is waiting for the renewal. */
  schedule?: string | { id: string } | null;
  items: { data: Array<{ id: string; current_period_end?: number | null; price?: { unit_amount?: number | null; recurring?: { interval?: string | null } | null } | null }> };
};

export type OrgCommercialColumns = {
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  subscriptionStatus: string;
  subscriptionPlan: SelfServePlanId | null;
  subscriptionBilling: BillingPeriod | null;
  subscriptionCurrentPeriodEnd: Date | null;
  subscriptionCancelAtPeriodEnd: boolean;
  subscriptionEmployees: number | null;
  subscriptionCatalogVersion: string | null;
  pastDueSince: Date | null;
  stripeSubscriptionScheduleId: string | null;
};

export type SyncWarning = { code: 'PLAN_UNKNOWN' | 'EMPLOYEES_INVALID' | 'AMOUNT_MISMATCH'; message: string };

const isPlan = (v: unknown): v is SelfServePlanId => typeof v === 'string' && (SELF_SERVE_PLAN_IDS as readonly string[]).includes(v);
const isBilling = (v: unknown): v is BillingPeriod => typeof v === 'string' && (BILLING_PERIODS as readonly string[]).includes(v);

export function subscriptionToColumns(subscription: SubscriptionLike, previous: { pastDueSince: Date | null }, now: Date = new Date()): { columns: OrgCommercialColumns; warnings: SyncWarning[] } {
  const warnings: SyncWarning[] = [];
  const meta = subscription.metadata ?? {};
  const item = subscription.items.data[0];
  const plan = isPlan(meta.plan) ? meta.plan : null;
  if (!plan) warnings.push({ code: 'PLAN_UNKNOWN', message: `Abonnement ${subscription.id} : offre « ${meta.plan ?? 'absente'} » inconnue du catalogue.` });
  const billing = isBilling(meta.billing) ? meta.billing : item?.price?.recurring?.interval === 'year' ? 'annual' : item?.price?.recurring?.interval === 'month' ? 'monthly' : null;

  const parsed = Number(meta.employees);
  const employees = Number.isInteger(parsed) && parsed >= 1 && parsed <= HARD_MAX_EMPLOYEES ? parsed : null;
  if (employees === null) warnings.push({ code: 'EMPLOYEES_INVALID', message: `Abonnement ${subscription.id} : effectif « ${meta.employees ?? 'absent'} » invalide, aucun plafond appliqué.` });

  const bookVersion = meta.catalogVersion ?? null;
  // Integrity: what Stripe actually charges must be what our engine computes for what the metadata claims. A manual edit in the Stripe dashboard
  // (a negotiated price, a typo) is allowed but never silent: it is reported so that a person decides, and the cap stays what the customer paid for.
  if (plan && billing && employees !== null && item?.price?.unit_amount != null) {
    const expected = quote({ plan, employees, billing, bookVersion }).chargeCents;
    if (expected !== item.price.unit_amount) warnings.push({ code: 'AMOUNT_MISMATCH', message: `Abonnement ${subscription.id} : Stripe facture ${item.price.unit_amount} centimes, le catalogue calcule ${expected} pour ${employees} collaborateurs (${plan}, ${billing}).` });
  }

  // Payment grace starts the first time Stripe says past_due and ends when it says anything else.
  const pastDueSince = subscription.status === 'past_due' ? previous.pastDueSince ?? now : null;

  return {
    columns: {
      stripeCustomerId: typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id,
      stripeSubscriptionId: subscription.id,
      subscriptionStatus: subscription.status,
      subscriptionPlan: plan,
      subscriptionBilling: billing,
      subscriptionCurrentPeriodEnd: item?.current_period_end ? new Date(item.current_period_end * 1000) : null,
      subscriptionCancelAtPeriodEnd: Boolean(subscription.cancel_at_period_end),
      subscriptionEmployees: employees,
      subscriptionCatalogVersion: bookVersion ?? (plan ? 'v1' : null),
      pastDueSince,
      stripeSubscriptionScheduleId: typeof subscription.schedule === 'string' ? subscription.schedule : subscription.schedule?.id ?? null,
    },
    warnings,
  };
}
