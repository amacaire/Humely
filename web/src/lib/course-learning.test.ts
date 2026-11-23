import { describe, expect, it } from 'vitest';
import { formatDurationFr, formatPercent, lineStatus, msFromAssignment, msFromStart, niceTicks, participation, retriesOf, scoreBuckets, sortLines, sortRows, type AssignmentDetail, type ReportLine } from './course-learning';

const line = (over: Partial<ReportLine>): ReportLine => ({ id: 'x', name: 'A', assigned: 1, overdueCount: 0, startedCount: 0, completedCount: 0, lastActivityAt: null, startedPercent: 0, completedPercent: 0, avgMsFromStart: null, avgMsFromAssignment: null, totalRetries: 0, avgRetries: 0, avgScore: null, ...over });

describe('formatDurationFr', () => {
  it('uses the reference wording', () => {
    expect(formatDurationFr(null)).toBe('—');
    expect(formatDurationFr(6 * 60_000)).toBe('6 Minutes');
    expect(formatDurationFr(60_000)).toBe('1 Minute');
    expect(formatDurationFr(12 * 3600_000)).toBe('12 Heures');
    expect(formatDurationFr(24 * 3600_000)).toBe('Un Jour');
    expect(formatDurationFr(14 * 86_400_000)).toBe('14 Jours');
    expect(formatDurationFr(60 * 86_400_000)).toBe('2 Mois');
  });
});

describe('sortLines', () => {
  const lines = [line({ id: '1', name: 'Zoé', avgScore: 50 }), line({ id: '2', name: 'Alice', avgScore: null }), line({ id: '3', name: 'Marc', avgScore: 90 })];
  it('sorts text with French collation', () => {
    expect(sortLines(lines, 'name', 'asc').map((l) => l.name)).toEqual(['Alice', 'Marc', 'Zoé']);
    expect(sortLines(lines, 'name', 'desc').map((l) => l.name)).toEqual(['Zoé', 'Marc', 'Alice']);
  });
  it('sorts numbers and always puts a missing value last, in either direction', () => {
    expect(sortLines(lines, 'avgScore', 'desc').map((l) => l.id)).toEqual(['3', '1', '2']);
    expect(sortLines(lines, 'avgScore', 'asc').map((l) => l.id)).toEqual(['1', '3', '2']);
  });
  it('does not mutate its input', () => {
    const copy = [...lines];
    sortLines(lines, 'name', 'asc');
    expect(lines).toEqual(copy);
  });
});

describe('formatPercent', () => {
  it('shows a dash for no value', () => {
    expect(formatPercent(null)).toBe('—');
    expect(formatPercent(93)).toBe('93%');
  });
});

describe('lineStatus', () => {
  it('tells apart nothing assigned, untouched, in progress and done', () => {
    expect(lineStatus({ assigned: 0, startedCount: 0, completedCount: 0 })).toBe('NONE');
    expect(lineStatus({ assigned: 3, startedCount: 0, completedCount: 0 })).toBe('NOT_STARTED');
    expect(lineStatus({ assigned: 3, startedCount: 2, completedCount: 1 })).toBe('IN_PROGRESS');
    expect(lineStatus({ assigned: 3, startedCount: 3, completedCount: 3 })).toBe('DONE');
  });
});

describe('sortLines on last activity', () => {
  it('sorts ISO dates chronologically, none last', () => {
    const ls = [line({ id: 'a', lastActivityAt: '2026-01-01T00:00:00Z' }), line({ id: 'b', lastActivityAt: null }), line({ id: 'c', lastActivityAt: '2026-03-01T00:00:00Z' })];
    expect(sortLines(ls, 'lastActivityAt', 'desc').map((l) => l.id)).toEqual(['c', 'a', 'b']);
  });
});

