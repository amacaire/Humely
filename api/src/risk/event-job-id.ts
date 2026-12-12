// Pure module (Jest-testable): the BullMQ job id of an event-driven recalculation (a report, a finished campaign, a finished course).
//
// Audit of 2026-12-10. The id used to be one per organisation (`risk-<org>-pending`). BullMQ ignores an add() whose id already exists in ANY state, so:
//   • once such a job had failed (kept, `removeOnFail: 100`), every later event of the organisation was silently dropped — its scores stopped following
//     reports and campaigns until the night run;
//   • an event landing while the job was running was dropped too, though the running job had already read the data.
// Both were reproduced on Redis. Now one id per organisation AND debounce window: events of the same window still make ONE calculation (the delayed job
// runs once the window is over, so it reads all of them), an event after the window — the job is then running or done — makes the next one, and a failed
// job only ever blocks its own past window.

export function eventJobId(organizationId: string, now: Date, windowMs: number): string {
  const window = Math.max(1, Math.floor(windowMs));
  return `risk-${organizationId}-event-${Math.floor(now.getTime() / window)}`;
}

/** The delay that makes the job start right after the end of its window, so it reads every event of that window (never 0: at least 1 ms). */
export function eventJobDelay(now: Date, windowMs: number): number {
  const window = Math.max(1, Math.floor(windowMs));
  return window - (now.getTime() % window);
}
