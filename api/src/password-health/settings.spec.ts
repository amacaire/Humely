import {
  CAMPAIGN_STRENGTH_LEVELS,
  DEFAULT_PASSWORD_HEALTH_SETTINGS,
  MIN_MEASUREMENTS_FOR_CAMPAIGN_STRENGTH,
  buildCampaignStrength,
  effectivePasswordHealthConfig,
  sanitizePasswordHealthSettings,
} from './settings';

describe('Password Health settings', () => {
  it('defaults to off (opt-in)', () => expect(sanitizePasswordHealthSettings(undefined)).toEqual(DEFAULT_PASSWORD_HEALTH_SETTINGS));
  it('drops unknown keys and mistyped values', () => {
    expect(sanitizePasswordHealthSettings({ campaignStrengthEnabled: true, hibpEnabled: 'yes', password: 'x', apiKey: 'k' }))
      .toEqual({ ...DEFAULT_PASSWORD_HEALTH_SETTINGS, campaignStrengthEnabled: true });
  });
});

describe('campaign password-strength (anonymous) — the one surviving mechanism', () => {
  it('is OFF by default and the opt-in alone enables it (no master switch tying it to anything else)', () => {
    expect(DEFAULT_PASSWORD_HEALTH_SETTINGS.campaignStrengthEnabled).toBe(false);
    expect(effectivePasswordHealthConfig({ ...DEFAULT_PASSWORD_HEALTH_SETTINGS, campaignStrengthEnabled: true }).campaignStrengthEnabled).toBe(true);
  });
  it('the accepted vocabulary is exactly five coarse levels', () => expect([...CAMPAIGN_STRENGTH_LEVELS]).toEqual(['VERY_WEAK', 'WEAK', 'FAIR', 'STRONG', 'VERY_STRONG']));
  it('shows nothing below the minimum number of measurements (it could single out a person)', () => {
    expect(buildCampaignStrength({ WEAK: MIN_MEASUREMENTS_FOR_CAMPAIGN_STRENGTH - 1 })).toMatchObject({ available: false });
    expect(buildCampaignStrength({})).toMatchObject({ available: false, measured: 0 });
  });
  it('computes an aggregate distribution', () => {
    const d = buildCampaignStrength({ VERY_WEAK: 2, WEAK: 3, STRONG: 4, VERY_STRONG: 1 });
    expect(d).toMatchObject({ available: true, measured: 10, weakPercent: 50, strongPercent: 50 });
    if (d.available) expect(d.distribution.find((x) => x.level === 'FAIR')?.percent).toBe(0);
  });
});

describe('identified mode (level attached to the person)', () => {
  it('is a second, separate opt-in, OFF by default', () => expect(DEFAULT_PASSWORD_HEALTH_SETTINGS.campaignStrengthIdentified).toBe(false));
  it('only takes effect once the campaign measurement itself is on', () => {
    const on = { ...DEFAULT_PASSWORD_HEALTH_SETTINGS, campaignStrengthIdentified: true };
    expect(effectivePasswordHealthConfig(on).campaignStrengthIdentified).toBe(false);
    expect(effectivePasswordHealthConfig({ ...on, campaignStrengthEnabled: true }).campaignStrengthIdentified).toBe(true);
  });
});
