import { MIDWAY_AFTER_DAYS, latestDueStep, TRIAL_STEP_ACTION } from './trial-sequence';
import { trialEmail, type TrialEmailInput } from './trial-emails';

const D = 86_400_000;
const start = new Date('2026-11-01T10:00:00Z');
const end = new Date(start.getTime() + 14 * D);
const at = (days: number) => new Date(start.getTime() + days * D);
const due = (days: number) => latestDueStep({ startedAt: start, trialEndsAt: end, now: at(days) });

describe('billing/trial-sequence — when each e-mail is due', () => {
  it('walks through the five steps in order', () => {
    expect(due(0)).toBe('WELCOME');
    expect(due(3)).toBe('WELCOME');
    expect(due(MIDWAY_AFTER_DAYS)).toBe('MIDWAY');
    expect(due(10)).toBe('MIDWAY');
    expect(due(11.5)).toBe('ENDING_3'); // 2.5 days left
    expect(due(13.5)).toBe('ENDING_1'); // 12 hours left
    expect(due(14)).toBe('ENDED');
    expect(due(20)).toBe('ENDED');
  });
  it('at any time only ONE step is due: a service that was down never produces a burst', () => {
    for (let h = 0; h <= 14 * 24; h += 6) expect(typeof due(h / 24)).toBe('string');
  });
  it('nothing is due before the trial started', () => {
    expect(latestDueStep({ startedAt: start, trialEndsAt: end, now: new Date(start.getTime() - 1) })).toBeNull();
  });
  it('a trial extended by staff moves the "days left" steps with its end date', () => {
    const extended = new Date(end.getTime() + 7 * D);
    expect(latestDueStep({ startedAt: start, trialEndsAt: extended, now: at(13.5) })).toBe('MIDWAY');
    expect(latestDueStep({ startedAt: start, trialEndsAt: extended, now: at(20) })).toBe('ENDING_1');
  });
  it('every step has its own idempotency key', () => {
    expect(new Set(Object.values(TRIAL_STEP_ACTION)).size).toBe(5);
  });
});

const input: TrialEmailInput = { orgName: 'Acme', appUrl: 'https://app.humely.io/dashboard', subscriptionUrl: 'https://app.humely.io/settings/organization/subscription', trialDays: 14, readOnlyDays: 30, trialEndsAt: new Date('2026-11-15T10:00:00Z'), readOnlyEndsAt: new Date('2026-12-15T10:00:00Z'), nextStepTitle: 'Configurer l’envoi des e-mails', activationPercent: 40 };

describe('billing/trial-emails — wording', () => {
  it('every e-mail says nothing is charged automatically', () => {
    for (const step of ['WELCOME', 'MIDWAY', 'ENDING_3', 'ENDING_1'] as const) expect(trialEmail(step, input).text).toContain('Aucun paiement n’est déclenché automatiquement');
  });
  it('the ending e-mails say what happens next: 30 days of consultation, nothing deleted', () => {
    for (const step of ['ENDING_3', 'ENDING_1'] as const) {
      const m = trialEmail(step, input);
      expect(m.text).toContain('30 jours');
      expect(m.text).toContain('rien n’est supprimé');
    }
    expect(trialEmail('ENDING_1', input).subject).toContain('demain');
    expect(trialEmail('ENDING_3', input).subject).toContain('dans 3 jours');
  });
  it('the final e-mail gives the date until which the data is consultable, and keeps it plain', () => {
    const m = trialEmail('ENDED', input);
    expect(m.text).toContain('15 décembre 2026');
    expect(m.text).toContain('Rien n’est supprimé');
    expect(m.subject).toContain('données sont conservées');
  });
  it('the welcome and the check-in carry the next activation step', () => {
    expect(trialEmail('WELCOME', input).text).toContain('Prochaine étape : configurer l’envoi des e-mails.');
    expect(trialEmail('MIDWAY', input).text).toContain('faite à 40 %');
  });
  it('no pressure wording anywhere', () => {
    for (const step of ['WELCOME', 'MIDWAY', 'ENDING_3', 'ENDING_1', 'ENDED'] as const) {
      const text = trialEmail(step, input).text.toLowerCase();
      for (const word of ['dernière chance', 'urgent', 'offre limitée', 'vite', 'ne manquez pas']) expect(text).not.toContain(word);
    }
  });
});
