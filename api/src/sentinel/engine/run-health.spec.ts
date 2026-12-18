import { isStale, repeatedTimeoutAlert, topSeverity } from './run-health';

describe('repeatedTimeoutAlert (FUN-18)', () => {
  const T = 'RUN_TIMED_OUT';
  it('alerts at the third lost run in a row, once', () => {
    expect(repeatedTimeoutAlert([T])).toBe(false);
    expect(repeatedTimeoutAlert([T, T])).toBe(false);
    expect(repeatedTimeoutAlert([T, T, T])).toBe(true);
    expect(repeatedTimeoutAlert([T, T, T, null])).toBe(true);
    expect(repeatedTimeoutAlert([T, T, T, T])).toBe(false);
  });
  it('a success or another failure in between breaks the streak', () => {
    expect(repeatedTimeoutAlert([T, null, T, T])).toBe(false);
    expect(repeatedTimeoutAlert([T, T, 'AD_UNREACHABLE'])).toBe(false);
  });
});

describe('isStale', () => {
  const now = Date.UTC(2026, 11, 17, 12);
  const hoursAgo = (h: number) => new Date(now - h * 3_600_000);
  it('is stale only past the threshold', () => {
    expect(isStale(hoursAgo(71), 72, now)).toBe(false);
    expect(isStale(hoursAgo(72), 72, now)).toBe(false);
    expect(isStale(hoursAgo(73), 72, now)).toBe(true);
  });
  it('never collected is not stale: there is no data', () => {
    expect(isStale(null, 72, now)).toBe(false);
  });
});

describe('topSeverity', () => {
  it('keeps the most severe, in the findings order', () => {
    expect(topSeverity(['LOW', 'CRITICAL', 'MEDIUM'])).toBe('CRITICAL');
    expect(topSeverity(['INFO', 'HIGH', 'LOW'])).toBe('HIGH');
    expect(topSeverity(['MEDIUM'])).toBe('MEDIUM');
  });
  it('is null without any open finding', () => {
    expect(topSeverity([])).toBeNull();
  });
});
