import {
  DEFAULT_COURSE_EMAIL_SETTINGS, DEFAULT_TRAINING_SETTINGS, effectiveMinReadSeconds, isPassingScore,
  sanitizeCourseEmailSettings, sanitizeTrainingSettings, substituteCourseEmailTokens,
} from './settings';

describe('sanitizeTrainingSettings', () => {
  it('defaults to a safe, off state for empty/garbage input', () => {
    for (const raw of [undefined, null, 'x', 42, []]) {
      expect(sanitizeTrainingSettings(raw)).toEqual({ settings: DEFAULT_TRAINING_SETTINGS, errors: [] });
    }
  });

  it('accepts a fully valid payload as-is', () => {
    const { settings, errors } = sanitizeTrainingSettings({
      minPassingScoreEnabled: true, minPassingScore: 80, minSlideDwellEnabled: true, minSlideDwellSeconds: 5,
      reminderEnabled: true, reminderFrequencyDays: 7, mandatoryCourseIds: ['a', 'b'],
    });
    expect(errors).toEqual([]);
    expect(settings).toEqual({ minPassingScoreEnabled: true, minPassingScore: 80, minSlideDwellEnabled: true, minSlideDwellSeconds: 5, reminderEnabled: true, reminderFrequencyDays: 7, mandatoryCourseIds: ['a', 'b'] });
  });

  it('clamps an out-of-range percentage and dwell time rather than rejecting the whole write', () => {
    expect(sanitizeTrainingSettings({ minPassingScore: 500 }).settings.minPassingScore).toBe(100);
    expect(sanitizeTrainingSettings({ minPassingScore: -5 }).settings.minPassingScore).toBe(1);
    expect(sanitizeTrainingSettings({ minSlideDwellSeconds: 10_000 }).settings.minSlideDwellSeconds).toBe(600);
  });

  it('rejects a wrong type with a reported error, keeping the default for that field', () => {
    const { settings, errors } = sanitizeTrainingSettings({ minPassingScore: 'eighty' });
    expect(settings.minPassingScore).toBe(DEFAULT_TRAINING_SETTINGS.minPassingScore);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('only accepts a whitelisted reminder cadence', () => {
    expect(sanitizeTrainingSettings({ reminderFrequencyDays: 7 }).errors).toEqual([]);
    const { settings, errors } = sanitizeTrainingSettings({ reminderFrequencyDays: 9 });
    expect(settings.reminderFrequencyDays).toBe(DEFAULT_TRAINING_SETTINGS.reminderFrequencyDays);
    expect(errors.length).toBeGreaterThan(0);
  });

  it('drops unknown keys and de-duplicates mandatory course ids', () => {
    const { settings } = sanitizeTrainingSettings({ mandatoryCourseIds: ['a', 'a', 'b'], somethingElse: 'x' });
    expect(settings.mandatoryCourseIds).toEqual(['a', 'b']);
    expect(settings).not.toHaveProperty('somethingElse');
  });
});

describe('isPassingScore', () => {
  const on = { ...DEFAULT_TRAINING_SETTINGS, minPassingScoreEnabled: true, minPassingScore: 80 };
  it('passes everything when the setting is off', () => {
    expect(isPassingScore(0, DEFAULT_TRAINING_SETTINGS)).toBe(true);
  });
  it('passes a null score (nothing scored yet) even when the setting is on', () => {
    expect(isPassingScore(null, on)).toBe(true);
  });
  it('fails strictly below the threshold, passes at or above it', () => {
    expect(isPassingScore(79, on)).toBe(false);
    expect(isPassingScore(80, on)).toBe(true);
    expect(isPassingScore(100, on)).toBe(true);
  });
});

describe('effectiveMinReadSeconds', () => {
  const on = { ...DEFAULT_TRAINING_SETTINGS, minSlideDwellEnabled: true, minSlideDwellSeconds: 5 };
  it('is a floor: the author\'s own higher value always wins', () => {
    expect(effectiveMinReadSeconds(10, on)).toBe(10);
  });
  it('raises an author value below the floor, or none at all, up to the floor', () => {
    expect(effectiveMinReadSeconds(2, on)).toBe(5);
    expect(effectiveMinReadSeconds(undefined, on)).toBe(5);
  });
  it('never applies a floor when the setting is off', () => {
    expect(effectiveMinReadSeconds(undefined, DEFAULT_TRAINING_SETTINGS)).toBe(0);
  });
});

describe('sanitizeCourseEmailSettings', () => {
  it('defaults to the default theme for empty/garbage input', () => {
    expect(sanitizeCourseEmailSettings(undefined)).toEqual({ settings: DEFAULT_COURSE_EMAIL_SETTINGS, errors: [] });
  });

  it('accepts valid text fields and a valid sender e-mail', () => {
    const { settings, errors } = sanitizeCourseEmailSettings({ useDefaultTheme: false, senderName: 'Sensibilisation', senderEmail: 'awareness@example.com', invitationSubject: 'Objet', invitationBody: 'Corps' });
    expect(errors).toEqual([]);
    expect(settings.useDefaultTheme).toBe(false);
    expect(settings.senderEmail).toBe('awareness@example.com');
    expect(settings.invitationSubject).toBe('Objet');
  });

  it('rejects an invalid sender e-mail without silently keeping a bad address', () => {
    const { settings, errors } = sanitizeCourseEmailSettings({ senderEmail: 'not-an-email' });
    expect(settings.senderEmail).toBeNull();
    expect(errors.length).toBeGreaterThan(0);
  });

  it('treats an empty string the same as null (cleared field)', () => {
    expect(sanitizeCourseEmailSettings({ invitationSubject: '' }).settings.invitationSubject).toBeNull();
  });

  it('rejects a body over the length limit', () => {
    const { errors } = sanitizeCourseEmailSettings({ invitationBody: 'x'.repeat(5000) });
    expect(errors.length).toBeGreaterThan(0);
  });
});

describe('substituteCourseEmailTokens', () => {
  it('replaces every known token, case-insensitively and regardless of inner spacing', () => {
    const out = substituteCourseEmailTokens('Bonjour {{first_name}}, {{ company_name }} vous invite à « {{COURSE_NAME}} ».', { firstName: 'Camille', companyName: 'Acme', courseName: 'Charte' });
    expect(out).toBe('Bonjour Camille, Acme vous invite à « Charte ».');
  });

  it('leaves unrelated text and unknown placeholders untouched', () => {
    expect(substituteCourseEmailTokens('{{unknown_token}} stays', { firstName: 'A', companyName: 'B', courseName: 'C' })).toBe('{{unknown_token}} stays');
  });
});
