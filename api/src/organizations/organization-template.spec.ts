import { TEMPLATE_COLUMNS, buildTemplatePatch, type TemplateSource } from './organization-template';

const source = (over: Partial<TemplateSource> = {}): TemplateSource => ({ sendingHours: {}, trainingSettings: {}, privacySettings: {}, gamificationSettings: {}, requireMfa: false, aiAssistantSettings: {}, ...over });

describe('buildTemplatePatch — what a new client inherits from a model', () => {
  it('a model still on its defaults gives nothing', () => {
    expect(buildTemplatePatch(source())).toEqual({ patch: {}, applied: [] });
  });
  it('copies the working preferences and says what it applied', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    const { patch, applied } = buildTemplatePatch(source({ sendingHours: { days: [1, 2], start: 8, end: 17 }, privacySettings: { minGroupSize: 8 }, gamificationSettings: { enabled: true }, requireMfa: true, aiAssistantSettings: { enabled: false } }), now);
    const { gamificationSettings, ...rest } = patch;
    expect(rest).toEqual({ sendingHours: { days: [1, 2], start: 8, end: 17 }, privacySettings: { minGroupSize: 8 }, requireMfa: true, aiAssistantSettings: { enabled: false } });
    expect(gamificationSettings).toMatchObject({ enabled: true, enabledAt: now.toISOString() });
    expect(applied).toEqual(['Horaires d’envoi', 'Confidentialité des chiffres', 'Cyber League', 'Double authentification obligatoire', 'Assistant Humely']);
  });
  it('copies training settings but NEVER the mandatory-course ids (they are the model\'s own courses)', () => {
    const { patch } = buildTemplatePatch(source({ trainingSettings: { minPassingScoreEnabled: true, minPassingScore: 70, reminderEnabled: true, mandatoryCourseIds: ['course-of-the-model'] } }));
    expect(patch.trainingSettings).toEqual({ minPassingScoreEnabled: true, minPassingScore: 70, reminderEnabled: true, mandatoryCourseIds: [] });
    expect(JSON.stringify(patch)).not.toContain('course-of-the-model');
  });
  it('does not share references with the model\'s row', () => {
    const training = { a: 1, mandatoryCourseIds: ['x'] };
    const { patch } = buildTemplatePatch(source({ trainingSettings: training }));
    (patch.trainingSettings as { mandatoryCourseIds: string[] }).mandatoryCourseIds.push('y');
    expect(training.mandatoryCourseIds).toEqual(['x']);
  });
  it('a patch can only ever touch the allow-listed columns — secrets, contacts, report recipients, consents and compliance dates cannot slip in', () => {
    const dirty = { ...source({ sendingHours: { a: 1 }, requireMfa: true }), smtp: 'secret', contacts: { dpoContact: 'dpo@client.fr' }, reportSettings: { recipients: ['x@y.z'] }, exposureSettings: { consent: true }, leagueCompliance: { informedAt: '2026-01-01' }, courseEmailSettings: { body: 'Bonjour Client' } } as unknown as TemplateSource;
    const { patch } = buildTemplatePatch(dirty);
    for (const key of Object.keys(patch)) expect(TEMPLATE_COLUMNS as readonly string[]).toContain(key);
    expect(JSON.stringify(patch)).not.toMatch(/secret|dpo@|x@y\.z|consent|informedAt|Bonjour/);
  });
  it('arrays and non-objects are not settings', () => {
    expect(buildTemplatePatch(source({ sendingHours: [1, 2] as unknown, privacySettings: 'x' as unknown })).patch).toEqual({});
  });
});

import { BULK_SECTIONS, buildBulkPatch, cleanSections } from './organization-template';

