import { computeNextRunAt, computeRetestFollowUpAt, computeRetryAt, extractDayInTimezone, nextOccurrenceOfHour } from './scheduling';

describe('computeNextRunAt', () => {
  it('advances by 7 days for WEEKLY, preserving the run hour in the given timezone', () => {
    const from = new Date('2026-10-01T07:00:00.000Z'); // 09:00 Europe/Paris (UTC+2 in October)
    const next = computeNextRunAt(from, 'WEEKLY', 'Europe/Paris', 9);
    expect(next.toISOString()).toBe('2026-10-08T07:00:00.000Z');
  });

  it('advances by 14 days for BIWEEKLY', () => {
    const from = new Date('2026-10-01T07:00:00.000Z');
    const next = computeNextRunAt(from, 'BIWEEKLY', 'Europe/Paris', 9);
    expect(next.toISOString()).toBe('2026-10-15T07:00:00.000Z');
  });

  it('advances by one calendar month for MONTHLY', () => {
    const from = new Date('2026-09-15T07:00:00.000Z');
    const next = computeNextRunAt(from, 'MONTHLY', 'Europe/Paris', 9);
    expect(next.getUTCMonth()).toBe(9); // October (0-indexed)
    expect(next.getUTCDate()).toBe(15);
  });

  it('advances by three calendar months for QUARTERLY', () => {
    const from = new Date('2026-01-15T09:00:00.000Z');
    const next = computeNextRunAt(from, 'QUARTERLY', 'UTC', 9);
    expect(next.toISOString()).toBe('2026-04-15T09:00:00.000Z');
  });

  it('correctly crosses a DST transition — a 9am Europe/Paris slot stays 9am local, even though its UTC offset changes', () => {
    // Late-October run just before France falls back from UTC+2 to UTC+1.
    const from = new Date('2026-10-22T07:00:00.000Z'); // 09:00 local, UTC+2
    const next = computeNextRunAt(from, 'WEEKLY', 'Europe/Paris', 9);
    // 2026-10-29 is after the last Sunday of October (2026-10-25), so Paris has moved to UTC+1 —
    // 09:00 local is now 08:00 UTC, not 07:00.
    expect(next.toISOString()).toBe('2026-10-29T08:00:00.000Z');
  });

  it('uses a different timezone correctly (America/New_York, UTC-4 in July)', () => {
    const from = new Date('2026-07-01T13:00:00.000Z'); // 09:00 America/New_York
    const next = computeNextRunAt(from, 'WEEKLY', 'America/New_York', 9);
    expect(next.toISOString()).toBe('2026-07-08T13:00:00.000Z');
  });
});

describe('computeRetryAt', () => {
  it('returns a short retry delay (15 minutes), never the full cadence interval', () => {
    const from = new Date('2026-01-01T00:00:00.000Z');
    const retryAt = computeRetryAt(from);
    expect(retryAt.getTime() - from.getTime()).toBe(15 * 60_000);
  });
});

describe('computeRetestFollowUpAt', () => {
  it('returns a fixed 14-day delay, distinct from both the regular cadence and the 15-minute overlap retry', () => {
    const from = new Date('2026-01-01T00:00:00.000Z');
    const retestAt = computeRetestFollowUpAt(from);
    expect(retestAt.getTime() - from.getTime()).toBe(14 * 24 * 60 * 60_000);
  });
});

describe('monthly cadence anchored on the first run', () => {
  it('goes to the last day of a shorter month instead of sliding into the next one', () => {
    // From 31 January: 28 February (2027), not 3 March.
    const next = computeNextRunAt(new Date('2027-01-31T08:00:00.000Z'), 'MONTHLY', 'UTC', 8, 31);
    expect(next.toISOString()).toBe('2027-02-28T08:00:00.000Z');
  });

  it('comes back to the anchor day as soon as the month has it', () => {
    // From 28 February the anchor is still the 31st: 31 March.
    const next = computeNextRunAt(new Date('2027-02-28T08:00:00.000Z'), 'MONTHLY', 'UTC', 8, 31);
    expect(next.toISOString()).toBe('2027-03-31T08:00:00.000Z');
  });

  it('applies the same rule to a quarterly cadence and across a year end', () => {
    expect(computeNextRunAt(new Date('2026-11-30T08:00:00.000Z'), 'QUARTERLY', 'UTC', 8, 30).toISOString()).toBe('2027-02-28T08:00:00.000Z');
    expect(computeNextRunAt(new Date('2026-12-15T08:00:00.000Z'), 'MONTHLY', 'UTC', 8, 15).toISOString()).toBe('2027-01-15T08:00:00.000Z');
  });

  it('reads the anchor day in the program time zone, not in UTC', () => {
    // 23:30 UTC on the 30th is already the 31st in Paris (winter, UTC+1).
    expect(extractDayInTimezone(new Date('2027-01-30T23:30:00.000Z'), 'Europe/Paris')).toBe(31);
  });
});

describe('nextOccurrenceOfHour', () => {
  it('is today when the hour is still ahead by the lead time', () => {
    expect(nextOccurrenceOfHour(new Date('2026-10-01T05:00:00.000Z'), 'Europe/Paris', 9).toISOString()).toBe('2026-10-01T07:00:00.000Z');
  });

  it('is tomorrow when the hour has passed or is too close', () => {
    expect(nextOccurrenceOfHour(new Date('2026-10-01T09:00:00.000Z'), 'Europe/Paris', 9).toISOString()).toBe('2026-10-02T07:00:00.000Z');
    expect(nextOccurrenceOfHour(new Date('2026-10-01T06:30:00.000Z'), 'Europe/Paris', 9).toISOString()).toBe('2026-10-02T07:00:00.000Z');
  });
});

describe('computeRetryAt', () => {
  it('uses the given delay', () => {
    expect(computeRetryAt(new Date('2026-10-01T00:00:00.000Z'), 60).toISOString()).toBe('2026-10-01T01:00:00.000Z');
  });
});
