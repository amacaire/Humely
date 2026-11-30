import { emptyWindow, parsePosturePeriod, postureRange, visibleGroups } from './training-posture';

describe('training posture rules', () => {
  it('defaults to 90 days and only accepts the risk module’s period keys', () => {
    expect(parsePosturePeriod()).toBe('90d');
    expect(parsePosturePeriod('7d')).toBe('90d');
    expect(parsePosturePeriod('toString')).toBe('90d');
    expect(parsePosturePeriod('1y')).toBe('1y');
    expect(parsePosturePeriod('30d')).toBe('30d');
  });

  it('builds the window and an equally long previous window that ends where the window starts', () => {
    const now = new Date('2026-11-28T12:00:00Z');
    const r = postureRange('30d', now);
    expect(r.days).toBe(30);
    expect(r.to.getTime()).toBe(now.getTime());
    expect(r.to.getTime() - r.from.getTime()).toBe(30 * 86_400_000);
    expect(r.previousTo.getTime()).toBe(r.from.getTime());
    expect(r.previousTo.getTime() - r.previousFrom.getTime()).toBe(30 * 86_400_000);
    expect(postureRange('1y', now).days).toBe(365);
  });

  it('lists only the groups that reach the confidentiality threshold, in name order', () => {
    const rows = [
      { groupId: 'b', name: 'Finance', people: 12, trainedPeople: 3, assigned: 4, completed: 3 },
      { groupId: 'a', name: 'Achats', people: 4, trainedPeople: 4, assigned: 4, completed: 4 },
      { groupId: 'c', name: 'Direction', people: 5, trainedPeople: 0, assigned: 0, completed: 0 },
    ];
    expect(visibleGroups(rows, 5).map((g) => g.groupId)).toEqual(['c', 'b']);
    expect(visibleGroups(rows, 3).map((g) => g.groupId)).toEqual(['a', 'c', 'b']);
  });

  it('starts every window from zero, with no invented average', () => {
    expect(emptyWindow()).toEqual({ assigned: 0, cohortCompleted: 0, completed: 0, trainedPeople: 0, avgScore: null, scored: 0 });
  });
});
