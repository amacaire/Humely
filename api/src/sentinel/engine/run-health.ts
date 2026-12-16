/** FUN-18: how many lost runs in a row deserve their own alert. One is an accident; three mean nothing reaches Humely any more (agent stopped, worker down). */
export const REPEATED_TIMEOUT_ALERT = 3;

/**
 * Should the run that just ended raise the "lost again and again" alert? `recentErrorCodes`: the error codes of the connection's finished runs, most recent
 * first, the one just ended included. True exactly once per streak: when the streak of time-outs reaches the threshold, not at every following one.
 */
export function repeatedTimeoutAlert(recentErrorCodes: Array<string | null>, threshold = REPEATED_TIMEOUT_ALERT): boolean {
  if (recentErrorCodes.length < threshold) return false;
  const streak = recentErrorCodes.slice(0, threshold).every((code) => code === 'RUN_TIMED_OUT');
  return streak && recentErrorCodes[threshold] !== 'RUN_TIMED_OUT';
}
