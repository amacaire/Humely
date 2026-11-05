// Pure module (Jest-testable): when the organisation's AUTOMATIC reminders may leave (organizations.sending_hours) — working days
// and hours of ITS time zone, so nobody gets a training reminder at 3 a.m. or on a Sunday. A reminder due outside the window
// simply waits for the next hourly tick inside it. Actions a person triggers by hand ("Envoyer un rappel maintenant") ignore it.

export interface SendingHours {
  /** ISO weekdays, 1 = Monday … 7 = Sunday. */
  days: number[];
  /** First hour (0–23) at which sending is allowed, local time. */
  start: number;
  /** Hour (1–24) from which sending stops, local time (exclusive). */
  end: number;
}

export const DEFAULT_SENDING_HOURS: SendingHours = { days: [1, 2, 3, 4, 5], start: 9, end: 18 };

const isInt = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;

/** Validation for the API: returns an error message, or null when the value is acceptable. */
export function sendingHoursError(raw: unknown): string | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return 'Heures d’envoi invalides.';
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v.days) || v.days.length === 0 || !v.days.every((d) => isInt(d, 1, 7))) return 'Choisissez au moins un jour d’envoi.';
  if (!isInt(v.start, 0, 23) || !isInt(v.end, 1, 24)) return 'Les heures d’envoi doivent être des heures pleines entre 0 h et 24 h.';
  if ((v.end as number) - (v.start as number) < 2) return 'La plage d’envoi doit durer au moins 2 heures.';
  return null;
}

/** What is stored (or used): a valid value as is (days sorted, de-duplicated), anything else → the default. */
export function sanitizeSendingHours(raw: unknown): SendingHours {
  if (sendingHoursError(raw)) return { ...DEFAULT_SENDING_HOURS, days: [...DEFAULT_SENDING_HOURS.days] };
  const v = raw as SendingHours;
  return { days: [...new Set(v.days)].sort((a, b) => a - b), start: v.start, end: v.end };
}

/** The ISO weekday and hour of `now` in `timeZone`. */
export function localWeekdayHour(now: Date, timeZone: string): { weekday: number; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: 'numeric', hourCycle: 'h23' }).formatToParts(now);
  const names: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  return { weekday: names[parts.find((p) => p.type === 'weekday')?.value ?? 'Mon'] ?? 1, hour: Number(parts.find((p) => p.type === 'hour')?.value ?? 0) % 24 };
}

/** Whether an automatic reminder may leave now for an organisation in `timeZone` with these sending hours. */
export function isWithinSendingWindow(now: Date, timeZone: string, hours: SendingHours): boolean {
  let local: { weekday: number; hour: number };
  try { local = localWeekdayHour(now, timeZone); } catch { local = localWeekdayHour(now, 'UTC'); }
  return hours.days.includes(local.weekday) && local.hour >= hours.start && local.hour < hours.end;
}
