// Pure module (Jest-testable): when a sign-in should refresh the organisation's human-risk scores.

/** A sign-in refreshes the scores only if no calculation started within this window — so ten people signing in at 9:00 cause
 * one calculation, not ten (the daily run at 03:15 and the event-driven ones keep working as before). */
export const SIGN_IN_REFRESH_WINDOW_MS = Number(process.env.RISK_SIGNIN_REFRESH_WINDOW_MS ?? 30 * 60_000);

export function shouldRefreshOnSignIn(lastRunStartedAt: Date | null, now: Date, windowMs = SIGN_IN_REFRESH_WINDOW_MS): boolean {
  if (!lastRunStartedAt) return true;
  return now.getTime() - lastRunStartedAt.getTime() >= windowMs;
}

/** One job id per organisation and window: two sign-ins racing past the check above still enqueue a single calculation. */
export function signInJobId(organizationId: string, now: Date, windowMs = SIGN_IN_REFRESH_WINDOW_MS): string {
  return `risk-${organizationId}-signin-${Math.floor(now.getTime() / windowMs)}`;
}
