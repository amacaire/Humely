import { buildActivation, type ActivationFacts } from './activation';

const none: ActivationFacts = { billableEmployees: 0, smtpTested: false, smtpConfigured: false, domainVerified: false, trainingAssignments: 0, campaignsLaunched: 0, recipientsWithActivity: 0 };

describe('onboarding/activation — progress comes from real facts', () => {
  it('starts at zero with the first step to do next', () => {
    const a = buildActivation(none);
    expect(a).toMatchObject({ done: 0, percent: 0, nextStepId: 'employees', sendingReady: false });
  });
  it('never counts the untracked discovery in the progress', () => {
    const a = buildActivation(none);
    expect(a.total).toBe(6);
    expect(a.steps.find((s) => s.id === 'preview')?.done).toBeNull();
  });
  it('a simulation is blocked until people exist and the e-mail server works', () => {
    expect(buildActivation(none).steps.find((s) => s.id === 'campaign')?.blockedBy).toBe('employees');
    expect(buildActivation({ ...none, billableEmployees: 3 }).steps.find((s) => s.id === 'campaign')?.blockedBy).toBe('sending');
    expect(buildActivation({ ...none, billableEmployees: 3, smtpTested: true }).steps.find((s) => s.id === 'campaign')?.blockedBy).toBeNull();
  });
  it('an e-mail server that is configured but not tested is not "done"', () => {
    const s = buildActivation({ ...none, billableEmployees: 2, smtpConfigured: true }).steps.find((x) => x.id === 'sending')!;
    expect(s.done).toBe(false);
    expect(s.detail).toBe('Configuré, pas encore testé');
    expect(s.cta).toBe('Tester l’envoi');
  });
  it('points at the first step that can actually be done, skipping blocked ones', () => {
    const a = buildActivation({ ...none, billableEmployees: 3 });
    expect(a.nextStepId).toBe('sending');
  });
  it('is complete when every observable step is done', () => {
    const a = buildActivation({ billableEmployees: 5, smtpTested: true, smtpConfigured: true, domainVerified: true, trainingAssignments: 2, campaignsLaunched: 1, recipientsWithActivity: 4 });
    expect(a).toMatchObject({ done: 6, total: 6, percent: 100, nextStepId: null });
  });
  it('uses the right plural in the detail', () => {
    expect(buildActivation({ ...none, billableEmployees: 1 }).steps[0].detail).toBe('1 collaborateur');
    expect(buildActivation({ ...none, billableEmployees: 12 }).steps[0].detail).toBe('12 collaborateurs');
  });
  it('points only at pages that exist', () => {
    for (const s of buildActivation(none).steps) expect(s.href).toMatch(/^\/(employees|settings\/smtp|settings\/organization\/domains|formations|learning-preview|campaigns\/new|reports)$/);
  });
});
