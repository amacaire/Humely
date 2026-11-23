import { describe, expect, it } from 'vitest';
import { followUpSummary, inviteLabel, isSmallSample, lateness, progressParts, readImpact, staleCounts, themeRows } from './training-report-model';

describe('inviteLabel', () => {
  it('says what is known: an e-mail was sent, is being sent, failed — or that none was sent (never that the person has no address)', () => {
    expect(inviteLabel('SENT').label).toBe('E-mail envoyé');
    expect(inviteLabel('PENDING').tone).toBe('pending');
    expect(inviteLabel('FAILED').tone).toBe('failed');
    expect(inviteLabel('NOT_SENT')).toEqual({ label: 'Aucun e-mail envoyé', tone: 'none' });
    expect(inviteLabel(undefined).tone).toBe('none');
  });
});

describe('lateness and samples', () => {
  it('grades the follow-ups by the thresholds the report offers', () => {
    expect(lateness(58)).toBe('high');
    expect(lateness(30)).toBe('high');
    expect(lateness(26)).toBe('medium');
    expect(lateness(14)).toBe('medium');
    expect(lateness(9)).toBe('low');
  });
  it('treats fewer than five observations as small, and no observation as nothing to judge', () => {
    expect(isSmallSample(0)).toBe(false);
    expect(isSmallSample(4)).toBe(true);
    expect(isSmallSample(5)).toBe(false);
  });
});

describe('staleCounts', () => {
  it('counts the follow-ups of each person or course', () => {
    const rows = [{ employeeId: 'a', trainingId: 'x' }, { employeeId: 'a', trainingId: 'y' }, { employeeId: 'b', trainingId: 'x' }];
    expect(staleCounts(rows, 'employeeId').get('a')).toBe(2);
    expect(staleCounts(rows, 'trainingId').get('x')).toBe(2);
    expect(staleCounts(rows, 'employeeId').get('zzz')).toBeUndefined();
  });
});

describe('progressParts', () => {
  it('splits what was assigned into finished, started and not started, always adding up', () => {
    expect(progressParts({ assigned: 4, startedCount: 3, completedCount: 2 })).toEqual({ done: 2, inProgress: 1, notStarted: 1 });
    expect(progressParts({ assigned: 1, startedCount: 0, completedCount: 0 })).toEqual({ done: 0, inProgress: 0, notStarted: 1 });
    expect(progressParts({ assigned: 0, startedCount: 0, completedCount: 0 })).toEqual({ done: 0, inProgress: 0, notStarted: 0 });
  });
  it('never lets a count exceed what was assigned', () => {
    const p = progressParts({ assigned: 2, startedCount: 5, completedCount: 3 });
    expect(p.done + p.inProgress + p.notStarted).toBe(2);
  });
});

describe('themeRows', () => {
  it('drops themes with nothing assigned and puts the least advanced first', () => {
    const rows = themeRows([
      { category: 'B', assigned: 4, completed: 3, completionRate: 0.75, avgScore: 100 },
      { category: 'A', assigned: 1, completed: 0, completionRate: 0, avgScore: null },
      { category: 'Vide', assigned: 0, completed: 0, completionRate: 0, avgScore: null },
      { category: 'C', assigned: 3, completed: 2, completionRate: 2 / 3, avgScore: 90 },
    ]);
    expect(rows.map((r) => r.category)).toEqual(['A', 'C', 'B']);
  });
});

describe('readImpact', () => {
  const base = { pendingRetestCount: 2, trainedCount: 4, trainedSafeCount: 2, untrainedCount: 18, untrainedSafeCount: 7, trainedSafeRate: 0.5, untrainedSafeRate: 7 / 18 };
  it('gives the observed gap in whole points, who is ahead, and that the sample is small', () => {
    const r = readImpact(base);
    expect(r.gapPoints).toBe(11);
    expect(r.ahead).toBe('trained');
    expect(r.smallSample).toBe(true);
    expect(r.hasData).toBe(true);
  });
  it('compares nothing while a side has no observation, and never turns a missing rate into zero', () => {
    const r = readImpact({ ...base, trainedCount: 0, trainedSafeCount: 0, trainedSafeRate: null });
    expect(r.gapPoints).toBeNull();
    expect(r.ahead).toBeNull();
    expect(r.trained.rate).toBeNull();
  });
  it('is not small once both sides reach five observations, and can favour the other side', () => {
    const r = readImpact({ ...base, trainedCount: 6, trainedSafeRate: 0.3, untrainedSafeRate: 0.5 });
    expect(r.smallSample).toBe(false);
    expect(r.ahead).toBe('untrained');
    expect(r.gapPoints).toBe(20);
  });
  it('has no data when nobody was observed', () => {
    expect(readImpact({ ...base, trainedCount: 0, untrainedCount: 0, trainedSafeRate: null, untrainedSafeRate: null }).hasData).toBe(false);
  });
});

describe('followUpSummary', () => {
  it('counts people and assignments apart: one person can owe several courses', () => {
    expect(followUpSummary([{ employeeId: 'a' }, { employeeId: 'a' }, { employeeId: 'b' }])).toEqual({ people: 2, assignments: 3 });
    expect(followUpSummary([])).toEqual({ people: 0, assignments: 0 });
  });
});

import { trendBars, trendIsReliable } from './training-report-model';

describe('trend', () => {
  it('scales each month to the busiest one and keeps its score, without inventing empty months', () => {
    const bars = trendBars([{ period: '2026-01', completed: 4, avgScore: 80 }, { period: '2026-03', completed: 2, avgScore: null }]);
    expect(bars.map((b) => b.period)).toEqual(['2026-01', '2026-03']);
    expect(bars[0].share).toBe(1);
    expect(bars[1].share).toBe(0.5);
    expect(bars[1].avgScore).toBeNull();
    expect(bars[0].label.toLowerCase()).toContain('janvier');
  });
  it('is reliable only with three months and enough completions overall', () => {
    expect(trendIsReliable([{ completed: 4 }, { completed: 3 }])).toBe(false);
    expect(trendIsReliable([{ completed: 2 }, { completed: 2 }, { completed: 2 }])).toBe(false);
    expect(trendIsReliable([{ completed: 4 }, { completed: 3 }, { completed: 3 }])).toBe(true);
  });
});

import { scoreTone } from './training-report-model';
describe('scoreTone', () => {
  it('reads 80 and above as good, 50 to 79 as fair, below 50 as low', () => {
    expect(scoreTone(97)).toBe('good');
    expect(scoreTone(80)).toBe('good');
    expect(scoreTone(79)).toBe('fair');
    expect(scoreTone(50)).toBe('fair');
    expect(scoreTone(49)).toBe('low');
    expect(scoreTone(0)).toBe('low');
  });
});

import { courseMeta } from './course-meta';
describe('courseMeta', () => {
  it('tells two same-titled courses apart by theme, length, level and owner, skipping what is unknown', () => {
    expect(courseMeta({ category: 'Phishing', durationMinutes: 7, difficulty: 'BEGINNER', isPlatform: true })).toBe('Phishing · 7 min · Débutant · Humely');
    expect(courseMeta({ category: 'Phishing', durationMinutes: null, difficulty: null, isPlatform: false })).toBe('Phishing · Votre organisation');
    expect(courseMeta({ category: '', durationMinutes: 10, difficulty: null, isPlatform: false })).toBe('10 min · Votre organisation');
  });
});
