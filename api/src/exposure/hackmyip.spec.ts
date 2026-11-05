import {
  DEFAULT_EXPOSURE_SETTINGS, EXPOSURE_V1, buildLookupUrl, compareExposure, isCheckableEmail, isDue, levelOf, nextCheckAfter, parseLookup, sanitizeExposureSettings,
} from './hackmyip';

const ok = (data: Record<string, unknown>) => ({ success: true, data: { status: 'checked', ...data } });
const NOW = new Date('2026-09-26T10:00:00Z');

describe('HackMyIP lookup — reading an answer', () => {
  it('reads a checked answer with breaches, services, level and password exposure', () => {
    const r = parseLookup(200, ok({ breaches: 3, services: ['Adobe', 'LinkedIn', 'MyFitnessPal'], risk: { score: 65, level: 'high' }, passwords: { plain_text: 1, weak_hash: 2, strong_hash: 0, unknown: 0, total: 3 } }));
    expect(r).toEqual({ outcome: 'CHECKED', breaches: 3, services: ['Adobe', 'LinkedIn', 'MyFitnessPal'], level: 'HIGH', score: 65, passwords: { plainText: 1, weakHash: 2, strongHash: 0, unknown: 0, total: 3 } });
  });

  it('a clean answer is a checked answer with zero breaches — and nothing else is', () => {
    expect(parseLookup(200, ok({ breaches: 0, services: [], risk: { score: 0, level: 'none' }, passwords: { plain_text: 0, weak_hash: 0, strong_hash: 0, unknown: 0, total: 0 } }))).toMatchObject({ outcome: 'CHECKED', breaches: 0, level: 'NONE' });
  });

  it('NEVER reads an unavailable lookup as clean (503, "unavailable" body, null count, malformed, unexpected status)', () => {
    const unavailableBody = { success: true, data: { status: 'unavailable', breaches: null, services: [], risk: { score: null, level: 'unknown' }, passwords: null } };
    for (const result of [parseLookup(503, unavailableBody), parseLookup(200, unavailableBody), parseLookup(200, ok({ breaches: null })), parseLookup(200, ok({})), parseLookup(200, null), parseLookup(200, 'oops'), parseLookup(200, { success: false }), parseLookup(500, {}), parseLookup(302, {})]) {
      expect(result.outcome).toBe('UNAVAILABLE');
    }
    expect(parseLookup(200, ok({ breaches: -3 })).outcome).toBe('UNAVAILABLE');
    expect(parseLookup(200, ok({ breaches: Number.NaN })).outcome).toBe('UNAVAILABLE');
  });

  it('separates rate limiting (retry later) from a refused address (never retry)', () => {
    expect(parseLookup(429, {}, '12')).toEqual({ outcome: 'RATE_LIMITED', retryAfterSeconds: 12 });
    expect(parseLookup(429, {}, null)).toEqual({ outcome: 'RATE_LIMITED', retryAfterSeconds: 60 });
    expect(parseLookup(429, {}, '999999')).toEqual({ outcome: 'RATE_LIMITED', retryAfterSeconds: 3600 });
    expect(parseLookup(400, { success: false })).toEqual({ outcome: 'INVALID' });
  });

  it('keeps only what is needed: capped, string-only service names; hostile values never leak through', () => {
    const many = Array.from({ length: 145 }, (_, i) => `Service${i}`);
    const r = parseLookup(200, ok({ breaches: 145, services: [...many, 42, null, { x: 1 }, ''], risk: { score: 250, level: 'critical' } }));
    expect(r.outcome === 'CHECKED' && r.services.length).toBe(EXPOSURE_V1.servicesKept);
    expect(r.outcome === 'CHECKED' && r.score).toBe(100);
    const long = parseLookup(200, ok({ breaches: 1, services: ['x'.repeat(500)] }));
    expect(long.outcome === 'CHECKED' && long.services[0].length).toBe(80);
  });

  it('grades by the provider level, else by score, else by count — and never above NONE with zero breaches', () => {
    expect(levelOf('critical', 100, 145)).toBe('CRITICAL');
    expect(levelOf('mystery', 70, 5)).toBe('HIGH');
    expect(levelOf(undefined, null, 12)).toBe('HIGH');
    expect(levelOf(undefined, null, 1)).toBe('LOW');
    expect(levelOf('critical', 100, 0)).toBe('NONE');
    expect(levelOf('none', 0, 2)).toBe('LOW');
  });
});

