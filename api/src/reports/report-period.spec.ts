import {
  isPeriodOver, isValidMonth, isValidQuarter, monthRange, periodLabel, previousMonthOf, previousQuarterOf, previousRange, quarterOf, quarterRange, reportName, rollingPeriod,
} from './report-period';

describe('monthRange / quarterRange', () => {
  it('spans a calendar month as [from, to) in UTC', () => {
    const { from, to } = monthRange(2026, 8);
    expect(from.toISOString()).toBe('2026-08-01T00:00:00.000Z');
    expect(to.toISOString()).toBe('2026-09-01T00:00:00.000Z');
  });
  it('rolls over into January of the next year', () => {
    const { from, to } = monthRange(2026, 12);
    expect(from.toISOString()).toBe('2026-12-01T00:00:00.000Z');
    expect(to.toISOString()).toBe('2027-01-01T00:00:00.000Z');
  });
  it('rejects an out-of-range month', () => {
    expect(() => monthRange(2026, 0)).toThrow();
    expect(() => monthRange(2026, 13)).toThrow();
  });
  it('spans a calendar quarter, Q1 through Q4', () => {
    expect(quarterRange(2026, 1)).toMatchObject({ from: new Date('2026-01-01T00:00:00.000Z'), to: new Date('2026-04-01T00:00:00.000Z') });
    expect(quarterRange(2026, 4)).toMatchObject({ from: new Date('2026-10-01T00:00:00.000Z'), to: new Date('2027-01-01T00:00:00.000Z') });
  });
  it('rejects an out-of-range quarter', () => {
    expect(() => quarterRange(2026, 0)).toThrow();
    expect(() => quarterRange(2026, 5)).toThrow();
  });
});

describe('isValidMonth / isValidQuarter', () => {
  it('accepts only whole numbers in range', () => {
    expect(isValidMonth(1)).toBe(true);
    expect(isValidMonth(12)).toBe(true);
    expect(isValidMonth(0)).toBe(false);
    expect(isValidMonth(13)).toBe(false);
    expect(isValidMonth(1.5)).toBe(false);
    expect(isValidQuarter(4)).toBe(true);
    expect(isValidQuarter(5)).toBe(false);
  });
});

