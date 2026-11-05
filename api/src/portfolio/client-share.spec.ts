import { SHARE_DEFAULT_DAYS, SHARE_MAX_DAYS, cleanShareLabel, clampShareDays, shareExpiry, shareState } from './client-share';

describe('client share links', () => {
  it('defaults to 30 days and never exceeds 180', () => {
    expect(clampShareDays(undefined)).toBe(SHARE_DEFAULT_DAYS);
    expect(clampShareDays('7')).toBe(SHARE_DEFAULT_DAYS);
    expect(clampShareDays(2.5)).toBe(SHARE_DEFAULT_DAYS);
    expect(clampShareDays(7)).toBe(7);
    expect(clampShareDays(0)).toBe(1);
    expect(clampShareDays(-5)).toBe(1);
    expect(clampShareDays(9999)).toBe(SHARE_MAX_DAYS);
  });
  it('expires at the end of its duration', () => expect(shareExpiry(30, new Date('2026-11-05T00:00:00Z')).toISOString()).toBe('2026-12-05T00:00:00.000Z'));
  it('is active, expired or revoked (revoked wins)', () => {
    const now = new Date('2026-11-05T10:00:00Z');
    expect(shareState({ expiresAt: new Date('2026-11-06T00:00:00Z'), revokedAt: null }, now)).toBe('ACTIVE');
    expect(shareState({ expiresAt: new Date('2026-11-05T10:00:00Z'), revokedAt: null }, now)).toBe('EXPIRED');
    expect(shareState({ expiresAt: new Date('2027-01-01T00:00:00Z'), revokedAt: new Date() }, now)).toBe('REVOKED');
  });
  it('cleans a label to one short plain line', () => {
    expect(cleanShareLabel('  Dirigeante\n\tcomité  ')).toBe('Dirigeante comité');
    expect(cleanShareLabel('x'.repeat(300))).toHaveLength(120);
    expect(cleanShareLabel(42)).toBe('');
  });
});
