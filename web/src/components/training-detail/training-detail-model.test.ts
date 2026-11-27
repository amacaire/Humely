import { describe, expect, it } from 'vitest';
import { assignmentReasonsOf, cycleFigures, cycleSentence, exclusionsOf, figuresOf, inviteSentence, nextCycleKind, progressOf, rulesOf, runView, type RunLike } from './training-detail-model';

describe('why someone receives nothing', () => {
  it('lists the exclusion reasons that really occurred, largest group first, and ignores the rest', () => {
    const list = exclusionsOf({ NO_ELIGIBLE_COURSE: 1, WEEKLY_CAP_REACHED: 3, NOT_PRIORITY: 0, NEW_COURSE: 9, WHATEVER: 4 });
    expect(list.map((e) => [e.code, e.people])).toEqual([['WEEKLY_CAP_REACHED', 3], ['NO_ELIGIBLE_COURSE', 1]]);
    expect(exclusionsOf(undefined)).toEqual([]);
  });
  it('says the rules at work, never an error, and covers every real cause of "no eligible course"', () => {
    const [e] = exclusionsOf({ NO_ELIGIBLE_COURSE: 1 });
    expect(e.detail).toMatch(/réussie ou en cours/);
    expect(e.detail).toMatch(/essais/);
    expect(JSON.stringify(exclusionsOf({ NO_ELIGIBLE_COURSE: 1, WEEKLY_CAP_REACHED: 1, NOT_PRIORITY: 1 })).toLowerCase()).not.toMatch(/erreur|problème|dysfonction/);
  });
  it('keeps the reasons a course WAS chosen apart', () => {
    expect(assignmentReasonsOf({ NEW_COURSE: 2, ROTATION_NEXT: 5, NO_ELIGIBLE_COURSE: 1 }).map((r) => r.code)).toEqual(['ROTATION_NEXT', 'NEW_COURSE']);
  });
});

describe('the next cycle', () => {
  it('keeps targeted people, courses to assign and people who receive nothing distinct', () => {
    expect(cycleFigures({ audienceCount: 6, willAssign: 4, reasonCounts: { WEEKLY_CAP_REACHED: 2 } })).toMatchObject({ targeted: 6, receiving: 4, notReceiving: 2 });
    expect(cycleFigures({ audienceCount: 1, willAssign: 0, reasonCounts: { NO_ELIGIBLE_COURSE: 1 } })).toMatchObject({ targeted: 1, receiving: 0, notReceiving: 1 });
    expect(cycleFigures({ audienceCount: 2, willAssign: 5 }).receiving).toBe(2); // never more courses than people
  });
  it('writes the headline the way a person would', () => {
    expect(cycleSentence({ targeted: 1, receiving: 0 })).toBe('Aucune formation à attribuer.');
    expect(cycleSentence({ targeted: 6, receiving: 1 })).toBe('1 formation sera attribuée, à 1 personne sur 6 ciblées.');
    expect(cycleSentence({ targeted: 6, receiving: 4 })).toBe('4 formations seront attribuées, à 4 personnes sur 6 ciblées.');
    expect(cycleSentence({ targeted: 0, receiving: 0 })).toMatch(/Personne/);
  });
  it('plans only what the scheduler will keep; a paused or draft programme only gets a theoretical preview', () => {
    const base = { status: 'ACTIVE', automationPaused: false, hasProposal: false, nextRunAt: '2026-12-01T10:00:00Z', blocked: false };
    expect(nextCycleKind(base)).toBe('planned');
    expect(nextCycleKind({ ...base, automationPaused: true })).toBe('suspended');
    expect(nextCycleKind({ ...base, status: 'PAUSED' })).toBe('preview-paused');
    expect(nextCycleKind({ ...base, status: 'DRAFT', nextRunAt: null })).toBe('preview-draft');
    expect(nextCycleKind({ ...base, hasProposal: true })).toBe('proposal');
    expect(nextCycleKind({ ...base, status: 'PAUSED', hasProposal: true })).toBe('proposal');
    expect(nextCycleKind({ ...base, blocked: true })).toBe('blocked');
    expect(nextCycleKind({ ...base, nextRunAt: null })).toBe('none');
    expect(nextCycleKind({ ...base, status: 'ARCHIVED' })).toBe('archived');
  });
});

describe('the figures', () => {
  it('never turns "nothing assigned yet" into 0 %, nor a missing score into 0', () => {
    expect(figuresOf(undefined, undefined)).toMatchObject({ assigned: 0, completionRate: null, avgScore: null, cyclesDone: 0 });
    expect(figuresOf({ overall: { cycleKey: '', assigned: 0, completed: 0, completionRate: 0, avgScore: null }, cycles: [] }, { total: 1, completed: 1, assigning: 0 })).toMatchObject({ completionRate: null, cyclesDone: 1, cyclesAssigning: 0 });
  });
  it('reads real figures as they are', () => {
    expect(figuresOf({ overall: { cycleKey: '', assigned: 4, completed: 1, completionRate: 0.25, avgScore: 80 }, cycles: [] }, { total: 12, completed: 10, assigning: 7 })).toEqual({ assigned: 4, completed: 1, completionRate: 0.25, avgScore: 80, cyclesDone: 10, cyclesAssigning: 7 });
  });
});