describe('previousRange', () => {
  it('is the previous calendar month, whatever the months\' lengths', () => {
    const october = monthRange(2026, 10);
    const previous = previousRange('MONTH', october.from);
    expect(previous.from.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(previous.to.toISOString()).toBe('2026-10-01T00:00:00.000Z');
    const march = monthRange(2026, 3);
    expect(previousRange('MONTH', march.from).from.toISOString()).toBe('2026-02-01T00:00:00.000Z');
  });
  it('wraps from January to the previous December', () => {
    const january = monthRange(2027, 1);
    expect(previousRange('MONTH', january.from)).toEqual(monthRange(2026, 12));
  });
  it('is the previous calendar quarter, Q1 wrapping to Q4 of the previous year', () => {
    const q3 = quarterRange(2026, 3);
    expect(previousRange('QUARTER', q3.from)).toEqual(quarterRange(2026, 2));
    const q1 = quarterRange(2027, 1);
    expect(previousRange('QUARTER', q1.from)).toEqual(quarterRange(2026, 4));
  });
});

describe('quarterOf', () => {
  it('maps a 0-11 month index to its quarter', () => {
    expect(quarterOf(0)).toBe(1);
    expect(quarterOf(2)).toBe(1);
    expect(quarterOf(3)).toBe(2);
    expect(quarterOf(8)).toBe(3);
    expect(quarterOf(11)).toBe(4);
  });
});

describe('previousMonthOf', () => {
  it('is the previous calendar month, rolling back a year from January', () => {
    expect(previousMonthOf(new Date('2026-09-15T00:00:00.000Z'))).toEqual({ year: 2026, month: 8 });
    expect(previousMonthOf(new Date('2026-01-05T00:00:00.000Z'))).toEqual({ year: 2025, month: 12 });
  });
});

describe('previousQuarterOf', () => {
  it('is the previous calendar quarter, rolling back a year from Q1', () => {
    expect(previousQuarterOf(new Date('2026-08-01T00:00:00.000Z'))).toEqual({ year: 2026, quarter: 2 });
    expect(previousQuarterOf(new Date('2026-02-01T00:00:00.000Z'))).toEqual({ year: 2025, quarter: 4 });
  });
});

describe('periodLabel', () => {
  it('reads naturally inside a sentence, unlike the full report name', () => {
    expect(periodLabel('MONTH', new Date('2026-08-01T00:00:00.000Z'))).toBe('août 2026');
    expect(periodLabel('QUARTER', new Date('2026-04-01T00:00:00.000Z'))).toBe('T2 2026');
  });
});

describe('reportName', () => {
  it('names a monthly report in French, lowercase month', () => {
    expect(reportName('MONTH', new Date('2026-08-01T00:00:00.000Z'))).toBe('Rapport mensuel - août 2026');
  });
  it('names a quarterly report', () => {
    expect(reportName('QUARTER', new Date('2026-04-01T00:00:00.000Z'))).toBe('Rapport trimestriel - T2 2026');
  });
});

describe('isPeriodOver', () => {
  const october = monthRange(2026, 10);
  it('a month under way cannot be archived yet', () => {
    expect(isPeriodOver(october, new Date('2026-10-20T12:00:00Z'))).toBe(false);
    expect(isPeriodOver(october, new Date('2026-10-31T23:59:59.999Z'))).toBe(false);
  });
  it('it can from the first instant of the next month (the end bound is exclusive)', () => {
    expect(isPeriodOver(october, new Date('2026-11-01T00:00:00Z'))).toBe(true);
    expect(isPeriodOver(october, new Date('2027-01-15T00:00:00Z'))).toBe(true);
  });
  it('same for a quarter', () => {
    expect(isPeriodOver(quarterRange(2026, 4), new Date('2026-12-31T12:00:00Z'))).toBe(false);
    expect(isPeriodOver(quarterRange(2026, 3), new Date('2026-10-01T00:00:00Z'))).toBe(true);
  });
});

describe('periods in the organisation time zone (T7)', () => {
  it('October in Paris starts at 22:00 UTC on 30 September and ends at 23:00 UTC on 31 October (DST ends on the 25th)', () => {
    const october = monthRange(2026, 10, 'Europe/Paris');
    expect(october.from.toISOString()).toBe('2026-09-30T22:00:00.000Z');
    expect(october.to.toISOString()).toBe('2026-10-31T23:00:00.000Z');
    expect(reportName('MONTH', october.from, 'Europe/Paris')).toBe('Rapport mensuel - octobre 2026');
    // Read in UTC, the same instant is still September — the bug this fixes.
    expect(periodLabel('MONTH', october.from)).toBe('septembre 2026');
  });
  it('the previous month and quarter are calendar periods of the same zone', () => {
    const october = monthRange(2026, 10, 'Europe/Paris');
    expect(previousRange('MONTH', october.from, 'Europe/Paris')).toEqual(monthRange(2026, 9, 'Europe/Paris'));
    const q1 = quarterRange(2027, 1, 'America/New_York');
    expect(q1.from.toISOString()).toBe('2027-01-01T05:00:00.000Z');
    expect(previousRange('QUARTER', q1.from, 'America/New_York')).toEqual(quarterRange(2026, 4, 'America/New_York'));
  });
  it('"last month" is judged on the local calendar', () => {
    // 1 November 00:30 in Paris is still 31 October in UTC.
    const justAfterMidnight = new Date('2026-10-31T23:30:00Z');
    expect(previousMonthOf(justAfterMidnight, 'Europe/Paris')).toEqual({ year: 2026, month: 10 });
    expect(previousMonthOf(justAfterMidnight)).toEqual({ year: 2026, month: 9 });
    expect(previousQuarterOf(new Date('2026-12-31T23:30:00Z'), 'Europe/Paris')).toEqual({ year: 2026, quarter: 4 });
    expect(isPeriodOver(monthRange(2026, 10, 'Europe/Paris'), justAfterMidnight)).toBe(true);
    expect(isPeriodOver(monthRange(2026, 10, 'America/New_York'), justAfterMidnight)).toBe(false);
  });
});

describe('rollingPeriod', () => {
  it('is N × 24 h ending now, and the window just before it, across a DST change', () => {
    const now = new Date('2026-11-05T09:30:00.000Z'); // Paris left summer time on 25 October
    const { from, to, comparisonFrom, comparisonTo } = rollingPeriod(30, now);
    expect(to.toISOString()).toBe('2026-11-05T09:30:00.000Z');
    expect(from.toISOString()).toBe('2026-10-06T09:30:00.000Z');
    expect(comparisonTo.toISOString()).toBe(from.toISOString());
    expect(comparisonFrom.toISOString()).toBe('2026-09-06T09:30:00.000Z');
  });
});
