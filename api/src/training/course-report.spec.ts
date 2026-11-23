import { aggregate, isOverdue, coursesReport, dropOff, formatDurationFr, overviewReport, questionStats, staleAssignments, toCsv, usersReport, type AssignmentRow } from './course-report';

const at = (iso: string) => new Date(iso);
const row = (over: Partial<AssignmentRow> = {}): AssignmentRow => ({
  assignmentId: 'a', employeeId: 'e1', employeeName: 'Alice Martin', trainingId: 't1', trainingTitle: 'Charte', trainingCategory: 'Sécurité générale', status: 'ASSIGNED',
  createdAt: at('2026-01-01T10:00:00Z'), startedAt: null, completedAt: null, bestScore: null, attemptCount: 0, lastActivityAt: null, ...over,
});
const done = (over: Partial<AssignmentRow> = {}) => row({ status: 'COMPLETED', startedAt: at('2026-01-01T11:00:00Z'), completedAt: at('2026-01-01T11:10:00Z'), bestScore: 80, attemptCount: 1, ...over });

describe('aggregate', () => {
  it('counts assigned/started/completed as percentages of what was assigned', () => {
    const line = aggregate('e1', 'Alice', [row(), row({ status: 'IN_PROGRESS', startedAt: at('2026-01-02T00:00:00Z'), attemptCount: 1 }), done(), done()]);
    expect(line).toMatchObject({ assigned: 4, startedPercent: 75, completedPercent: 50 });
  });
  it('measures completion time from the start and from the assignment', () => {
    const line = aggregate('e1', 'Alice', [done()]);
    expect(line.avgMsFromStart).toBe(10 * 60_000);
    expect(line.avgMsFromAssignment).toBe(70 * 60_000);
  });
  it('counts every attempt after the first as a new attempt, and averages over started courses', () => {
    const line = aggregate('e1', 'Alice', [done({ attemptCount: 3 }), done({ attemptCount: 1 }), row()]);
    expect(line.totalRetries).toBe(2);
    expect(line.avgRetries).toBe(1);
  });
  it('averages the best scores, ignoring courses with no score; null when none', () => {
    expect(aggregate('e', 'A', [done({ bestScore: 100 }), done({ bestScore: 50 }), done({ bestScore: null })]).avgScore).toBe(75);
    expect(aggregate('e', 'A', [row()]).avgScore).toBeNull();
  });
  it('handles an empty group without dividing by zero', () => {
    expect(aggregate('e', 'A', [])).toMatchObject({ assigned: 0, startedPercent: 0, completedPercent: 0, avgRetries: 0 });
  });
});

describe('aggregate — counts and last activity', () => {
  it('exposes started/completed as counts, not only percentages', () => {
    const line = aggregate('e', 'A', [row(), row({ status: 'IN_PROGRESS', attemptCount: 1 }), done(), done()]);
    expect(line).toMatchObject({ assigned: 4, startedCount: 3, completedCount: 2 });
  });
  it('reports the most recent activity across assignments, null when nothing happened', () => {
    expect(aggregate('e', 'A', [row()]).lastActivityAt).toBeNull();
    const line = aggregate('e', 'A', [row({ lastActivityAt: at('2026-02-01T00:00:00Z') }), row({ lastActivityAt: at('2026-03-01T00:00:00Z') })]);
    expect(line.lastActivityAt).toBe('2026-03-01T00:00:00.000Z');
  });
});

describe('usersReport / coursesReport — nobody is hidden', () => {
  it('lists people and courses that have no assignment yet, with zeros', () => {
    const users = usersReport([row()], [{ id: 'e1', name: 'Alice Martin' }, { id: 'e9', name: 'Zoé Sans-cours' }]);
    expect(users.map((l) => [l.name, l.assigned])).toEqual([['Alice Martin', 1], ['Zoé Sans-cours', 0]]);
    expect(users[1]).toMatchObject({ startedCount: 0, completedCount: 0, avgScore: null, lastActivityAt: null });
    const courses = coursesReport([], [{ id: 't5', name: 'Nouveau cours' }]);
    expect(courses).toHaveLength(1);
    expect(courses[0].assigned).toBe(0);
  });
  it('does not duplicate a known person who already has rows', () => {
    expect(usersReport([row()], [{ id: 'e1', name: 'Alice Martin' }])).toHaveLength(1);
  });
});

describe('usersReport / coursesReport', () => {
  it('groups by person and by course, sorted by name', () => {
    const rows = [row({ employeeId: 'e2', employeeName: 'Zoé' }), row(), done({ trainingId: 't2', trainingTitle: 'Phishing' })];
    expect(usersReport(rows).map((l) => [l.name, l.assigned])).toEqual([['Alice Martin', 2], ['Zoé', 1]]);
    expect(coursesReport(rows).map((l) => [l.name, l.assigned])).toEqual([['Charte', 2], ['Phishing', 1]]);
  });
});

