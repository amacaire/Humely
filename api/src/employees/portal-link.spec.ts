import { EMAIL_LINK_DAYS, HOP_LINK_DAYS, linkExpiry, linkState, normalizeEmail } from './portal-link';

const now = new Date('2026-11-01T10:00:00Z');
const DAY = 86_400_000;
const inDays = (d: number) => new Date(now.getTime() + d * DAY);

describe('portal links', () => {
  it('gives a link sent to the person a long life, and a passing link a short one', () => {
    expect(linkExpiry('EMAIL_REQUEST', now)).toEqual(inDays(EMAIL_LINK_DAYS));
    expect(linkExpiry('EMAIL_INVITE', now)).toEqual(inDays(EMAIL_LINK_DAYS));
    expect(linkExpiry('COURSE', now)).toEqual(inDays(HOP_LINK_DAYS));
    expect(linkExpiry('RECAP', now)).toEqual(inDays(HOP_LINK_DAYS));
  });

  it('tells an active link from an expired or revoked one, revocation winning', () => {
    expect(linkState({ expiresAt: inDays(1), revokedAt: null }, now)).toBe('ACTIVE');
    expect(linkState({ expiresAt: now, revokedAt: null }, now)).toBe('EXPIRED');
    expect(linkState({ expiresAt: inDays(1), revokedAt: inDays(-1) }, now)).toBe('REVOKED');
    expect(linkState({ expiresAt: inDays(-1), revokedAt: inDays(-2) }, now)).toBe('REVOKED');
  });

  it('normalises an address before looking it up', () => {
    expect(normalizeEmail('  Camille@Example.COM ')).toBe('camille@example.com');
  });
});