describe('scoreBuckets', () => {
  it('puts each score in its band — 0 in the first, 10 in the first, 11 in the second, 100 in the last', () => {
    const buckets = scoreBuckets([0, 10, 11, 80, 81, 100, 100]);
    expect(buckets.map((b) => b.label)).toEqual(['0-10', '11-20', '21-30', '31-40', '41-50', '51-60', '61-70', '71-80', '81-90', '91-100']);
    expect(buckets.map((b) => b.count)).toEqual([2, 1, 0, 0, 0, 0, 0, 1, 1, 2]);
  });
  it('is all zeros for no score', () => {
    expect(scoreBuckets([]).every((b) => b.count === 0)).toBe(true);
  });
});

describe('niceTicks', () => {
  it('gives whole-number ticks starting at 0 and reaching the max', () => {
    expect(niceTicks(0)).toEqual([0, 1]);
    expect(niceTicks(3)).toEqual([0, 1, 2, 3]);
    const t = niceTicks(14);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(14);
    expect(t.every(Number.isInteger)).toBe(true);
    expect(t.length).toBeLessThanOrEqual(8);
  });
});

const row = (over: Partial<AssignmentDetail> = {}): AssignmentDetail => ({ assignmentId: 'a', employeeId: 'e', employeeName: 'Alice', trainingId: 't', trainingTitle: 'Charte', trainingCategory: 'Sécurité', status: 'ASSIGNED', createdAt: '2026-01-01T10:00:00Z', startedAt: null, completedAt: null, bestScore: null, attemptCount: 0, attempts: [], ...over });

describe('participation', () => {
  it('counts done / in progress / not started and the completion percentage', () => {
    expect(participation([row({ status: 'COMPLETED' }), row({ status: 'COMPLETED' }), row({ status: 'IN_PROGRESS' }), row()])).toEqual({ done: 2, inProgress: 1, notStarted: 1, total: 4, donePercent: 50 });
    expect(participation([])).toMatchObject({ total: 0, donePercent: 0 });
  });
});

describe('row durations and retries', () => {
  const done = row({ status: 'COMPLETED', startedAt: '2026-01-01T11:00:00Z', completedAt: '2026-01-01T11:10:00Z', attemptCount: 3 });
  it('measures from start and from assignment, null while unfinished', () => {
    expect(msFromStart(done)).toBe(10 * 60_000);
    expect(msFromAssignment(done)).toBe(70 * 60_000);
    expect(msFromStart(row())).toBeNull();
    expect(msFromAssignment(row())).toBeNull();
  });
  it('counts attempts after the first as new attempts; none when never started', () => {
    expect(retriesOf(done)).toBe(2);
    expect(retriesOf(row({ attemptCount: 1 }))).toBe(0);
    expect(retriesOf(row())).toBeNull();
  });
});

describe('sortRows', () => {
  const rows = [row({ assignmentId: '1', trainingTitle: 'Zeta', bestScore: 40, status: 'COMPLETED' }), row({ assignmentId: '2', trainingTitle: 'Alpha', bestScore: null }), row({ assignmentId: '3', trainingTitle: 'Mu', bestScore: 90, status: 'IN_PROGRESS' })];
  const label = (r: AssignmentDetail) => r.trainingTitle;
  it('sorts by label, by score with missing values last, and by status', () => {
    expect(sortRows(rows, 'label', 'asc', label).map((r) => r.assignmentId)).toEqual(['2', '3', '1']);
    expect(sortRows(rows, 'bestScore', 'desc', label).map((r) => r.assignmentId)).toEqual(['3', '1', '2']);
    expect(sortRows(rows, 'bestScore', 'asc', label).map((r) => r.assignmentId)).toEqual(['1', '3', '2']);
    expect(sortRows(rows, 'status', 'desc', label).map((r) => r.assignmentId)).toEqual(['1', '3', '2']);
  });
  it('does not mutate its input', () => {
    const before = rows.map((r) => r.assignmentId);
    sortRows(rows, 'label', 'asc', label);
    expect(rows.map((r) => r.assignmentId)).toEqual(before);
  });
});
