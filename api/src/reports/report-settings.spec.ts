import { DEFAULT_REPORT_SETTINGS, sanitizeReportSettings } from './report-settings';

describe('sanitizeReportSettings', () => {
  it('defaults to disabled, monthly, no recipients', () => {
    expect(sanitizeReportSettings(undefined)).toEqual(DEFAULT_REPORT_SETTINGS);
    expect(sanitizeReportSettings(null)).toEqual(DEFAULT_REPORT_SETTINGS);
    expect(sanitizeReportSettings({})).toEqual(DEFAULT_REPORT_SETTINGS);
  });

  it('accepts a valid update', () => {
    expect(sanitizeReportSettings({ enabled: true, frequency: 'QUARTERLY', recipients: ['a@example.com', 'B@Example.com'], sendOnCampaignCompletion: true }))
      .toEqual({ enabled: true, frequency: 'QUARTERLY', recipients: ['a@example.com', 'b@example.com'], sendOnCampaignCompletion: true });
  });

  it('defaults sendOnCampaignCompletion to false and rejects a non-boolean', () => {
    expect(sanitizeReportSettings({ recipients: ['a@example.com'] }).sendOnCampaignCompletion).toBe(false);
    expect(sanitizeReportSettings({ sendOnCampaignCompletion: 'yes' }).sendOnCampaignCompletion).toBe(false);
  });

  it('drops invalid e-mails but keeps the valid ones, never failing the whole update', () => {
    expect(sanitizeReportSettings({ recipients: ['ok@example.com', 'not-an-email', '', 42, null, 'also-ok@example.com'] }).recipients)
      .toEqual(['ok@example.com', 'also-ok@example.com']);
  });

  it('deduplicates recipients case-insensitively', () => {
    expect(sanitizeReportSettings({ recipients: ['a@example.com', 'A@EXAMPLE.COM'] }).recipients).toEqual(['a@example.com']);
  });

  it('caps the number of recipients', () => {
    const many = Array.from({ length: 30 }, (_, i) => `user${i}@example.com`);
    expect(sanitizeReportSettings({ recipients: many }).recipients).toHaveLength(20);
  });

  it('falls back to defaults for a mistyped frequency, never throwing', () => {
    expect(sanitizeReportSettings({ frequency: 'WEEKLY' }).frequency).toBe('MONTHLY');
    expect(sanitizeReportSettings({ enabled: 'yes' }).enabled).toBe(false);
    expect(sanitizeReportSettings('garbage')).toEqual(DEFAULT_REPORT_SETTINGS);
  });

  it('drops unknown keys silently', () => {
    expect(sanitizeReportSettings({ enabled: true, evil: 'field' })).toEqual({ ...DEFAULT_REPORT_SETTINGS, enabled: true });
  });
});
