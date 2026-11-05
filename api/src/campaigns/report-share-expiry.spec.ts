import { DEFAULT_SHARE_DURATION_DAYS, isShareActive, shareExpiresAt } from './report-share-expiry';

describe('report share expiry', () => {
  const created = new Date('2026-10-01T10:00:00Z');
  it('expires 30 days after creation by default, or after the chosen duration', () => {
    expect(DEFAULT_SHARE_DURATION_DAYS).toBe(30);
    expect(shareExpiresAt(created).toISOString()).toBe('2026-10-31T10:00:00.000Z');
    expect(shareExpiresAt(created, 7).toISOString()).toBe('2026-10-08T10:00:00.000Z');
  });
  it('is valid strictly before its expiry, and never without one', () => {
    const expiresAt = shareExpiresAt(created, 7);
    expect(isShareActive(expiresAt, new Date('2026-10-08T09:59:59Z'))).toBe(true);
    expect(isShareActive(expiresAt, new Date('2026-10-08T10:00:00Z'))).toBe(false);
    expect(isShareActive(null)).toBe(false);
    expect(isShareActive(undefined)).toBe(false);
  });
});
