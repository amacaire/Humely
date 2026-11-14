import { endOfDueDate, assignmentLine, assignmentOrigin, hasStarted, isOverdue, learningState, summarizeAssignments, type AssignmentFact } from './learning-summary';

const NOW = new Date('2026-11-13T12:00:00Z');
const day = (n: number) => new Date(NOW.getTime() + n * 86_400_000);
const fact = (over: Partial<AssignmentFact> = {}): AssignmentFact => ({ status: 'ASSIGNED', startedAt: null, completedAt: null, dueAt: null, inviteStatus: 'SENT', ...over });

describe('predicates', () => {
  it('a course with no due date is never overdue, whatever its age', () => {
    expect(isOverdue(fact(), NOW)).toBe(false);
  });
  it('an open course past its due date is overdue; a completed one never is', () => {
    expect(isOverdue(fact({ dueAt: day(-1) }), NOW)).toBe(true);
    expect(isOverdue(fact({ dueAt: day(1) }), NOW)).toBe(false);
    expect(isOverdue(fact({ status: 'COMPLETED', completedAt: day(-3), dueAt: day(-5) }), NOW)).toBe(false);
    expect(isOverdue(fact({ status: 'RETAKE_REQUIRED', dueAt: day(-1) }), NOW)).toBe(true);
  });
  it('started means a status past ASSIGNED or a start date', () => {
    expect(hasStarted(fact())).toBe(false);
    expect(hasStarted(fact({ startedAt: day(-1) }))).toBe(true);
    expect(hasStarted(fact({ status: 'IN_PROGRESS' }))).toBe(true);
    expect(hasStarted(fact({ status: 'COMPLETED' }))).toBe(true);
  });
});

describe('learningState', () => {
  const c = (over: Partial<Parameters<typeof learningState>[0]>) => ({ assigned: 2, completed: 0, started: 0, overdue: 0, inviteFailed: 0, ...over });
  it('is NONE without any assignment', () => expect(learningState(c({ assigned: 0 }))).toBe('NONE'));
  it('puts overdue above a lost invitation, and both above progress', () => {
    expect(learningState(c({ overdue: 1, inviteFailed: 1 }))).toBe('OVERDUE');
    expect(learningState(c({ inviteFailed: 1, started: 2, completed: 1 }))).toBe('INVITE_FAILED');
  });
  it('is UP_TO_DATE only when everything is completed', () => {
    expect(learningState(c({ completed: 2, started: 2 }))).toBe('UP_TO_DATE');
    expect(learningState(c({ completed: 1, started: 1 }))).toBe('IN_PROGRESS');
  });
  it('is NEVER_STARTED when nothing was ever started', () => expect(learningState(c({}))).toBe('NEVER_STARTED'));
});

describe('summarizeAssignments', () => {
  it('summarises a mixed person: one done, one overdue, one with a lost invitation', () => {
    const s = summarizeAssignments([
      fact({ status: 'COMPLETED', startedAt: day(-9), completedAt: day(-8) }),
      fact({ status: 'IN_PROGRESS', startedAt: day(-2), dueAt: day(-1) }),
      fact({ inviteStatus: 'FAILED', dueAt: day(10) }),
      fact({ dueAt: day(4) }),
    ], NOW);
    expect(s).toMatchObject({ state: 'OVERDUE', assigned: 4, completed: 1, overdue: 1, inviteFailed: 1, notStarted: 2 });
    expect(s.nextDueAt).toBe(day(4).toISOString());
    expect(s.lastActivityAt).toBe(day(-2).toISOString());
  });
  it('an empty list is NONE with no dates', () => {
    expect(summarizeAssignments([], NOW)).toMatchObject({ state: 'NONE', assigned: 0, nextDueAt: null, lastActivityAt: null });
  });
  it('ignores a due date already passed for the "next" one', () => {
    expect(summarizeAssignments([fact({ dueAt: day(-3) })], NOW).nextDueAt).toBeNull();
  });
  it('a person who only has not-started courses and no due date is NEVER_STARTED', () => {
    expect(summarizeAssignments([fact(), fact()], NOW).state).toBe('NEVER_STARTED');
  });
});

describe('assignmentOrigin / assignmentLine', () => {
  it('names the origin only as far as the data says', () => {
    expect(assignmentOrigin({ programId: 'p', campaignId: null })).toBe('PROGRAM');
    expect(assignmentOrigin({ programId: null, campaignId: 'c' })).toBe('CAMPAIGN');
    expect(assignmentOrigin({ programId: null, campaignId: null })).toBe('MANUAL');
  });
  it('gives each assignment one line state', () => {
    expect(assignmentLine(fact({ status: 'COMPLETED' }), NOW)).toBe('COMPLETED');
    expect(assignmentLine(fact({ dueAt: day(-1), inviteStatus: 'FAILED' }), NOW)).toBe('OVERDUE');
    expect(assignmentLine(fact({ inviteStatus: 'FAILED' }), NOW)).toBe('INVITE_FAILED');
    expect(assignmentLine(fact({ status: 'RETAKE_REQUIRED', startedAt: day(-1) }), NOW)).toBe('RETAKE_REQUIRED');
    expect(assignmentLine(fact({ status: 'IN_PROGRESS' }), NOW)).toBe('IN_PROGRESS');
    expect(assignmentLine(fact(), NOW)).toBe('NOT_STARTED');
  });
});

describe('endOfDueDate', () => {
  it('ends the day at 23:59:59 in the organisation zone (Paris, winter = UTC+1)', () => {
    expect(endOfDueDate('2026-12-15', 'Europe/Paris')?.toISOString()).toBe('2026-12-15T22:59:59.000Z');
  });
  it('is right on the day the clocks go forward (Paris, 29 March 2026: UTC+2 from 02:00)', () => {
    expect(endOfDueDate('2026-03-29', 'Europe/Paris')?.toISOString()).toBe('2026-03-29T21:59:59.000Z');
  });
  it('is right on the day the clocks go back (Paris, 25 October 2026)', () => {
    expect(endOfDueDate('2026-10-25', 'Europe/Paris')?.toISOString()).toBe('2026-10-25T22:59:59.000Z');
  });
  it('differs by zone: the same day ends later in New York', () => {
    expect(endOfDueDate('2026-12-15', 'America/New_York')?.toISOString()).toBe('2026-12-16T04:59:59.000Z');
    expect(endOfDueDate('2026-12-15', 'UTC')?.toISOString()).toBe('2026-12-15T23:59:59.000Z');
  });
  it('rolls over month ends and refuses dates that do not exist', () => {
    expect(endOfDueDate('2026-12-31', 'UTC')?.toISOString()).toBe('2026-12-31T23:59:59.000Z');
    expect(endOfDueDate('2026-02-30', 'UTC')).toBeNull();
    expect(endOfDueDate('15/12/2026', 'UTC')).toBeNull();
    expect(endOfDueDate('', 'UTC')).toBeNull();
  });
});
