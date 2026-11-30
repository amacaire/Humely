import { describe, expect, it } from 'vitest';
import { canResend, deliveryKind, hasReportFor, lastFullMonth, scheduleView, visibleReports } from './report-periodic';
import type { ReportDelivery } from './report-overview';

const delivery = (o: Partial<ReportDelivery> = {}): ReportDelivery => ({ summary: 'not-sent', deliveredTo: 0, recipientsNow: 2, attempted: false, lastError: null, legacyEmailed: false, ...o });

describe('deliveryKind', () => {
  it('keeps the single known fact of an archive made before deliveries were recorded', () => {
    expect(deliveryKind({ emailedAt: '2026-10-01T05:00:00Z' })).toBe('legacy-sent');
    expect(deliveryKind({ emailedAt: '2026-10-01T05:00:00Z', delivery: delivery({ legacyEmailed: true }) })).toBe('legacy-sent');
    expect(deliveryKind({ emailedAt: null })).toBe('not-sent');
  });

  it('reads the recorded summary otherwise', () => {
    for (const s of ['sent', 'partial', 'failed', 'pending', 'not-sent'] as const) expect(deliveryKind({ emailedAt: null, delivery: delivery({ summary: s }) })).toBe(s);
  });
});

describe('canResend', () => {
  it('only when someone is to receive it and someone has not', () => {
    expect(canResend({ delivery: delivery({ summary: 'failed' }) })).toBe(true);
    expect(canResend({ delivery: delivery({ summary: 'partial' }) })).toBe(true);
    expect(canResend({ delivery: delivery({ summary: 'not-sent' }) })).toBe(true);
    expect(canResend({ delivery: delivery({ summary: 'sent' }) })).toBe(false);
    expect(canResend({ delivery: delivery({ summary: 'pending' }) })).toBe(false);
    expect(canResend({ delivery: delivery({ summary: 'failed', recipientsNow: 0 }) })).toBe(false);
    expect(canResend({})).toBe(false);
  });
});

describe('lastFullMonth', () => {
  it('is the month before, across the year boundary', () => {
    expect(lastFullMonth(new Date(2026, 10, 28))).toEqual({ year: 2026, month: 10 });
    expect(lastFullMonth(new Date(2027, 0, 5))).toEqual({ year: 2026, month: 12 });
  });
});

describe('visibleReports', () => {
  const list = Array.from({ length: 9 }, (_, i) => i);
  it('lists the latest six and says how many are hidden', () => {
    expect(visibleReports(list, false)).toEqual({ shown: [0, 1, 2, 3, 4, 5], hidden: 3 });
    expect(visibleReports(list, true).shown).toHaveLength(9);
    expect(visibleReports([1, 2], false)).toEqual({ shown: [1, 2], hidden: 0 });
  });
});

describe('hasReportFor', () => {
  it('reads a period in the zone it was cut in', () => {
    const october = { periodType: 'MONTH' as const, periodFrom: '2026-09-30T22:00:00.000Z', timeZone: 'Europe/Paris' };
    expect(hasReportFor([october], 2026, 10)).toBe(true);
    expect(hasReportFor([october], 2026, 9)).toBe(false);
    expect(hasReportFor([{ ...october, periodType: 'QUARTER' }], 2026, 10)).toBe(false);
  });
});

describe('scheduleView', () => {
  it('shows the lock for an offer without the feature, whatever the stored state', () => {
    expect(scheduleView(undefined)).toBeNull();
    expect(scheduleView({ entitled: false, state: 'active' } as never)).toBe('locked');
    expect(scheduleView({ entitled: true, state: 'no-recipients' } as never)).toBe('no-recipients');
  });
});
