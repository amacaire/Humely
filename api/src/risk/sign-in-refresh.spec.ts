import { shouldRefreshOnSignIn, signInJobId } from './sign-in-refresh';

describe('risk refresh on sign-in', () => {
  const now = new Date('2026-10-25T09:00:00Z');
  const window = 30 * 60_000;

  it('refreshes an organisation that has never been calculated', () => {
    expect(shouldRefreshOnSignIn(null, now, window)).toBe(true);
  });
  it('does not recalculate when a calculation started recently', () => {
    expect(shouldRefreshOnSignIn(new Date('2026-10-25T08:45:00Z'), now, window)).toBe(false);
  });
  it('refreshes once the last calculation is older than the window', () => {
    expect(shouldRefreshOnSignIn(new Date('2026-10-25T08:30:00Z'), now, window)).toBe(true);
    expect(shouldRefreshOnSignIn(new Date('2026-10-24T03:15:00Z'), now, window)).toBe(true);
  });
  it('gives racing sign-ins of the same window the same job, and another organisation its own', () => {
    expect(signInJobId('org-a', now, window)).toBe(signInJobId('org-a', new Date('2026-10-25T09:10:00Z'), window));
    expect(signInJobId('org-a', now, window)).not.toBe(signInJobId('org-b', now, window));
    expect(signInJobId('org-a', now, window)).not.toBe(signInJobId('org-a', new Date('2026-10-25T09:31:00Z'), window));
  });
});