describe('what may be sent, and how', () => {
  it('only sends well-formed addresses', () => {
    for (const bad of ['', 'nobody', 'a@b', '@x.com', 'a b@x.com', 'x'.repeat(400) + '@x.com', 'a@@x.com']) expect(isCheckableEmail(bad)).toBe(false);
    expect(isCheckableEmail('marie.dupont@entreprise.fr')).toBe(true);
    expect(isCheckableEmail('  marie@entreprise.fr ')).toBe(true);
  });
  it('builds the documented URL, encoded and lower-cased, on a fixed base', () => {
    expect(buildLookupUrl('https://hackmyip.com/', 'User+tag@Example.com')).toBe('https://hackmyip.com/api/breach?email=user%2Btag%40example.com');
    expect(buildLookupUrl('http://127.0.0.1:1', 'a@b.co&x=1')).toBe('http://127.0.0.1:1/api/breach?email=a%40b.co%26x%3D1');
  });
});

describe('consent', () => {
  it('is off by default, and an enabled flag without a recorded acknowledgement is not enabled', () => {
    expect(sanitizeExposureSettings(undefined)).toEqual(DEFAULT_EXPOSURE_SETTINGS);
    expect(sanitizeExposureSettings({ enabled: true }).enabled).toBe(false);
    expect(sanitizeExposureSettings({ enabled: true, acknowledgedAt: 'not a date' }).enabled).toBe(false);
    expect(sanitizeExposureSettings({ enabled: true, acknowledgedAt: NOW.toISOString(), acknowledgedBy: 'a@b.co', evil: 1 })).toEqual({ enabled: true, acknowledgedAt: NOW.toISOString(), acknowledgedBy: 'a@b.co' });
    expect(sanitizeExposureSettings({ enabled: 'yes', acknowledgedAt: NOW.toISOString() }).enabled).toBe(false);
  });
});

describe('scheduling', () => {
  const state = (over: Partial<Parameters<typeof isDue>[0] & object> = {}) => ({ status: 'CHECKED' as const, emailHash: 'h1', checkedAt: NOW, nextCheckAt: new Date(NOW.getTime() + 86_400_000), ...over });

  it('checks the never-checked and the changed address; leaves the fresh alone; retries failures after their delay', () => {
    expect(isDue(undefined, 'h1', NOW)).toBe(true);
    expect(isDue(state(), 'h1', NOW)).toBe(false);
    expect(isDue(state(), 'h2', NOW)).toBe(true);
    expect(isDue(state({ nextCheckAt: new Date(NOW.getTime() - 1) }), 'h1', NOW)).toBe(true);
    expect(isDue(state({ status: 'UNAVAILABLE', nextCheckAt: new Date(NOW.getTime() + 60_000) }), 'h1', NOW)).toBe(false);
    expect(isDue(state({ status: 'UNAVAILABLE', nextCheckAt: new Date(NOW.getTime() - 60_000) }), 'h1', NOW)).toBe(true);
    expect(isDue(state({ status: 'INVALID', nextCheckAt: null }), 'h1', NOW)).toBe(false);
    expect(isDue(state({ status: 'INVALID', nextCheckAt: null }), 'h2', NOW)).toBe(true);
  });

  it('dates the next check from the outcome', () => {
    expect(nextCheckAfter({ outcome: 'CHECKED', breaches: 0, services: [], level: 'NONE', score: 0, passwords: null }, NOW)?.getTime()).toBe(NOW.getTime() + EXPOSURE_V1.recheckDays * 86_400_000);
    expect(nextCheckAfter({ outcome: 'UNAVAILABLE', reason: 'X' }, NOW)?.getTime()).toBe(NOW.getTime() + EXPOSURE_V1.retryPerPersonMinutes * 60_000);
    expect(nextCheckAfter({ outcome: 'RATE_LIMITED', retryAfterSeconds: 30 }, NOW)?.getTime()).toBe(NOW.getTime() + 30_000);
    expect(nextCheckAfter({ outcome: 'INVALID' }, NOW)).toBeNull();
  });

  it('orders affected people deterministically: level, plain-text password, breaches, id', () => {
    const p = (id: string, level: 'LOW' | 'HIGH' | 'CRITICAL', plainText: number, breaches: number) => ({ id, level, plainText, breaches });
    const sorted = [p('d', 'HIGH', 0, 9), p('c', 'CRITICAL', 0, 2), p('b', 'HIGH', 3, 3), p('a', 'HIGH', 0, 9), p('e', 'LOW', 5, 50)].sort(compareExposure).map((x) => x.id);
    expect(sorted).toEqual(['c', 'b', 'a', 'd', 'e']);
  });
});
