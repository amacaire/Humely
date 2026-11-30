import { describe, expect, it } from 'vitest';
import { filterRows, groupByMonth, monthKey, outcomeOf, sortRows, summarize, takeRows, trend, type SimulationRow } from './employee-simulations';

const row = (name: string, status: string, sentAt: string | null, id = name): SimulationRow => ({ campaignId: id, campaignName: name, status, sentAt });
const at = (y: number, m: number, d: number) => new Date(y, m - 1, d, 10).toISOString();

describe('outcomeOf', () => {
  it('reads the furthest step recorded, and an unknown status as unknown', () => {
    expect(['REPORTED', 'CLICKED', 'OPENED', 'SENT', 'DELIVERED', 'PENDING', 'FAILED', 'WAT'].map(outcomeOf)).toEqual(['reported', 'clicked', 'opened', 'none', 'none', 'pending', 'failed', 'unknown']);
  });
});

describe('summarize', () => {
  it('counts what was received apart from what was not (waiting, failed, unknown)', () => {
    const s = summarize([row('a', 'CLICKED', at(2026, 11, 1)), row('b', 'OPENED', at(2026, 11, 2)), row('c', 'SENT', at(2026, 11, 3)), row('d', 'REPORTED', at(2026, 11, 4)), row('e', 'PENDING', null), row('f', 'FAILED', null), row('g', 'X', null)]);
    expect(s.received).toBe(4);
    expect(s.notReceived).toBe(3);
    expect(s.counts).toMatchObject({ clicked: 1, opened: 1, none: 1, reported: 1, pending: 1, failed: 1, unknown: 1 });
  });
  it('is empty without simulations', () => {
    expect(summarize([])).toMatchObject({ received: 0, notReceived: 0 });
  });
});

describe('sortRows / groupByMonth', () => {
  const rows = [row('Old', 'SENT', at(2026, 9, 12)), row('Undated', 'PENDING', null), row('New', 'CLICKED', at(2026, 11, 24)), row('Mid', 'OPENED', at(2026, 10, 9)), row('Mid B', 'SENT', at(2026, 10, 9))];
  it('puts the newest first and the undated last, and the reverse on request', () => {
    expect(sortRows(rows).map((r) => r.campaignName)).toEqual(['New', 'Mid', 'Mid B', 'Old', 'Undated']);
    expect(sortRows(rows, 'oldest').map((r) => r.campaignName)).toEqual(['Old', 'Mid', 'Mid B', 'New', 'Undated']);
  });
  it('groups by month with the counts that belong to each month', () => {
    const groups = groupByMonth(rows);
    expect(groups.map((g) => [g.key, g.rows.length])).toEqual([['2026-11', 1], ['2026-10', 2], ['2026-09', 1], ['none', 1]]);
    expect(groups[0]).toMatchObject({ received: 1, clicked: 1 });
    expect(groups[3].date).toBeNull();
    expect(groups[3].received).toBe(0);
  });
  it('does not mutate its input', () => {
    const copy = [...rows];
    sortRows(rows);
    expect(rows).toEqual(copy);
  });
});

describe('monthKey', () => {
  it('keys a date by month and an unusable one by none', () => {
    expect(monthKey(at(2026, 3, 5))).toBe('2026-03');
    expect(monthKey(null)).toBe('none');
    expect(monthKey('nope')).toBe('none');
  });
});

describe('filterRows', () => {
  const rows = [row('Dropbox — novembre', 'CLICKED', null), row('Zoom — octobre', 'OPENED', null), row('Réunion', 'SENT', null)];
  it('filters by name without caring for case or accents, and by outcome', () => {
    expect(filterRows(rows, { query: 'reunion' }).map((r) => r.campaignName)).toEqual(['Réunion']);
    expect(filterRows(rows, { query: 'DROP' })).toHaveLength(1);
    expect(filterRows(rows, { outcome: 'opened' }).map((r) => r.campaignName)).toEqual(['Zoom — octobre']);
    expect(filterRows(rows, { query: 'zoom', outcome: 'clicked' })).toHaveLength(0);
    expect(filterRows(rows, {})).toHaveLength(3);
  });
});

describe('trend', () => {
  it('counts the received simulations per month, oldest first, and leaves out the ones not received or undated', () => {
    const t = trend([row('a', 'CLICKED', at(2026, 11, 1)), row('b', 'SENT', at(2026, 11, 2)), row('c', 'OPENED', at(2026, 10, 9)), row('d', 'PENDING', at(2026, 12, 1)), row('e', 'SENT', null)]);
    expect(t.map((m) => [m.key, m.total])).toEqual([['2026-10', 1], ['2026-11', 2]]);
    expect(t[1].counts).toMatchObject({ clicked: 1, none: 1, opened: 0 });
  });
  it('keeps only the last months asked for', () => {
    const rows = Array.from({ length: 14 }, (_, i) => row(`s${i}`, 'SENT', at(2025 + Math.floor(i / 12), (i % 12) + 1, 5)));
    expect(trend(rows, 12)).toHaveLength(12);
    expect(trend(rows, 12)[0].key).toBe('2025-03');
  });
});

describe('takeRows', () => {
  const rows = [row('a', 'SENT', at(2026, 11, 2)), row('b', 'SENT', at(2026, 11, 1)), row('c', 'SENT', at(2026, 10, 5)), row('d', 'SENT', at(2026, 9, 5))];
  it('cuts across the months where the limit falls and drops the rest', () => {
    const cut = takeRows(groupByMonth(rows), 3);
    expect(cut.map((g) => [g.key, g.shown.length])).toEqual([['2026-11', 2], ['2026-10', 1]]);
    expect(takeRows(groupByMonth(rows), 1)[0].shown.map((r) => r.campaignName)).toEqual(['a']);
    expect(takeRows(groupByMonth(rows), 99).reduce((n, g) => n + g.shown.length, 0)).toBe(4);
    expect(takeRows(groupByMonth(rows), 0)).toEqual([]);
  });
});