describe('progress', () => {
  const c = (key: string, rate: number, score: number | null) => ({ cycleKey: key, assigned: 4, completed: 2, completionRate: rate, avgScore: score });
  it('draws a curve only from three cycles, and leaves a cycle without score out of the score curve', () => {
    expect(progressOf(undefined).kind).toBe('empty');
    expect(progressOf({ overall: null, cycles: [c('2026-01-01', 0.5, 70), c('2026-02-01', 0.6, 75)] }).kind).toBe('few');
    const p = progressOf({ overall: null, cycles: [c('2026-03-01', 0.8, null), c('2026-01-01', 0.5, 70), c('2026-02-01', 0.6, 75)] });
    expect(p.kind).toBe('chart');
    if (p.kind === 'chart') { expect(p.cycles.map((x) => x.cycleKey)).toEqual(['2026-01-01', '2026-02-01', '2026-03-01']); expect(p.scored).toHaveLength(2); expect(p.last.cycleKey).toBe('2026-03-01'); }
  });
});

describe('a line of the history', () => {
  const run = (over: Partial<RunLike>): RunLike => ({ id: 'r', status: 'COMPLETED', scheduledAt: '2026-10-08T09:25:00Z', targetCount: 0, decisionContext: {}, errorMessage: null, inviteSummary: null, ...over });
  it('says a cycle that assigned nothing is the rules at work, with the reason and the numbers', () => {
    const v = runView(run({ decisionContext: { audienceCount: 1, reasonCounts: { NO_ELIGIBLE_COURSE: 1 } } }));
    expect(v).toMatchObject({ state: 'nothing', label: 'Exécuté, rien à assigner', targeted: 1, assigned: 0, withoutTraining: 1 });
    expect(v.summary).toBe('1 personne ciblée, aucune formation à assigner.');
    expect(v.note).toMatch(/pas une erreur/);
    expect(v.exclusions[0].code).toBe('NO_ELIGIBLE_COURSE');
    expect(v.expandable).toBe(true);
  });
  it('counts assigned courses against targeted people, and lists the people only when courses were assigned', () => {
    const v = runView(run({ targetCount: 4, decisionContext: { audienceCount: 6, reasonCounts: { NEW_COURSE: 4, WEEKLY_CAP_REACHED: 2 } } }));
    expect(v).toMatchObject({ state: 'assigned', assigned: 4, withoutTraining: 2, hasRecipients: true });
    expect(v.summary).toBe('4 formations assignées sur 6 personnes ciblées.');
    expect(runView(run({ targetCount: 1 })).summary).toBe('1 formation assignée.');
  });
  it('keeps the other states faithful to what was recorded', () => {
    expect(runView(run({ status: 'FAILED', errorMessage: 'Boum' }))).toMatchObject({ state: 'failed', note: 'Boum' });
    expect(runView(run({ status: 'SKIPPED', decisionContext: { reason: 'Aucun employé.' }, resultSummary: { repeats: 3 } })).note).toBe('Aucun employé. (constaté 3 fois)');
    expect(runView(run({ status: 'PLANNED', targetCount: 2 }))).toMatchObject({ state: 'proposal', label: 'En attente de votre accord' });
    expect(runView(run({ status: 'RUNNING' })).state).toBe('running');
    expect(runView(run({ status: 'CANCELLED' })).state).toBe('cancelled');
  });
  it('words the invitations of a cycle', () => {
    expect(inviteSentence({ sent: 3, failed: 1, pending: 2 })).toBe('3 e-mails envoyés · 1 échec d’envoi · 2 en cours d’envoi');
    expect(inviteSentence({ sent: 0, failed: 0, pending: 0 })).toBeNull();
    expect(inviteSentence(null)).toBeNull();
  });
});

describe('how the programme works', () => {
  const base = { poolMode: 'AUTO' as const, trainingIds: [], selectionStrategy: 'ROTATION', weeklyCap: 1, cooldownDays: 90, deadlineDays: null, reminderAfterDays: null, riskFocus: false, welcomeNewHires: false, mode: 'AUTOMATIC' as const };
  it('states the saved rules in plain words, only those that apply', () => {
    const rows = rulesOf(base);
    expect(rows.map((r) => r.label)).toEqual(['Formations', 'Plafond', 'Reproposition', 'Échéance', 'Relance']);
    expect(rows[1].value).toBe('1 formation par personne et par semaine au plus, tous programmes confondus');
    expect(rows[3].value).toBe('Aucune échéance');
    const full = rulesOf({ ...base, poolMode: 'MANUAL', trainingIds: ['a', 'b'], weeklyCap: 2, deadlineDays: 14, reminderAfterDays: 3, riskFocus: true, welcomeNewHires: true });
    expect(full[0].value).toBe('2 formations sélectionnées — la suivante à chaque cycle');
    expect(full.map((r) => r.label)).toEqual(['Formations', 'Plafond', 'Reproposition', 'Échéance', 'Relance', 'Ciblage', 'Nouvelles recrues']);
    expect(rulesOf({ ...base, welcomeNewHires: true, mode: 'MANUAL_APPROVAL' }).some((r) => r.label === 'Nouvelles recrues')).toBe(false);
  });
});
