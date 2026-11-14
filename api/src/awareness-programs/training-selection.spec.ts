import { decideTraining, eligibilityOf, MAX_ATTEMPTS_PER_COURSE, stillEligible, type DecisionInput, type HistoryEntry } from './training-selection';

const NOW = new Date('2026-10-10T09:00:00Z');
const DAY = 24 * 60 * 60 * 1000;
const daysAgo = (days: number) => new Date(NOW.getTime() - days * DAY);
const pool = ['A', 'B', 'C'].map((trainingId) => ({ trainingId }));
const completed = (trainingId: string, score: number | null, days: number): HistoryEntry => ({ trainingId, status: 'COMPLETED', score, completedAt: daysAgo(days) });

function input(overrides: Partial<DecisionInput> = {}): DecisionInput {
  return { pool, history: [], strategy: 'FIXED', cooldownDays: 60, weeklyCap: 1, assignmentsInLast7Days: 0, lastProgramTrainingId: null, now: NOW, pickIndex: () => 0, ...overrides };
}

describe('eligibilityOf', () => {
  it('offers a course never assigned to this person', () => {
    expect(eligibilityOf('A', [], NOW, 60)).toEqual({ eligible: true, retry: false });
  });

  it('blocks a course still assigned or in progress, whatever its past results', () => {
    const history: HistoryEntry[] = [{ trainingId: 'A', status: 'IN_PROGRESS', score: 20, completedAt: null }];
    expect(eligibilityOf('A', history, NOW, 60)).toEqual({ eligible: false, block: 'IN_PROGRESS' });
  });

  it('never reassigns a course passed at 50 % or more', () => {
    expect(eligibilityOf('A', [completed('A', 50, 400)], NOW, 60)).toEqual({ eligible: false, block: 'MASTERED' });
    expect(eligibilityOf('A', [completed('A', 90, 400)], NOW, 60)).toEqual({ eligible: false, block: 'MASTERED' });
  });

  it('reassigns a course failed below 50 % once the cooldown has passed', () => {
    expect(eligibilityOf('A', [completed('A', 49, 61)], NOW, 60)).toEqual({ eligible: true, retry: true });
  });

  it('waits out the cooldown after a failed attempt', () => {
    expect(eligibilityOf('A', [completed('A', 30, 10)], NOW, 60)).toEqual({ eligible: false, block: 'COOLDOWN' });
  });

  it('keeps the best attempt: one passing score makes the course mastered', () => {
    expect(eligibilityOf('A', [completed('A', 20, 90), completed('A', 60, 70)], NOW, 60)).toEqual({ eligible: false, block: 'MASTERED' });
  });

  it('stops retaking a course that keeps failing', () => {
    const attempts = Array.from({ length: MAX_ATTEMPTS_PER_COURSE }, (_, i) => completed('A', 10, 200 + i));
    expect(eligibilityOf('A', attempts, NOW, 60)).toEqual({ eligible: false, block: 'MAX_ATTEMPTS' });
  });

  it('treats a finished course without any quiz score as mastered', () => {
    expect(eligibilityOf('A', [completed('A', null, 400)], NOW, 60)).toEqual({ eligible: false, block: 'MASTERED' });
  });
});

