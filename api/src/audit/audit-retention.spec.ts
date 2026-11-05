import { AUDIT_RETENTION_DEFAULT_DAYS, AUDIT_RETENTION_MIN_DAYS, PLATFORM_AUDIT_RETENTION_DAYS, auditCutoff, auditRetentionDays } from './audit-retention';

describe('auditRetentionDays', () => {
  it('defaults to 12 months', () => {
    expect(auditRetentionDays(undefined)).toBe(AUDIT_RETENTION_DEFAULT_DAYS);
    expect(auditRetentionDays('')).toBe(365);
    expect(auditRetentionDays('   ')).toBe(365);
  });
  it('reads a configured number of days', () => {
    expect(auditRetentionDays('730')).toBe(730);
    expect(auditRetentionDays('200.9')).toBe(200);
  });
  it('can never go below 90 days — a typo must not wipe the log', () => {
    expect(auditRetentionDays('1')).toBe(AUDIT_RETENTION_MIN_DAYS);
    expect(auditRetentionDays('0')).toBe(90);
    expect(auditRetentionDays('-30')).toBe(90);
  });
  it('an unreadable value falls back to the default, not to nothing', () => {
    expect(auditRetentionDays('abc')).toBe(365);
    expect(auditRetentionDays('NaN')).toBe(365);
    expect(auditRetentionDays('Infinity')).toBe(365);
  });
  it('keeps the platform’s proof-of-erasure entries longer than a tenant’s', () => {
    expect(PLATFORM_AUDIT_RETENTION_DAYS).toBeGreaterThan(AUDIT_RETENTION_DEFAULT_DAYS);
  });
});

describe('auditCutoff', () => {
  it('is now minus the window', () => {
    const now = new Date('2026-11-04T00:00:00Z');
    expect(auditCutoff(365, now).toISOString()).toBe('2025-11-04T00:00:00.000Z');
    expect(auditCutoff(90, now).getTime()).toBe(now.getTime() - 90 * 86_400_000);
  });
});
