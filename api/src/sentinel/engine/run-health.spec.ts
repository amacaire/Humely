import { repeatedTimeoutAlert } from './run-health';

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
