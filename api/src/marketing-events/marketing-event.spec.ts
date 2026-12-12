import { MarketingEventError, validateMarketingEvent } from './marketing-event';

const sid = 'a1b2c3d4-e5f6-7890';
const base = (over: Record<string, unknown> = {}) => ({ name: 'page_view', sessionId: sid, ...over });

describe('validateMarketingEvent', () => {
  it('accepts a bare page_view with no properties', () => {
    expect(validateMarketingEvent(base())).toEqual({ name: 'page_view', path: null, referrer: null, sessionId: sid, properties: {} });
  });

  it('accepts path and referrer when provided', () => {
    const result = validateMarketingEvent(base({ path: '/tarification', referrer: 'https://google.com' }));
    expect(result.path).toBe('/tarification');
    expect(result.referrer).toBe('https://google.com');
  });

  it('rejects an unknown event name', () => {
    expect(() => validateMarketingEvent(base({ name: 'something_else' }))).toThrow(MarketingEventError);
  });

  it('rejects a missing or malformed sessionId', () => {
    expect(() => validateMarketingEvent(base({ sessionId: undefined }))).toThrow(MarketingEventError);
    expect(() => validateMarketingEvent(base({ sessionId: '<script>' }))).toThrow(MarketingEventError);
  });

  it('rejects anything that is not a plain object', () => {
    for (const bad of [null, undefined, 'x', 42, []]) {
      expect(() => validateMarketingEvent(bad)).toThrow(MarketingEventError);
    }
  });

  it('accepts pricing_cta_clicked with its whitelisted properties', () => {
    const result = validateMarketingEvent(base({ name: 'pricing_cta_clicked', properties: { plan: 'pro', employees: 50, billing: 'annual' } }));
    expect(result.properties).toEqual({ plan: 'pro', employees: 50, billing: 'annual' });
  });

  it('rejects an invalid plan id or billing period on pricing_cta_clicked', () => {
    expect(() => validateMarketingEvent(base({ name: 'pricing_cta_clicked', properties: { plan: 'enterprise' } }))).toThrow(MarketingEventError);
    expect(() => validateMarketingEvent(base({ name: 'pricing_cta_clicked', properties: { billing: 'weekly' } }))).toThrow(MarketingEventError);
  });

  it('rejects a property not whitelisted for that event — the whole point of the closed list', () => {
    expect(() => validateMarketingEvent(base({ name: 'page_view', properties: { plan: 'pro' } }))).toThrow(MarketingEventError);
    expect(() => validateMarketingEvent(base({ name: 'signup_succeeded', properties: { email: 'x@example.com' } }))).toThrow(MarketingEventError);
  });

  it('accepts signup_failed with a short reason string', () => {
    const result = validateMarketingEvent(base({ name: 'signup_failed', properties: { reason: 'email already used' } }));
    expect(result.properties.reason).toBe('email already used');
  });

  it('rejects an oversized path, referrer or reason', () => {
    expect(() => validateMarketingEvent(base({ path: 'x'.repeat(301) }))).toThrow(MarketingEventError);
    expect(() => validateMarketingEvent(base({ referrer: 'x'.repeat(301) }))).toThrow(MarketingEventError);
    expect(() => validateMarketingEvent(base({ name: 'signup_failed', properties: { reason: 'x'.repeat(201) } }))).toThrow(MarketingEventError);
  });
});

describe('studio demonstration events (2026-12-12)', () => {
  const base = { sessionId: 'abcdef12-3456-7890-abcd-ef1234567890', path: '/produits/simulation' };
  it('accepts the first use with its kind, and the CTA with whether the e-mail was personalised', () => {
    expect(validateMarketingEvent({ ...base, name: 'studio_demo_used', properties: { action: 'company' } }).properties).toEqual({ action: 'company' });
    expect(validateMarketingEvent({ ...base, name: 'studio_demo_cta_clicked', properties: { personalised: true } }).properties).toEqual({ personalised: true });
  });
  it('never accepts free text: an unknown action, a typed company, a non-boolean', () => {
    expect(() => validateMarketingEvent({ ...base, name: 'studio_demo_used', properties: { action: 'Acme SAS' } })).toThrow();
    expect(() => validateMarketingEvent({ ...base, name: 'studio_demo_used', properties: { company: 'Acme' } })).toThrow();
    expect(() => validateMarketingEvent({ ...base, name: 'studio_demo_cta_clicked', properties: { personalised: 'yes' } })).toThrow();
  });
});


describe('guided tour events (2026-12-12)', () => {
  const base = { sessionId: 'abcdef12-3456-7890-abcd-ef1234567890', path: '/produits/simulation' };
  it('accepts a start with its chapter, the end, and a call to action with whether the tour was finished', () => {
    expect(validateMarketingEvent({ ...base, name: 'simulation_tour_started', properties: { chapter: 'scenario' } }).properties).toEqual({ chapter: 'scenario' });
    expect(validateMarketingEvent({ ...base, name: 'simulation_tour_finished', properties: {} }).name).toBe('simulation_tour_finished');
    expect(validateMarketingEvent({ ...base, name: 'simulation_tour_cta_clicked', properties: { cta: 'signup', completed: true } }).properties).toEqual({ cta: 'signup', completed: true });
  });
  it('never accepts anything else: an unknown chapter or call to action, free text, an extra property', () => {
    expect(() => validateMarketingEvent({ ...base, name: 'simulation_tour_started', properties: { chapter: 'admin' } })).toThrow();
    expect(() => validateMarketingEvent({ ...base, name: 'simulation_tour_cta_clicked', properties: { cta: 'https://evil.example', completed: true } })).toThrow();
    expect(() => validateMarketingEvent({ ...base, name: 'simulation_tour_cta_clicked', properties: { cta: 'quote', completed: 'yes' } })).toThrow();
    expect(() => validateMarketingEvent({ ...base, name: 'simulation_tour_finished', properties: { email: 'a@b.c' } })).toThrow();
  });
});
