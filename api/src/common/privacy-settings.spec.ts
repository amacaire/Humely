import { DEFAULT_MIN_GROUP_SIZE, isBelowThreshold, retentionCutoff, sanitizePrivacySettings } from './privacy-settings';

describe('sanitizePrivacySettings', () => {
  it('defaults to the risk model threshold (5)', () => {
    expect(DEFAULT_MIN_GROUP_SIZE).toBe(5);
    expect(sanitizePrivacySettings({})).toEqual({ minGroupSize: 5, resultsRetentionMonths: null, observationDays: 7 });
    expect(sanitizePrivacySettings(null)).toEqual({ minGroupSize: 5, resultsRetentionMonths: null, observationDays: 7 });
    expect(sanitizePrivacySettings({ minGroupSize: 'ten' })).toEqual({ minGroupSize: 5, resultsRetentionMonths: null, observationDays: 7 });
  });
  it('never goes below 3 — a group of 1 or 2 is a person', () => {
    expect(sanitizePrivacySettings({ minGroupSize: 1 })).toEqual({ minGroupSize: 3, resultsRetentionMonths: null, observationDays: 7 });
    expect(sanitizePrivacySettings({ minGroupSize: 2 })).toEqual({ minGroupSize: 3, resultsRetentionMonths: null, observationDays: 7 });
  });
  it('keeps a sensible value, rounded and capped', () => {
    expect(sanitizePrivacySettings({ minGroupSize: 10 })).toEqual({ minGroupSize: 10, resultsRetentionMonths: null, observationDays: 7 });
    expect(sanitizePrivacySettings({ minGroupSize: 7.6 })).toEqual({ minGroupSize: 8, resultsRetentionMonths: null, observationDays: 7 });
    expect(sanitizePrivacySettings({ minGroupSize: 500 })).toEqual({ minGroupSize: 50, resultsRetentionMonths: null, observationDays: 7 });
  });
});

describe('isBelowThreshold', () => {
  const base = { narrowed: true, canSeeIndividuals: false, people: 3, minGroupSize: 5 };
  it('blanks a narrowed report on fewer people than the threshold', () => expect(isBelowThreshold(base)).toBe(true));
  it('never blanks the whole organisation, a reader allowed to see individuals, an empty or a large enough population', () => {
    expect(isBelowThreshold({ ...base, narrowed: false })).toBe(false);
    expect(isBelowThreshold({ ...base, canSeeIndividuals: true })).toBe(false);
    expect(isBelowThreshold({ ...base, people: 0 })).toBe(false);
    expect(isBelowThreshold({ ...base, people: 5 })).toBe(false);
  });
});

describe('results retention', () => {
  it('keeps results until erased by default, and accepts only the listed durations', () => {
    expect(sanitizePrivacySettings({}).resultsRetentionMonths).toBeNull();
    expect(sanitizePrivacySettings({ resultsRetentionMonths: 12 }).resultsRetentionMonths).toBe(12);
    expect(sanitizePrivacySettings({ resultsRetentionMonths: 7 }).resultsRetentionMonths).toBeNull();
    expect(sanitizePrivacySettings({ resultsRetentionMonths: '12' }).resultsRetentionMonths).toBeNull();
  });
});

describe('retentionCutoff', () => {
  it('goes back the chosen number of calendar months', () => {
    expect(retentionCutoff(new Date('2026-10-27T03:30:00Z'), 12).toISOString()).toBe('2025-10-27T03:30:00.000Z');
    expect(retentionCutoff(new Date('2026-10-27T03:30:00Z'), 6).toISOString()).toBe('2026-04-27T03:30:00.000Z');
  });
});

describe('observation window setting', () => {
  it('defaults to the 7 days of the campaign report, and stays between 1 and 90 days', () => {
    expect(sanitizePrivacySettings({}).observationDays).toBe(7);
    expect(sanitizePrivacySettings({ observationDays: 14 }).observationDays).toBe(14);
    expect(sanitizePrivacySettings({ observationDays: 0 }).observationDays).toBe(1);
    expect(sanitizePrivacySettings({ observationDays: 500 }).observationDays).toBe(90);
    expect(sanitizePrivacySettings({ observationDays: 'x' }).observationDays).toBe(7);
  });
});
