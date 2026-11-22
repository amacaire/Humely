import { describe, expect, it } from 'vitest';
import { collectIssues, firstBlockedStep, issuesOfStep, outcomeOf, recipientsOf, suggestedName, type WizardEmployee, type WizardGroup, type WizardInput } from './wizard-model';

const F = { id: 'g-fin', name: 'Finance' };
const C = { id: 'g-com', name: 'Commercial' };
const emp = (id: string, groups: Array<{ id: string; name: string }> = []): WizardEmployee => ({ id, email: `${id}@example.com`, firstName: id, lastName: 'X', groups });
const GROUPS: WizardGroup[] = [{ ...F, memberCount: 4 }, { ...C, memberCount: 3 }];
const EMPLOYEES = [emp('a', [F]), emp('b', [F]), emp('c', [F, C]), emp('d', [C]), emp('e'), emp('f')];

describe('recipientsOf', () => {
  it('counts each person once, whatever brought them in', () => {
    // Finance = a, b, c ; Commercial = c, d ; "e" picked by name; "a" picked by name AND in Finance.
    const view = recipientsOf(EMPLOYEES, GROUPS, ['g-fin', 'g-com'], ['e', 'a']);
    expect(view.total).toBe(5);
  });

  it('is exact, not "up to": a person picked by name who is also in a selected group is not added twice', () => {
    expect(recipientsOf(EMPLOYEES, GROUPS, ['g-fin'], ['a', 'b']).total).toBe(3);
    expect(recipientsOf(EMPLOYEES, GROUPS, ['g-fin'], ['f']).total).toBe(4);
  });

  it('says why a person is already included', () => {
    const view = recipientsOf(EMPLOYEES, GROUPS, ['g-fin'], []);
    expect(view.viaGroup.get('a')).toBe('Finance');
    expect(view.viaGroup.has('d')).toBe(false);
  });

  it('counts the active members of a group from the people list', () => {
    const view = recipientsOf(EMPLOYEES, GROUPS, [], []);
    expect(view.activeInGroup.get('g-fin')).toBe(3);
    expect(view.activeInGroup.get('g-com')).toBe(2);
  });

  it('ignores a picked person who is no longer in the active list (as the server does)', () => {
    expect(recipientsOf(EMPLOYEES, GROUPS, [], ['gone', 'e']).total).toBe(1);
  });

  it('is zero with nothing selected', () => {
    expect(recipientsOf(EMPLOYEES, GROUPS, [], []).total).toBe(0);
  });
});

const base = (over: Partial<WizardInput> = {}): WizardInput => ({
  mode: 'LIBRARY', hasScenario: true, hasEmailTemplate: false, recipientCount: 6, recipientLimit: null, name: 'Rentrée', scheduleMode: 'DRAFT',
  scheduledUtcMs: null, nowMs: 1_000, sendReportEmail: false, reportRecipients: 0, smtpMissing: false, ...over,
});
const codes = (input: WizardInput) => collectIssues(input).map((i) => i.code);

describe('collectIssues', () => {
  it('has nothing to say about a complete setup', () => {
    expect(codes(base())).toEqual([]);
  });

  it('asks for the content of the chosen kind', () => {
    expect(codes(base({ hasScenario: false }))).toEqual(['content-missing']);
    expect(codes(base({ mode: 'CUSTOM', hasScenario: true, hasEmailTemplate: false }))).toEqual(['content-missing']);
    expect(codes(base({ mode: 'CUSTOM', hasScenario: false, hasEmailTemplate: true }))).toEqual([]);
  });

  it('needs a recipient, and says so for the trial cap before the last click', () => {
    expect(codes(base({ recipientCount: 0 }))).toEqual(['recipients-missing']);
    expect(codes(base({ recipientCount: 51, recipientLimit: 50 }))).toEqual(['recipients-over-limit']);
    expect(codes(base({ recipientCount: 50, recipientLimit: 50 }))).toEqual([]);
    expect(codes(base({ recipientCount: 500, recipientLimit: null }))).toEqual([]);
  });

  it('needs a future date to schedule, and only then', () => {
    expect(codes(base({ scheduleMode: 'SCHEDULED' }))).toEqual(['date-missing']);
    expect(codes(base({ scheduleMode: 'SCHEDULED', scheduledUtcMs: 500 }))).toEqual(['date-past']);
    expect(codes(base({ scheduleMode: 'SCHEDULED', scheduledUtcMs: 5_000 }))).toEqual([]);
    expect(codes(base({ scheduleMode: 'DRAFT', scheduledUtcMs: 500 }))).toEqual([]);
  });

  it('needs an address for the report e-mail, once it is switched on', () => {
    expect(codes(base({ sendReportEmail: true, reportRecipients: 0 }))).toEqual(['report-recipients-missing']);
    expect(codes(base({ sendReportEmail: true, reportRecipients: 2 }))).toEqual([]);
  });

  it('holds back only the sending modes when the e-mail server is missing: a draft needs none', () => {
    expect(codes(base({ smtpMissing: true }))).toEqual([]);
    expect(codes(base({ smtpMissing: true, scheduleMode: 'NOW' }))).toEqual(['smtp-missing']);
    expect(codes(base({ smtpMissing: true, scheduleMode: 'SCHEDULED', scheduledUtcMs: 5_000 }))).toEqual(['smtp-missing']);
  });

  it('needs a name', () => {
    expect(codes(base({ name: '   ' }))).toEqual(['name-missing']);
  });

  it('attaches each problem to the step where it is fixed', () => {
    const issues = collectIssues(base({ hasScenario: false, recipientCount: 0, name: '' }));
    expect(issues.map((i) => i.step)).toEqual(['simulation', 'recipients', 'review']);
    expect(issuesOfStep(issues, 'recipients').map((i) => i.code)).toEqual(['recipients-missing']);
    expect(firstBlockedStep(issues)).toBe('simulation');
    expect(firstBlockedStep([])).toBeNull();
  });
});

describe('names and outcomes', () => {
  it('proposes the content and the month, or nothing yet', () => {
    expect(suggestedName('Facture à valider', 'novembre 2026')).toBe('Facture à valider — novembre 2026');
    expect(suggestedName(null, 'novembre 2026')).toBe('');
  });
  it('maps the sending mode to what happens', () => {
    expect([outcomeOf('DRAFT'), outcomeOf('SCHEDULED'), outcomeOf('NOW')]).toEqual(['draft', 'scheduled', 'launched']);
  });
});
