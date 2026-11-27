import { describe, expect, it } from 'vitest';
import type { GroupsHistory } from './risk';
import { buildHistoryModel, measuresText, pickFocus, seriesSummary } from './risk-groups-history';

const day = (offset: number) => new Date(Date.UTC(2026, 10, 27) - offset * 86_400_000).toISOString().slice(0, 10);
const history = (groups: GroupsHistory['groups'], period: GroupsHistory['period'] = '90d'): GroupsHistory => ({ period, minGroupSize: 3, from: day(90), to: day(0), groups });
const pts = (...pairs: Array<[number, number]>) => pairs.map(([offset, maturity]) => ({ date: day(offset), maturity }));
const names = [{ groupId: 'a', name: 'Alpha' }, { groupId: 'b', name: 'Bravo' }, { groupId: 'c', name: 'Charlie' }];

describe('buildHistoryModel', () => {
  it('is empty without a history, and draws nothing for a group the server did not publish', () => {
    expect(buildHistoryModel(undefined, names).empty).toBe(true);
    const model = buildHistoryModel(history([{ groupId: 'a', points: pts([60, 50], [30, 55], [0, 60]) }]), names);
    expect(model.series.map((s) => s.points.length)).toEqual([3, 0, 0]);
    expect(model.lines).toBe(1);
    expect(model.empty).toBe(false);
  });

  it('lays the points on the chosen window, oldest first, empty months staying empty', () => {
    const [s] = buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60], [90, 50]) }]), names).series;
    expect(s.points.map((p) => p.value)).toEqual([50, 60]);
    expect(s.points[0].t).toBeCloseTo(0, 2);
    expect(s.points[1].t).toBeCloseTo(1, 2);
    const [short] = buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60], [10, 58]) }]), names).series;
    expect(short.points[0].t).toBeGreaterThan(0.85);
  });

  it('drops a point outside the window', () => {
    const [s] = buildHistoryModel(history([{ groupId: 'a', points: pts([200, 10], [30, 55], [0, 60]) }]), names).series;
    expect(s.points.map((p) => p.value)).toEqual([55, 60]);
  });

  it('cuts the line where more than three weeks separate two measures', () => {
    const [s] = buildHistoryModel(history([{ groupId: 'a', points: pts([80, 50], [75, 51], [30, 60], [25, 61]) }]), names).series;
    expect(s.runs).toEqual([[0, 1], [2, 3]]);
  });

  it('calls a short series fragile, and a series with a single measure a dot, not a line', () => {
    const model = buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60]) }, { groupId: 'b', points: pts([0, 60], [10, 61]) }]), names);
    expect(model.series[0].lowSample).toBe(true);
    expect(model.lines).toBe(1);
    const many = Array.from({ length: 6 }, (_, i) => [i * 10, 50 + i] as [number, number]);
    expect(buildHistoryModel(history([{ groupId: 'a', points: pts(...many) }]), names).series[0].lowSample).toBe(false);
  });

  it('has no line at all when every series is a single measure', () => {
    expect(buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60]) }]), names).empty).toBe(true);
  });

  it('never turns a missing value into a point', () => {
    const bad = history([{ groupId: 'a', points: [{ date: day(0), maturity: Number.NaN }, ...pts([10, 60])] }]);
    expect(buildHistoryModel(bad, names).series[0].points).toHaveLength(1);
  });
});

describe('pickFocus', () => {
  const model = buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60]) }, { groupId: 'b', points: pts([0, 60], [10, 61]) }, { groupId: 'c', points: pts([0, 40], [10, 41]) }]), names);
  it('keeps the reader’s choice while it has something to draw', () => {
    expect(pickFocus(model, 'b', ['c', 'b', 'a'])).toBe('b');
    expect(pickFocus(model, 'a', ['c', 'b', 'a'])).toBe('a');
  });
  it('otherwise starts with the lowest maturity that has a line', () => {
    expect(pickFocus(model, null, ['a', 'c', 'b'])).toBe('c');
    expect(pickFocus(model, 'zzz', ['a', 'b', 'c'])).toBe('b');
  });
  it('falls back to a single measure, then to nothing', () => {
    const onlyDot = buildHistoryModel(history([{ groupId: 'a', points: pts([0, 60]) }]), names);
    expect(pickFocus(onlyDot, null, ['a', 'b'])).toBe('a');
    expect(pickFocus(buildHistoryModel(history([]), names), null, ['a'])).toBeNull();
  });
});

describe('words', () => {
  it('summarises a series for a screen reader', () => {
    const [s] = buildHistoryModel(history([{ groupId: 'a', points: pts([60, 50], [0, 60]) }]), names).series;
    expect(seriesSummary(s)).toMatch(/Alpha : 2 mesures du .* de 50 à 60 sur 100, entre 50 et 60/);
    expect(seriesSummary({ ...s, points: [] })).toBe('Alpha : aucune mesure sur la période.');
  });
  it('counts measures', () => {
    expect([0, 1, 5].map(measuresText)).toEqual(['Aucune mesure', '1 mesure', '5 mesures']);
  });
});