describe('toCsv', () => {
  it('quotes separators and neutralises spreadsheet formulas', () => {
    const csv = toCsv(['Nom', 'Note'], [['=HYPERLINK("x")', 90], ['A;B', null]]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")";90`);
    expect(csv).toContain('"A;B";');
    expect(csv.startsWith('﻿Nom;Note')).toBe(true);
  });
});

describe('questionStats', () => {
  const questions = [{ id: 'q1', prompt: 'Reconnaître un lien suspect', kind: 'SINGLE' }, { id: 'q2', prompt: 'Vrai ou faux ?', kind: 'TRUE_FALSE' }];
  it('computes a success percentage per question from completed attempts only', () => {
    const answers = [{ q1: { correct: true }, q2: { correct: false } }, { q1: { correct: false }, q2: { correct: false } }, { q1: { correct: true } }];
    expect(questionStats(questions, answers)).toEqual([
      { questionId: 'q2', prompt: 'Vrai ou faux ?', kind: 'TRUE_FALSE', answered: 2, correct: 0, correctPercent: 0 },
      { questionId: 'q1', prompt: 'Reconnaître un lien suspect', kind: 'SINGLE', answered: 3, correct: 2, correctPercent: 67 },
    ]);
  });
  it('breaks a percentage tie in favour of the question with more answers (more confidence)', () => {
    // q1: 1/2 correct = 50%. q2: 2/4 correct = 50% too, but with twice the sample.
    const answers = [
      { q1: { correct: true }, q2: { correct: true } },
      { q1: { correct: false }, q2: { correct: false } },
      { q2: { correct: true } },
      { q2: { correct: false } },
    ];
    const stats = questionStats(questions, answers);
    expect(stats.map((s) => s.questionId)).toEqual(['q2', 'q1']);
  });
  it('never reports a question nobody has answered — nothing to act on yet', () => {
    expect(questionStats(questions, [{ q1: { correct: true } }])).toEqual([{ questionId: 'q1', prompt: 'Reconnaître un lien suspect', kind: 'SINGLE', answered: 1, correct: 1, correctPercent: 100 }]);
  });
  it('handles no attempts at all without dividing by zero', () => {
    expect(questionStats(questions, [])).toEqual([]);
  });
});

describe('staleAssignments', () => {
  const now = at('2026-03-01T00:00:00Z');
  it('flags unfinished assignments at or past the threshold, oldest first', () => {
    const rows = [
      row({ assignmentId: 'a1', employeeName: 'Alice', createdAt: at('2026-02-01T00:00:00Z') }), // 28 days
      row({ assignmentId: 'a2', employeeName: 'Bob', status: 'IN_PROGRESS', createdAt: at('2026-02-20T00:00:00Z') }), // 9 days
      row({ assignmentId: 'a3', employeeName: 'Chloé', createdAt: at('2026-02-25T00:00:00Z') }), // 4 days: too recent
    ];
    const stale = staleAssignments(rows, now, 14);
    expect(stale.map((s) => s.assignmentId)).toEqual(['a1']);
    expect(stale[0]).toMatchObject({ employeeName: 'Alice', daysSinceAssigned: 28, status: 'ASSIGNED' });
  });
  it('never flags a completed assignment, however old', () => {
    expect(staleAssignments([done({ createdAt: at('2025-01-01T00:00:00Z') })], now, 14)).toEqual([]);
  });
  it('has no false positives right at the boundary', () => {
    expect(staleAssignments([row({ createdAt: at('2026-02-15T00:00:00Z') })], now, 14)).toHaveLength(1); // exactly 14 days
    expect(staleAssignments([row({ createdAt: at('2026-02-16T00:00:00Z') })], now, 14)).toHaveLength(0); // 13 days
  });
});

describe('overviewReport', () => {
  it('computes org-wide totals across every assignment, regardless of category or person', () => {
    const rows = [done({ bestScore: 100 }), done({ bestScore: 50 }), row(), row({ status: 'IN_PROGRESS', attemptCount: 1 })];
    expect(overviewReport(rows).totals).toMatchObject({ assigned: 4, completed: 2, completionRate: 0.5, avgScore: 75 });
    expect(overviewReport(rows).totals.scored).toBe(2); // the denominator of avgScore: unscored assignments are not zeros
  });
  it('handles no assignments at all without dividing by zero', () => {
    expect(overviewReport([]).totals).toMatchObject({ assigned: 0, completed: 0, completionRate: 0, avgScore: null, scored: 0 });
  });
  it('groups by category, each with its own completion rate and average score', () => {
    const rows = [
      done({ trainingCategory: 'Phishing', bestScore: 90 }),
      row({ trainingCategory: 'Phishing' }),
      done({ trainingCategory: 'Mots de passe', bestScore: 40 }),
    ];
    const byCategory = overviewReport(rows).byCategory;
    expect(byCategory).toEqual([
      { category: 'Mots de passe', assigned: 1, completed: 1, completionRate: 1, avgScore: 40 },
      { category: 'Phishing', assigned: 2, completed: 1, completionRate: 0.5, avgScore: 90 },
    ]);
  });
  it('buckets the trend by the month an assignment was actually completed, oldest first, skipping months with nothing', () => {
    const rows = [
      done({ completedAt: at('2026-01-15T00:00:00Z'), bestScore: 60 }),
      done({ completedAt: at('2026-01-20T00:00:00Z'), bestScore: 80 }),
      done({ completedAt: at('2026-03-05T00:00:00Z'), bestScore: 100 }),
    ];
    expect(overviewReport(rows).trend).toEqual([
      { period: '2026-01', completed: 2, avgScore: 70 },
      { period: '2026-03', completed: 1, avgScore: 100 },
    ]);
  });
  it('never buckets an assignment that was never completed, even with a lingering score', () => {
    expect(overviewReport([row({ bestScore: 55 })]).trend).toEqual([]);
  });
  it('exposes every completed assignment’s best score, unscored ones excluded, for the shared score histogram', () => {
    expect(overviewReport([done({ bestScore: 70 }), done({ bestScore: null }), row()]).completedScores).toEqual([70]);
  });
  it('counts participation by status, in the exact shape the web’s ParticipationDonut already expects', () => {
    const rows = [done(), done(), row({ status: 'IN_PROGRESS', attemptCount: 1 }), row(), row()];
    expect(overviewReport(rows).participation).toEqual({ done: 2, inProgress: 1, notStarted: 2, total: 5, donePercent: 40 });
  });
});

describe('formatDurationFr', () => {
  it('uses the reference wording', () => {
    expect(formatDurationFr(null)).toBe('—');
    expect(formatDurationFr(6 * 60_000)).toBe('6 Minutes');
    expect(formatDurationFr(12 * 3600_000)).toBe('12 Heures');
    expect(formatDurationFr(24 * 3600_000)).toBe('Un Jour');
    expect(formatDurationFr(14 * 86_400_000)).toBe('14 Jours');
    expect(formatDurationFr(60 * 86_400_000)).toBe('2 Mois');
  });
});

describe('dropOff', () => {
  const t0 = new Date('2026-01-01T10:00:00Z');
  const at = (minutes: number) => new Date(t0.getTime() + minutes * 60_000);
  const titles = new Map([['a', { title: 'Intro', type: 'SLIDE' }], ['b', { title: 'Quiz', type: 'QUESTION' }], ['c', { title: 'Fin', type: 'SLIDE' }]]);
  const open = (lastItemId: string | null) => ({ lastItemId, completed: false, score: null, startedAt: t0, completedAt: null });
  const done = (score: number | null, minutes: number) => ({ lastItemId: 'c', completed: true, score, startedAt: t0, completedAt: at(minutes) });

  it('is all zeros without any attempt', () => {
    expect(dropOff([], titles)).toEqual({ started: 0, completed: 0, abandoned: 0, completionPercent: 0, avgScore: null, avgDurationMinutes: null, stoppedAt: [], noProgress: 0 });
  });
  it('counts starts, completions, rate, average score and duration (only over what was completed)', () => {
    const r = dropOff([done(100, 10), done(50, 20), done(null, 30), open('a')], titles);
    expect(r).toMatchObject({ started: 4, completed: 3, abandoned: 1, completionPercent: 75, avgScore: 75, avgDurationMinutes: 20 });
  });
  it('groups unfinished attempts by the last content opened, most frequent first, with the share of all unfinished', () => {
    const r = dropOff([open('b'), open('b'), open('b'), open('a'), done(80, 5)], titles);
    expect(r.stoppedAt).toEqual([{ itemId: 'b', title: 'Quiz', type: 'QUESTION', count: 3, percent: 75 }, { itemId: 'a', title: 'Intro', type: 'SLIDE', count: 1, percent: 25 }]);
  });
  it('puts an attempt that never opened anything, or stopped on a content that no longer exists, under noProgress', () => {
    const r = dropOff([open(null), open('gone'), open('a')], titles);
    expect(r.noProgress).toBe(2);
    expect(r.stoppedAt).toHaveLength(1);
  });
  it('breaks ties by id so the order never flickers', () => {
    expect(dropOff([open('b'), open('a')], titles).stoppedAt.map((s) => s.itemId)).toEqual(['a', 'b']);
  });
});

describe('overdue assignments', () => {
  const now = at('2026-02-01T00:00:00Z');
  it('counts unfinished assignments past their deadline, never a completed one', () => {
    const late = row({ dueAt: at('2026-01-15T00:00:00Z') });
    const doneLate = done({ dueAt: at('2026-01-15T00:00:00Z') });
    const upcoming = row({ dueAt: at('2026-03-01T00:00:00Z') });
    const noDeadline = row({ dueAt: null });
    expect(aggregate('c', 'C', [late, doneLate, upcoming, noDeadline], now).overdueCount).toBe(1);
    expect(isOverdue(doneLate, now)).toBe(false);
    expect(isOverdue(noDeadline, now)).toBe(false);
  });
});
