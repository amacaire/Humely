import { sanitizeRequestedPlan } from './requested-plan';

const NOW = new Date('2026-01-01T00:00:00.000Z');

describe('sanitizeRequestedPlan', () => {
  it('returns a clean object for a fully valid input', () => {
    expect(sanitizeRequestedPlan({ plan: 'pro', employees: 50, billing: 'annual' }, NOW)).toEqual({
      plan: 'pro',
      employees: 50,
      billing: 'annual',
      requestedAt: NOW.toISOString(),
    });
  });

  it('accepts the Entreprise plan now that it has a published price', () => {
    expect(sanitizeRequestedPlan({ plan: 'entreprise', employees: 300, billing: 'annual' }, NOW)).toMatchObject({ plan: 'entreprise', employees: 300, billing: 'annual' });
  });

  it('returns null when no plan is given at all — no requested plan is recorded', () => {
    expect(sanitizeRequestedPlan({}, NOW)).toBeNull();
    expect(sanitizeRequestedPlan({ employees: 50, billing: 'monthly' }, NOW)).toBeNull();
  });

  it('returns null for an unrecognized plan id, never throws', () => {
    expect(sanitizeRequestedPlan({ plan: 'enterprise' }, NOW)).toBeNull();
    expect(sanitizeRequestedPlan({ plan: '<script>' }, NOW)).toBeNull();
    expect(sanitizeRequestedPlan({ plan: 123 }, NOW)).toBeNull();
  });

  it('keeps a valid plan even when employees/billing are missing or invalid, dropping only the bad field', () => {
    expect(sanitizeRequestedPlan({ plan: 'essentiel' }, NOW)).toEqual({ plan: 'essentiel', employees: null, billing: null, requestedAt: NOW.toISOString() });
    expect(sanitizeRequestedPlan({ plan: 'essentiel', employees: 'fifty', billing: 'weekly' }, NOW)).toEqual({ plan: 'essentiel', employees: null, billing: null, requestedAt: NOW.toISOString() });
    expect(sanitizeRequestedPlan({ plan: 'essentiel', employees: -5 }, NOW)).toEqual({ plan: 'essentiel', employees: null, billing: null, requestedAt: NOW.toISOString() });
    expect(sanitizeRequestedPlan({ plan: 'essentiel', employees: 1.5 }, NOW)).toEqual({ plan: 'essentiel', employees: null, billing: null, requestedAt: NOW.toISOString() });
  });

  it('never throws on a hostile or malformed input shape', () => {
    for (const bad of [null, undefined, {}, { plan: null }, { plan: {} }, { plan: [] }]) {
      expect(() => sanitizeRequestedPlan(bad as never, NOW)).not.toThrow();
    }
  });
});