describe('applying a model to existing clients', () => {
  const model = {
    sendingHours: { days: [1, 2, 3], from: 8, to: 17 },
    trainingSettings: { minPassingScoreEnabled: true, minPassingScore: 70, reminderEnabled: true, mandatoryCourseIds: ['model-course'] },
    gamificationSettings: { enabled: true },
  };
  const target = { sendingHours: {}, trainingSettings: { minPassingScore: 80, mandatoryCourseIds: ['own-course'] }, gamificationSettings: {} };

  it('offers sending hours, training and League only — never privacy, MFA or the AI assistant', () => {
    expect([...BULK_SECTIONS]).toEqual(['SENDING_HOURS', 'TRAINING', 'LEAGUE']);
    expect(cleanSections(['LEAGUE', 'PRIVACY', 'MFA', 'SENDING_HOURS', 'LEAGUE', 3])).toEqual(['SENDING_HOURS', 'LEAGUE']);
    expect(cleanSections('x')).toEqual([]);
  });

  it('writes what follows the model for the chosen sections only', () => {
    const { patch, changed } = buildBulkPatch(model, target, ['SENDING_HOURS']);
    expect(Object.keys(patch)).toEqual(['sendingHours']);
    expect(changed).toEqual(['Horaires d’envoi']);
  });

  it('keeps the client\'s OWN mandatory courses, never the model\'s', () => {
    const { patch } = buildBulkPatch(model, target, ['TRAINING']);
    expect((patch.trainingSettings as { mandatoryCourseIds: string[] }).mandatoryCourseIds).toEqual(['own-course']);
    expect((patch.trainingSettings as { minPassingScore: number }).minPassingScore).toBe(70);
    const bare = buildBulkPatch(model, { ...target, trainingSettings: {} }, ['TRAINING']);
    expect((bare.patch.trainingSettings as { mandatoryCourseIds: string[] }).mandatoryCourseIds).toEqual([]);
  });

  it('writes nothing for what already matches (key order aside)', () => {
    const same = buildBulkPatch(model, { ...target, sendingHours: { to: 17, from: 8, days: [1, 2, 3] } }, ['SENDING_HOURS']);
    expect(same.patch).toEqual({});
    expect(same.changed).toEqual([]);
  });

  it('does not reset a client when the model has nothing set: it says so', () => {
    const out = buildBulkPatch({ ...model, gamificationSettings: {} }, { ...target, gamificationSettings: { enabled: true } }, ['LEAGUE', 'SENDING_HOURS']);
    expect(out.patch.gamificationSettings).toBeUndefined();
    expect(out.missing).toEqual(['Cyber League']);
    expect(out.changed).toEqual(['Horaires d’envoi']);
  });

  it('copies the League switches but never the model\'s activation date (audit 2026-12-11)', () => {
    const now = new Date('2026-12-11T10:00:00Z');
    const leagueModel = { ...model, gamificationSettings: { enabled: true, displayMode: 'NAMES', enabledAt: '2024-01-01T00:00:00.000Z' } };
    // A client whose League was off: it starts today.
    const off = buildBulkPatch(leagueModel, { ...target, gamificationSettings: { enabled: false } }, ['LEAGUE'], now);
    expect(off.patch.gamificationSettings).toMatchObject({ enabled: true, displayMode: 'NAMES', enabledAt: now.toISOString() });
    // A client whose League has been on since its own date: that date stays.
    const on = buildBulkPatch(leagueModel, { ...target, gamificationSettings: { enabled: true, enabledAt: '2025-06-01T00:00:00.000Z' } }, ['LEAGUE'], now);
    expect(on.patch.gamificationSettings).toMatchObject({ displayMode: 'NAMES', enabledAt: '2025-06-01T00:00:00.000Z' });
    expect(JSON.stringify([off.patch, on.patch])).not.toContain('2024-01-01');
    // Same switches, other date: nothing to write.
    const same = buildBulkPatch(leagueModel, { ...target, gamificationSettings: { enabled: true, displayMode: 'NAMES', enabledAt: '2025-06-01T00:00:00.000Z' } }, ['LEAGUE'], now);
    expect(same.patch).toEqual({});
  });

  it('never carries a column outside the three offered', () => {
    const out = buildBulkPatch({ ...model, privacySettings: { retention: 1 }, requireMfa: true } as never, target, [...BULK_SECTIONS]);
    expect(Object.keys(out.patch).every((k) => ['sendingHours', 'trainingSettings', 'gamificationSettings'].includes(k))).toBe(true);
  });
});
