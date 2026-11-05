export const REMINDER_OPTIONS = [3, 7, 14, 30] as const;
export type ReminderAfterDays = (typeof REMINDER_OPTIONS)[number];

const DAY_MS = 24 * 60 * 60 * 1000;

/** A course is due a reminder once it has been assigned for at least the chosen number of days. */
export function reminderCutoff(now: Date, afterDays: number): Date {
  return new Date(now.getTime() - afterDays * DAY_MS);
}
