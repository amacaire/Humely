import { buildCheckoutParams, buildSchedulePhases, buildSubscriptionUpdateParams, portalConfigurationParams, portalSessionParams, productName, subscriptionMetadata } from './stripe-params';
import { quote } from '../commercial/pricing-engine';

const base = { organizationId: 'org_1', customerId: 'cus_1', appBaseUrl: 'https://app.example.test', automaticTax: false, bookVersion: 'v1' };

describe('billing/stripe-params — nothing sent to Stripe comes from the browser', () => {
  it('Checkout charges exactly what the engine says, monthly and annual', () => {
    for (const billing of ['monthly', 'annual'] as const) {
      const { q, params } = buildCheckoutParams({ ...base, plan: 'pro', employees: 37, billing });
      const expected = quote({ plan: 'pro', employees: 37, billing, bookVersion: 'v1' }).chargeCents;
      expect(q.chargeCents).toBe(expected);
      expect(params.line_items[0].price_data.unit_amount).toBe(expected);
      expect(params.line_items[0].price_data.recurring.interval).toBe(billing === 'monthly' ? 'month' : 'year');
    }
  });
  it('clamps a hostile headcount before pricing it', () => {
    const { params } = buildCheckoutParams({ ...base, plan: 'essentiel', employees: 999_999_999, billing: 'monthly' });
    expect(params.line_items[0].price_data.unit_amount).toBe(10_000 * 200);
    expect(params.subscription_data.metadata.employees).toBe('10000');
  });
  it('records the paid headcount, the plan and the price book on the subscription', () => {
    const { params } = buildCheckoutParams({ ...base, plan: 'essentiel', employees: 12, billing: 'annual' });
    expect(params.subscription_data.metadata).toEqual({ organizationId: 'org_1', plan: 'essentiel', billing: 'annual', employees: '12', catalogVersion: 'v1' });
  });
  it('collects what a valid B2B invoice needs, and states the terms plainly', () => {
    const { params } = buildCheckoutParams({ ...base, plan: 'pro', employees: 30, billing: 'monthly' });
    expect(params.billing_address_collection).toBe('required');
    expect(params.tax_id_collection.enabled).toBe(true);
    expect(params.custom_text.submit.message).toContain('résilier à tout moment');
    expect(params.line_items[0].price_data.tax_behavior).toBe('exclusive');
  });
  it('turns automatic tax on only when configured', () => {
    expect('automatic_tax' in buildCheckoutParams({ ...base, plan: 'pro', employees: 30, billing: 'monthly' }).params).toBe(false);
    expect(buildCheckoutParams({ ...base, automaticTax: true, plan: 'pro', employees: 30, billing: 'monthly' }).params).toMatchObject({ automatic_tax: { enabled: true } });
  });
  it('shows the promotion-code field only when the platform turns it on', () => {
    expect('allow_promotion_codes' in buildCheckoutParams({ ...base, plan: 'pro', employees: 30, billing: 'monthly' }).params).toBe(false);
    expect(buildCheckoutParams({ ...base, allowPromotionCodes: true, plan: 'pro', employees: 30, billing: 'monthly' }).params).toMatchObject({ allow_promotion_codes: true });
  });
  it('names the product after what is bought', () => {
    expect(productName('pro', 1, 'monthly')).toBe('Humely Pro — 1 collaborateur (mensuel)');
    expect(productName('essentiel', 25, 'annual')).toBe('Humely Essentiel — 25 collaborateurs (annuel)');
  });
  it('a subscription change reprices with the price book the customer signed, and follows the configured proration', () => {
    const { q, params } = buildSubscriptionUpdateParams({ plan: 'pro', employees: 60, billing: 'monthly', bookVersion: 'v1', organizationId: 'org_1', subscriptionItemId: 'si_1', productId: 'prod_1' });
    expect(q.chargeCents).toBe(60 * 400);
    expect(params.items[0]).toMatchObject({ id: 'si_1', price_data: { unit_amount: 60 * 400, product: 'prod_1' } });
    expect(params.proration_behavior).toBe('create_prorations');
    expect(params.metadata.employees).toBe('60');
  });
  it('metadata is plain strings (Stripe rejects anything else)', () => {
    const m = subscriptionMetadata({ organizationId: 'o', plan: 'pro', billing: 'monthly', employees: 5, bookVersion: 'v1' });
    for (const v of Object.values(m)) expect(typeof v).toBe('string');
  });
});

describe('billing/stripe-params — payment methods and the customer portal', () => {
  it('Checkout offers card and SEPA direct debit', () => {
    const { params } = buildCheckoutParams({ ...base, plan: 'pro', employees: 20, billing: 'monthly' });
    expect(params.payment_method_types).toEqual(['card', 'sepa_debit']);
  });
  it('an immediate update (an increase) is prorated by the configured rule', () => {
    const input = { plan: 'pro' as const, employees: 20, billing: 'monthly' as const, bookVersion: 'v1', organizationId: 'org_1', subscriptionItemId: 'si_1', productId: 'prod_1' };
    expect(buildSubscriptionUpdateParams(input).params.proration_behavior).toBe('create_prorations');
  });
  it('a change at the renewal keeps the running phase as it is, then one phase at the new price, with nothing prorated', () => {
    const { q, params } = buildSchedulePhases({ current: { startDate: 1_000, endDate: 2_000, priceId: 'price_1', metadata: { plan: 'pro', employees: '25' } }, plan: 'essentiel', employees: 12, billing: 'annual', bookVersion: 'v1', organizationId: 'org_1', productId: 'prod_9' });
    expect(params.proration_behavior).toBe('none');
    expect(params.end_behavior).toBe('release');
    expect(params.phases[0]).toEqual({ items: [{ price: 'price_1', quantity: 1 }], start_date: 1_000, end_date: 2_000, metadata: { plan: 'pro', employees: '25' } });
    const next = params.phases[1];
    expect(next.iterations).toBe(1);
    expect(next.items[0].price_data.unit_amount).toBe(q.chargeCents);
    expect(next.items[0].price_data.recurring.interval).toBe('year');
    expect(next.metadata).toEqual({ organizationId: 'org_1', plan: 'essentiel', billing: 'annual', employees: '12', catalogVersion: 'v1' });
  });
  it('the portal offers the payment method, the invoices, the billing details and the cancellation at the period end — never the change of plan', () => {
    const f = portalConfigurationParams({ returnUrl: 'https://app.example.test/settings' }).features;
    expect(f.payment_method_update.enabled).toBe(true);
    expect(f.invoice_history.enabled).toBe(true);
    expect(f.subscription_cancel).toMatchObject({ enabled: true, mode: 'at_period_end' });
    expect(f.subscription_update.enabled).toBe(false);
    expect(f.subscription_pause.enabled).toBe(false);
  });
  it('a portal session uses the configuration only when one is set', () => {
    expect(portalSessionParams({ customerId: 'cus_1', returnUrl: 'https://x.test' })).toEqual({ customer: 'cus_1', return_url: 'https://x.test' });
    expect(portalSessionParams({ customerId: 'cus_1', returnUrl: 'https://x.test', configurationId: 'bpc_1' })).toMatchObject({ configuration: 'bpc_1' });
  });
});
