// Pure builders for the parameters sent to Stripe. Every amount comes from the pricing engine (the SAME function the pricing page calls), every customer
// input is validated first: a visitor controls their browser, so no price, plan name or quantity is ever taken from a request as given.
import { COMMERCIAL_RULES, PLAN_MARKETING, type BillingPeriod, type SelfServePlanId } from '../commercial/catalog';
import { quote } from '../commercial/pricing-engine';

export type CheckoutInput = { plan: SelfServePlanId; employees: number; billing: BillingPeriod; bookVersion: string; organizationId: string; customerId: string; appBaseUrl: string; automaticTax: boolean; allowPromotionCodes?: boolean };

export function productName(plan: SelfServePlanId, employees: number, billing: BillingPeriod): string {
  return `Humely ${PLAN_MARKETING[plan].name} — ${employees} collaborateur${employees > 1 ? 's' : ''} (${billing === 'monthly' ? 'mensuel' : 'annuel'})`;
}

export function subscriptionMetadata(i: { organizationId: string; plan: SelfServePlanId; billing: BillingPeriod; employees: number; bookVersion: string }): Record<string, string> {
  return { organizationId: i.organizationId, plan: i.plan, billing: i.billing, employees: String(i.employees), catalogVersion: i.bookVersion };
}

export function buildCheckoutParams(i: CheckoutInput) {
  const q = quote({ plan: i.plan, employees: i.employees, billing: i.billing, bookVersion: i.bookVersion });
  return {
    q,
    params: {
      mode: 'subscription' as const,
      customer: i.customerId,
      client_reference_id: i.organizationId,
      line_items: [{
        quantity: 1,
        price_data: {
          currency: 'eur',
          unit_amount: q.chargeCents,
          // Prices are shown excluding VAT; with automatic tax on, Stripe adds the VAT the customer owes at checkout.
          tax_behavior: 'exclusive' as const,
          recurring: { interval: i.billing === 'monthly' ? ('month' as const) : ('year' as const) },
          product_data: { name: productName(i.plan, q.employees, i.billing) },
        },
      }],
      subscription_data: { metadata: subscriptionMetadata({ organizationId: i.organizationId, plan: i.plan, billing: i.billing, employees: q.employees, bookVersion: q.bookVersion }) },
      // B2B invoicing: the customer's tax number and billing address are collected so the invoice is a valid one. No card is stored for a trial: there is none.
      billing_address_collection: 'required' as const,
      tax_id_collection: { enabled: true },
      customer_update: { name: 'auto' as const, address: 'auto' as const },
      payment_method_types: [...COMMERCIAL_RULES.paymentMethodTypes],
      ...(i.automaticTax ? { automatic_tax: { enabled: true } } : {}),
      // Promotions are created in the Stripe dashboard (coupons and promotion codes); the field only appears when the platform turns it on. A discount never changes the catalogue price.
      ...(i.allowPromotionCodes ? { allow_promotion_codes: true } : {}),
      custom_text: { submit: { message: `Vous serez facturé ${i.billing === 'monthly' ? 'chaque mois' : 'chaque année'} jusqu'à résiliation. Vous pouvez résilier à tout moment ; l'abonnement reste actif jusqu'à la fin de la période payée.` } },
      success_url: `${i.appBaseUrl}/settings/organization/subscription?checkout=success`,
      cancel_url: `${i.appBaseUrl}/settings/organization/subscription?checkout=cancelled`,
    },
  };
}

export type ChangeInput = { plan: SelfServePlanId; employees: number; billing: BillingPeriod; bookVersion: string; organizationId: string; subscriptionItemId: string; productId: string };

/** Parameters of `subscriptions.update` for a plan, headcount or period change. Proration follows the commercial rule (catalogue), never a default of the SDK. */
export function buildSubscriptionUpdateParams(i: ChangeInput) {
  const q = quote({ plan: i.plan, employees: i.employees, billing: i.billing, bookVersion: i.bookVersion });
  return {
    q,
    params: {
      items: [{
        id: i.subscriptionItemId,
        price_data: { currency: 'eur', unit_amount: q.chargeCents, tax_behavior: 'exclusive' as const, recurring: { interval: i.billing === 'monthly' ? ('month' as const) : ('year' as const) }, product: i.productId },
      }],
      metadata: subscriptionMetadata({ organizationId: i.organizationId, plan: i.plan, billing: i.billing, employees: q.employees, bookVersion: q.bookVersion }),
      proration_behavior: COMMERCIAL_RULES.seatChangeProration,
    },
  };
}

/**
 * The Stripe customer portal is for what the application cannot do better: the card or SEPA mandate, the invoices, the billing details, the cancellation at the end of
 * the period. NOT the change of plan: prices are computed by the application (a dynamic price has no catalogue for the portal to offer), and a change made there would
 * skip the preview and the confirmation. The configuration is created once in Stripe (`stripe-portal-config-cli.ts`) and its id kept in STRIPE_PORTAL_CONFIGURATION_ID.
 */
export function portalConfigurationParams(i: { returnUrl: string }) {
  return {
    business_profile: { headline: 'Humely : gérez votre moyen de paiement et vos factures.' },
    default_return_url: i.returnUrl,
    features: {
      payment_method_update: { enabled: true },
      invoice_history: { enabled: true },
      customer_update: { enabled: true, allowed_updates: ['name', 'address', 'tax_id'] as ('name' | 'address' | 'tax_id')[] },
      subscription_cancel: { enabled: true, mode: 'at_period_end' as const },
      subscription_update: { enabled: false },
      subscription_pause: { enabled: false },
    },
  };
}

export function portalSessionParams(i: { customerId: string; returnUrl: string; configurationId?: string | null }) {
  return { customer: i.customerId, return_url: i.returnUrl, ...(i.configurationId ? { configuration: i.configurationId } : {}) };
}

export type SchedulePhasesInput = {
  /** The running phase, as Stripe created it from the subscription: it is kept as it is until its end. */
  current: { startDate: number; endDate: number; priceId: string; metadata: Record<string, string> };
  plan: SelfServePlanId; employees: number; billing: BillingPeriod; bookVersion: string; organizationId: string; productId: string;
};

/**
 * A change that lowers the price, scheduled for the renewal: the current phase runs unchanged to its end, then ONE phase at the new price, after which the
 * schedule releases and the subscription carries on by itself. `proration_behavior: 'none'`: nothing is credited, nothing is charged before the renewal.
 * The new phase carries the metadata (plan, headcount, price book) the webhook sync reads once it starts.
 */
export function buildSchedulePhases(i: SchedulePhasesInput) {
  const q = quote({ plan: i.plan, employees: i.employees, billing: i.billing, bookVersion: i.bookVersion });
  return {
    q,
    params: {
      end_behavior: 'release' as const,
      proration_behavior: 'none' as const,
      phases: [
        { items: [{ price: i.current.priceId, quantity: 1 }], start_date: i.current.startDate, end_date: i.current.endDate, metadata: i.current.metadata },
        {
          items: [{ price_data: { currency: 'eur', unit_amount: q.chargeCents, tax_behavior: 'exclusive' as const, recurring: { interval: i.billing === 'monthly' ? ('month' as const) : ('year' as const) }, product: i.productId }, quantity: 1 }],
          iterations: 1,
          metadata: subscriptionMetadata({ organizationId: i.organizationId, plan: i.plan, billing: i.billing, employees: q.employees, bookVersion: q.bookVersion }),
        },
      ],
    },
  };
}
