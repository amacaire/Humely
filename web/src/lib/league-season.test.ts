import { describe, expect, it } from 'vitest';
import type { EnabledHub, PalmaresSeason } from './gamification-types';
import { goalNumbers, palmaresSeasons, podiumKind, seasonProgress, selectedPalmares, titleConditions } from './league-season';

describe('seasonProgress', () => {
  const season = { start: '2026-10-31T23:00:00.000Z', end: '2026-11-30T23:00:00.000Z', closed: false };
  it('measures how far into the month the season is', () => {
    const p = seasonProgress(season, new Date('2026-11-15T23:00:00.000Z'));
    expect(p).toEqual({ elapsedPercent: 50, elapsedDays: 15, totalDays: 30 });
  });
  it('is complete once closed, and never outside 0–100', () => {
    expect(seasonProgress({ ...season, closed: true }, new Date('2027-01-01T00:00:00Z')).elapsedPercent).toBe(100);
    expect(seasonProgress(season, new Date('2026-10-01T00:00:00Z')).elapsedPercent).toBe(0);
    expect(seasonProgress(season, new Date('2026-12-30T00:00:00Z')).elapsedPercent).toBe(100);
  });
});

describe('goalNumbers', () => {
  it('turns the percentage target into people', () => {
    expect(goalNumbers({ participants: 6, population: 78, percent: 8, target: 50, reached: false })).toEqual({ needed: 39, contributed: 6, missing: 33 });
    expect(goalNumbers({ participants: 40, population: 78, percent: 51, target: 50, reached: true })).toEqual({ needed: 39, contributed: 40, missing: 0 });
    expect(goalNumbers({ participants: 0, population: 23, percent: 0, target: 50, reached: false }).needed).toBe(12);
  });
});

describe('podiumKind', () => {
  const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ rank: i + 1 }));
  it('never builds a podium out of fewer people than there are', () => {
    expect(podiumKind(rows(0))).toBe('empty');
    expect(podiumKind(rows(1))).toBe('solo');
    expect(podiumKind(rows(2))).toBe('duo');
    expect(podiumKind(rows(3))).toBe('full');
  });
  it('counts a place held outside a limited manager’s groups as taken', () => {
    expect(podiumKind(rows(1), [2])).toBe('duo');
    expect(podiumKind(rows(0), [1])).toBe('solo');
  });
});

describe('titleConditions', () => {
  const hub = (over: Partial<{ participants: number; leader: number | null; closed: boolean; awarded: boolean }> = {}) => ({
    participants: over.participants ?? 1,
    season: { closed: over.closed ?? false },
    podium: { rows: over.leader === null ? [] : [{ rank: 1, score: over.leader ?? 15 }], titleAwarded: over.awarded ?? false, minParticipants: 3 },
    ruleSummary: { titleMinScore: 60 },
  }) as unknown as EnabledHub;

  it('states both conditions with where the season stands', () => {
    const c = titleConditions(hub());
    expect(c.participants).toEqual({ have: 1, need: 3, met: false });
    expect(c.score).toEqual({ have: 15, need: 60, met: false });
  });
  it('has no score line without a leader, and is met when it is', () => {
    expect(titleConditions(hub({ leader: null })).score).toBeNull();
    const c = titleConditions(hub({ participants: 5, leader: 80, closed: true, awarded: true }));
    expect(c.participants.met && c.score?.met && c.awarded && c.closed).toBe(true);
  });
});

describe('palmares', () => {
  const season = (key: string, n: number): PalmaresSeason => ({ key, label: key, participants: n, titleAwarded: n >= 3, podium: Array.from({ length: n }, (_, i) => ({ rank: i + 1, score: 10, level: 1, levelName: 'x', levelIcon: 'x', you: false, label: 'a', initials: null })), rising: null });
  it('keeps seasons that had a podium and picks the requested one, else the newest', () => {
    const list = palmaresSeasons([season('2026-10', 3), season('2026-09', 0), season('2026-08', 2)]);
    expect(list.map((s) => s.key)).toEqual(['2026-10', '2026-08']);
    expect(selectedPalmares(list, '2026-08')?.key).toBe('2026-08');
    expect(selectedPalmares(list, 'gone')?.key).toBe('2026-10');
    expect(selectedPalmares([], null)).toBeNull();
  });
});
