import { alignedPreviousWindow } from './progress';

const at = (iso: string) => new Date(iso);

describe('alignedPreviousWindow', () => {
  it('cuts the previous month to the elapsed time of the current one', () => {
    // 10 November 12:00 UTC: 9.5 days into November → October 1st 00:00 to October 10th 12:00.
    const w = alignedPreviousWindow('month', at('2026-11-10T12:00:00Z'), 'UTC')!;
    expect(w.from.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-10-10T12:00:00.000Z');
    expect(w.elapsedMs).toBe(9.5 * 86_400_000);
  });

  it('never goes past the end of the previous period (a shorter previous month)', () => {
    // 31 March: 30 days elapsed but February 2026 has 28.
    const w = alignedPreviousWindow('month', at('2026-03-31T00:00:00Z'), 'UTC')!;
    expect(w.from.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });

  it('works for a week (Monday start) and a quarter', () => {
    // Wednesday 18 Nov 2026 12:00: 2.5 days into the week of Monday 16 → previous week from Monday 9 to Wednesday 11 12:00.
    const week = alignedPreviousWindow('week', at('2026-11-18T12:00:00Z'), 'UTC')!;
    expect(week.from.toISOString()).toBe('2026-11-09T00:00:00.000Z');
    expect(week.to.toISOString()).toBe('2026-11-11T12:00:00.000Z');
    const quarter = alignedPreviousWindow('quarter', at('2026-11-01T00:00:00Z'), 'UTC')!;
    expect(quarter.from.toISOString()).toBe('2026-07-01T00:00:00.000Z');
    expect(quarter.to.toISOString()).toBe('2026-08-01T00:00:00.000Z');
  });

  it('has no comparison since the beginning', () => {
    expect(alignedPreviousWindow('all-time', at('2026-11-10T12:00:00Z'), 'UTC')).toBeNull();
  });

  it('follows the organisation’s zone', () => {
    // 1 November 00:30 in Paris is still 31 October 23:30 UTC: October is the current month in UTC, November in Paris.
    const w = alignedPreviousWindow('month', at('2026-10-31T23:30:00Z'), 'Europe/Paris')!;
    expect(w.from.toISOString()).toBe('2026-09-30T22:00:00.000Z');
    expect(w.to.toISOString()).toBe('2026-09-30T22:30:00.000Z');
  });
});
