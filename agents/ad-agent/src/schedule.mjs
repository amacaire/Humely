/**
 * When the scheduled task (every hour, and at start-up) should collect. Decided by the agent alone, from its own memory and its own configuration:
 * Humely only tells it, in the heartbeat acknowledgement, when the connection last received a complete collection, so that several agents on the same
 * domain do not all read it every day. That date can only delay a collection by one interval, never trigger one.
 */
export const DEFAULT_INTERVAL_HOURS = 24;
const RETRY_AFTER_FAILURE_MS = 2 * 3_600_000;
/** A collection that ran a little early yesterday must still be due today at the same hourly tick. */
const TOLERANCE_MS = 45 * 60_000;

export function scheduleOf(config) {
  const interval = Number(config?.schedule?.intervalHours ?? DEFAULT_INTERVAL_HOURS);
  const intervalHours = Number.isInteger(interval) && interval >= 4 && interval <= 168 ? interval : DEFAULT_INTERVAL_HOURS;
  const window = parseWindow(config?.schedule?.window);
  return { intervalHours, window };
}

/** "01:00-05:00" (local time; may wrap around midnight). Anything else: no window. */
export function parseWindow(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)-([01]\d|2[0-3]):([0-5]\d)$/.exec(String(value ?? ''));
  if (!match) return null;
  const start = Number(match[1]) * 60 + Number(match[2]);
  const end = Number(match[3]) * 60 + Number(match[4]);
  return start === end ? null : { start, end };
}

export function insideWindow(window, date) {
  if (!window) return true;
  const minutes = date.getHours() * 60 + date.getMinutes();
  return window.start < window.end ? minutes >= window.start && minutes < window.end : minutes >= window.start || minutes < window.end;
}

/**
 * @returns {{ due: boolean, reason: string }}
 *   reason: NEVER_COLLECTED | INTERVAL_ELAPSED | RECENT | RETRY_LATER | OUTSIDE_WINDOW
 */
export function collectionDue({ state = {}, config = {}, connectionLastSuccessAt = null, now = new Date() }) {
  const { intervalHours, window } = scheduleOf(config);
  const at = (iso) => (iso && Number.isFinite(Date.parse(iso)) ? Date.parse(iso) : 0);
  // The connection's date is ignored if it lies in the future: a wrong clock or a lying answer could otherwise postpone collections forever.
  const fromConnection = at(connectionLastSuccessAt) <= now.getTime() + 5 * 60_000 ? at(connectionLastSuccessAt) : 0;
  const lastSuccess = Math.max(at(state.lastSuccessAt), fromConnection);
  const lastAttempt = at(state.lastAttemptAt);
  const intervalMs = intervalHours * 3_600_000;
  if (lastSuccess && now.getTime() - lastSuccess < intervalMs - TOLERANCE_MS) return { due: false, reason: 'RECENT' };
  if (lastAttempt > lastSuccess && now.getTime() - lastAttempt < RETRY_AFTER_FAILURE_MS) return { due: false, reason: 'RETRY_LATER' };
  // A domain never collected is read at once, whatever the window: the administrator who just installed wants to see it work.
  if (!lastSuccess) return { due: true, reason: 'NEVER_COLLECTED' };
  if (!insideWindow(window, now)) return { due: false, reason: 'OUTSIDE_WINDOW' };
  return { due: true, reason: 'INTERVAL_ELAPSED' };
}

/** Automatic key rotation (default every 90 days, 30 to 365), counted from the key's creation. */
export function rotationDue({ credentialCreatedAt, config = {}, now = new Date() }) {
  const days = Number(config?.keyRotationDays ?? 90);
  if (days === 0) return false;
  const period = (Number.isInteger(days) && days >= 30 && days <= 365 ? days : 90) * 86_400_000;
  const created = Date.parse(credentialCreatedAt ?? '');
  return Number.isFinite(created) && now.getTime() - created >= period;
}
