import { subscriptionToColumns, type SubscriptionLike } from './subscription-sync';

const NOW = new Date('2026-11-07T10:00:00Z');
const sub = (over: Partial<SubscriptionLike> = {}, unit = 20_000): SubscriptionLike => ({
  id: 'sub_1', customer: 'cus_1', status: 'active', cancel_at_period_end: false,
  metadata: { organizationId: 'org_1', plan: 'essentiel', billing: 'monthly', employees: '100', catalogVersion: 'v1' },
  items: { data: [{ id: 'si_1', current_period_end: 1_800_000_000, price: { unit_amount: unit, recurring: { interval: 'month' } } }] },
  ...over,
});

describe('billing/subscription-sync — what Stripe says becomes the organisation\'s columns', () => {
  it('maps a healthy subscription, with the paid headcount and the price book it was signed under', () => {
    const { columns, warnings } = subscriptionToColumns(sub(), { pastDueSince: null }, NOW);
    expect(columns).toMatchObject({ stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1', subscriptionStatus: 'active', subscriptionPlan: 'essentiel', subscriptionBilling: 'monthly', subscriptionEmployees: 100, subscriptionCatalogVersion: 'v1', subscriptionCancelAtPeriodEnd: false, pastDueSince: null });
    expect(columns.subscriptionCurrentPeriodEnd?.getTime()).toBe(1_800_000_000_000);
    expect(warnings).toEqual([]); // 100 × 2 € = 200 € = 20 000 centimes: Stripe and the engine agree
  });

  it('flags an amount the catalogue does not explain (a manual edit in the Stripe dashboard) instead of staying silent', () => {
    const { warnings, columns } = subscriptionToColumns(sub({}, 15_000), { pastDueSince: null }, NOW);
    expect(warnings.map((w) => w.code)).toEqual(['AMOUNT_MISMATCH']);
    expect(columns.subscriptionEmployees).toBe(100); // the cap stays what the customer paid for
  });

  it('never trusts an invalid headcount: no cap rather than a wrong one', () => {
    for (const employees of ['abc', '0', '-3', '1.5', '', '99999999']) {
      const { columns, warnings } = subscriptionToColumns(sub({ metadata: { organizationId: 'o', plan: 'pro', billing: 'monthly', employees } }), { pastDueSince: null }, NOW);
      expect(columns.subscriptionEmployees).toBeNull();
      expect(warnings.some((w) => w.code === 'EMPLOYEES_INVALID')).toBe(true);
    }
  });

  it('ignores an unknown plan (a hand-edited metadata) and says so', () => {
    const { columns, warnings } = subscriptionToColumns(sub({ metadata: { organizationId: 'o', plan: 'platinum', billing: 'monthly', employees: '10' } }), { pastDueSince: null }, NOW);
    expect(columns.subscriptionPlan).toBeNull();
    expect(warnings.some((w) => w.code === 'PLAN_UNKNOWN')).toBe(true);
  });

  it('falls back on the price interval when the billing metadata is missing', () => {
    const annual = sub({ metadata: { organizationId: 'o', plan: 'pro', employees: '10' }, items: { data: [{ id: 'i', price: { unit_amount: 1, recurring: { interval: 'year' } } }] } });
    expect(subscriptionToColumns(annual, { pastDueSince: null }, NOW).columns.subscriptionBilling).toBe('annual');
  });

  it('a subscription without a book version is read as v1 (everything sold before versioning)', () => {
    const { columns } = subscriptionToColumns(sub({ metadata: { organizationId: 'o', plan: 'essentiel', billing: 'monthly', employees: '100' } }), { pastDueSince: null }, NOW);
    expect(columns.subscriptionCatalogVersion).toBe('v1');
  });

  it('starts the payment grace on the FIRST past_due and keeps its start while the state persists', () => {
    const first = subscriptionToColumns(sub({ status: 'past_due' }), { pastDueSince: null }, NOW).columns.pastDueSince;
    expect(first?.getTime()).toBe(NOW.getTime());
    const earlier = new Date('2026-11-01T00:00:00Z');
    expect(subscriptionToColumns(sub({ status: 'past_due' }), { pastDueSince: earlier }, NOW).columns.pastDueSince?.getTime()).toBe(earlier.getTime());
  });

  it('ends the grace as soon as Stripe reports any other state', () => {
    expect(subscriptionToColumns(sub({ status: 'active' }), { pastDueSince: new Date('2026-11-01T00:00:00Z') }, NOW).columns.pastDueSince).toBeNull();
    expect(subscriptionToColumns(sub({ status: 'canceled' }), { pastDueSince: new Date('2026-11-01T00:00:00Z') }, NOW).columns.pastDueSince).toBeNull();
  });

  it('records a cancellation scheduled for the end of the period', () => {
    expect(subscriptionToColumns(sub({ cancel_at_period_end: true }), { pastDueSince: null }, NOW).columns.subscriptionCancelAtPeriodEnd).toBe(true);
  });

  it('accepts a customer given as an expanded object', () => {
    expect(subscriptionToColumns(sub({ customer: { id: 'cus_9' } }), { pastDueSince: null }, NOW).columns.stripeCustomerId).toBe('cus_9');
  });

  it('reports the schedule attached to the subscription (a change waiting for the renewal), by id or expanded, and none otherwise', () => {
    expect(subscriptionToColumns(sub({ schedule: 'sub_sched_1' }), { pastDueSince: null }, NOW).columns.stripeSubscriptionScheduleId).toBe('sub_sched_1');
    expect(subscriptionToColumns(sub({ schedule: { id: 'sub_sched_2' } }), { pastDueSince: null }, NOW).columns.stripeSubscriptionScheduleId).toBe('sub_sched_2');
    expect(subscriptionToColumns(sub(), { pastDueSince: null }, NOW).columns.stripeSubscriptionScheduleId).toBeNull();
  });
});
