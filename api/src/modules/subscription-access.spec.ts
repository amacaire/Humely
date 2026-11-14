import { computeTrialEndsAt, hasProductAccess, TRIAL_PERIOD_DAYS } from './subscription-access';

describe('hasProductAccess', () => {
  const now = new Date('2026-01-15T00:00:00Z');

  it('grants access when the subscription is active', () => {
    expect(hasProductAccess({ subscriptionStatus: 'active', trialEndsAt: null }, now)).toBe(true);
  });

  it('grants access when the subscription is trialing (Stripe-side trial)', () => {
    expect(hasProductAccess({ subscriptionStatus: 'trialing', trialEndsAt: null }, now)).toBe(true);
  });

  it('denies access for a past_due or canceled subscription once the consultation period has lapsed too', () => {
    const past = new Date('2025-10-01T00:00:00Z');
    expect(hasProductAccess({ subscriptionStatus: 'past_due', trialEndsAt: past }, now)).toBe(false);
    expect(hasProductAccess({ subscriptionStatus: 'canceled', trialEndsAt: past }, now)).toBe(false);
  });

  it('grandfathers an organization with no trialEndsAt at all (pre-existing organizations)', () => {
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: null }, now)).toBe(true);
    expect(hasProductAccess({ subscriptionStatus: 'canceled', trialEndsAt: null }, now)).toBe(true);
  });

  it('grants access to a new organization still inside its grace period', () => {
    const future = new Date('2026-01-20T00:00:00Z');
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: future }, now)).toBe(true);
  });

  it('keeps the data consultable for 30 days after the trial (read-only: the guards refuse every write)', () => {
    const past = new Date('2026-01-10T00:00:00Z');
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: past }, now)).toBe(true);
  });

  it('denies access once the 30 days of consultation are over', () => {
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: new Date('2025-12-10T00:00:00Z') }, now)).toBe(false);
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: new Date('2025-12-16T00:00:00Z') }, now)).toBe(false); // exactly 30 days: over
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: new Date('2025-12-17T00:00:00Z') }, now)).toBe(true);
  });

  it('treats the trialEndsAt boundary itself as the start of the consultation period, not as a still-open trial', () => {
    expect(hasProductAccess({ subscriptionStatus: null, trialEndsAt: now }, now)).toBe(true);
  });
});

describe('computeTrialEndsAt', () => {
  it('adds exactly TRIAL_PERIOD_DAYS days to the given date', () => {
    const from = new Date('2026-01-01T00:00:00Z');
    const result = computeTrialEndsAt(from);
    expect(result.getTime() - from.getTime()).toBe(TRIAL_PERIOD_DAYS * 24 * 60 * 60 * 1000);
  });
});