describe('decideTraining', () => {
  it('stops at the weekly cap without choosing anything', () => {
    expect(decideTraining(input({ assignmentsInLast7Days: 1 }))).toEqual({ trainingId: null, reasonCode: 'WEEKLY_CAP_REACHED' });
  });

  it('gives a failed course back before any new one, whatever the strategy', () => {
    const history = [completed('C', 40, 70)];
    expect(decideTraining(input({ history, strategy: 'ROTATION' }))).toEqual({ trainingId: 'C', reasonCode: 'RETRY_AFTER_FAILURE' });
    expect(decideTraining(input({ history, strategy: 'RANDOM' }))).toEqual({ trainingId: 'C', reasonCode: 'RETRY_AFTER_FAILURE' });
  });

  it('FIXED always offers the first course of the pool, and never silently switches to another one', () => {
    expect(decideTraining(input({ strategy: 'FIXED' }))).toEqual({ trainingId: 'A', reasonCode: 'NEW_COURSE' });
    expect(decideTraining(input({ strategy: 'FIXED', history: [completed('A', 90, 400)] }))).toEqual({ trainingId: null, reasonCode: 'NO_ELIGIBLE_COURSE' });
  });

  it('ROTATION moves on from the last course handed out, wrapping round the pool', () => {
    expect(decideTraining(input({ strategy: 'ROTATION', lastProgramTrainingId: 'A' }))).toEqual({ trainingId: 'B', reasonCode: 'ROTATION_NEXT' });
    expect(decideTraining(input({ strategy: 'ROTATION', lastProgramTrainingId: 'C' }))).toEqual({ trainingId: 'A', reasonCode: 'ROTATION_NEXT' });
  });

  it('ROTATION skips courses the person has already mastered', () => {
    const history = [completed('B', 95, 300)];
    expect(decideTraining(input({ strategy: 'ROTATION', lastProgramTrainingId: 'A', history }))).toEqual({ trainingId: 'C', reasonCode: 'ROTATION_NEXT' });
  });

  it('RANDOM draws among the eligible new courses with the injected generator', () => {
    const picks: number[] = [];
    const pickIndex = (n: number) => { picks.push(n); return n - 1; };
    expect(decideTraining(input({ strategy: 'RANDOM', pickIndex }))).toEqual({ trainingId: 'C', reasonCode: 'RANDOM_PICK' });
    expect(picks).toEqual([3]);
  });

  it('RANDOM never repeats the course handed out last when another choice exists', () => {
    const picks: number[] = [];
    const pickIndex = (n: number) => { picks.push(n); return 0; };
    const decision = decideTraining(input({ strategy: 'RANDOM', lastProgramTrainingId: 'A', pickIndex }));
    expect(decision).toEqual({ trainingId: 'B', reasonCode: 'RANDOM_PICK' });
    expect(picks).toEqual([2]);
  });

  it('RANDOM falls back to the last course when it is the only eligible one', () => {
    const history = [completed('B', 90, 300), completed('C', 90, 300)];
    expect(decideTraining(input({ strategy: 'RANDOM', lastProgramTrainingId: 'A', history, pickIndex: () => 0 }))).toEqual({ trainingId: 'A', reasonCode: 'RANDOM_PICK' });
  });

  it('reports NO_ELIGIBLE_COURSE when every course is mastered or still in progress', () => {
    const history = [completed('A', 90, 300), completed('B', 90, 300), { trainingId: 'C', status: 'ASSIGNED' as const, score: null, completedAt: null }];
    expect(decideTraining(input({ strategy: 'RANDOM', history }))).toEqual({ trainingId: null, reasonCode: 'NO_ELIGIBLE_COURSE' });
  });
});

describe('stillEligible (a proposal re-checked at approval)', () => {
  const base = { trainingId: 'A', now: NOW, cooldownDays: 60, weeklyCap: 1, assignmentsInLast7Days: 0 };

  it('stays eligible when nothing happened since the proposal', () => {
    expect(stillEligible({ ...base, history: [] })).toBe(true);
  });

  it('is withdrawn when the person finished the course meanwhile with a passing score', () => {
    expect(stillEligible({ ...base, history: [{ trainingId: 'A', status: 'COMPLETED', score: 90, completedAt: daysAgo(1) }] })).toBe(false);
  });

  it('is withdrawn when the person already has the course open', () => {
    expect(stillEligible({ ...base, history: [{ trainingId: 'A', status: 'ASSIGNED', score: null, completedAt: null }] })).toBe(false);
  });

  it('is withdrawn when the weekly ceiling was reached by another program', () => {
    expect(stillEligible({ ...base, history: [], assignmentsInLast7Days: 1 })).toBe(false);
  });
});
