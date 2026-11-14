import { getZonedParts, zonedWallClockToUtc } from '../common/zoned-time';

export type ProgramFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';

/** The hour (0-23), in the given timezone, that a UTC instant falls on — used to derive a
 * program's recurring `runHour` from the exact `startAt` moment the user picked, rather than
 * asking them to state the same hour twice (once inside the datetime picker, once again as a
 * separate "run hour" field that could silently disagree with it). */
export function extractHourInTimezone(date: Date, timeZone: string): number {
  return getZonedParts(date, timeZone).hour;
}

const daysInMonth = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** `anchorDay` is the day of the month the program was meant to run on (the day of its first run): a monthly program that started on
 * the 31st runs on the last day of each shorter month and goes back to the 31st when there is one — it never slides to the 3rd. */
function addCalendarInterval(year: number, month: number, day: number, frequency: ProgramFrequency, anchorDay?: number) {
  if (frequency === 'WEEKLY' || frequency === 'BIWEEKLY') {
    const date = new Date(Date.UTC(year, month - 1, day));
    date.setUTCDate(date.getUTCDate() + (frequency === 'WEEKLY' ? 7 : 14));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  }
  const total = year * 12 + (month - 1) + (frequency === 'MONTHLY' ? 1 : 3);
  const nextYear = Math.floor(total / 12);
  const nextMonth = (total % 12) + 1;
  return { year: nextYear, month: nextMonth, day: Math.min(anchorDay ?? day, daysInMonth(nextYear, nextMonth)) };
}

/** The day of the month (in the program's time zone) of an instant — the anchor of a monthly or quarterly cadence. */
export function extractDayInTimezone(date: Date, timeZone: string): number {
  return getZonedParts(date, timeZone).day;
}

/** The one function every "when does this program run next" decision goes through — the manual
 * schedule preview, the scheduler's own advance-after-a-run, and the create-time first run all
 * call this, so there is exactly one definition of what "next month" means for this product. */
export function computeNextRunAt(from: Date, frequency: ProgramFrequency, timezone: string, runHour: number, anchorDay?: number): Date {
  const zoned = getZonedParts(from, timezone);
  const next = addCalendarInterval(zoned.year, zoned.month, zoned.day, frequency, anchorDay);
  return zonedWallClockToUtc(next.year, next.month, next.day, runHour, 0, timezone);
}

/** A short, deliberately unaligned retry delay used only when a run is SKIPPED because the
 * previous campaign is still in flight — distinct from the real cadence so a monthly program
 * doesn't wait a full month to retry a transient overlap. */
export function computeRetryAt(from: Date, minutes = 15): Date {
  return new Date(from.getTime() + minutes * 60_000);
}

/** The next time the clock of `timezone` reads `runHour`, at least `leadMinutes` from now: where the first run of a program lands when it
 * is activated after its chosen start date — the next morning at its usual hour, not a full cadence later, and not at once either. */
export function nextOccurrenceOfHour(now: Date, timezone: string, runHour: number, leadMinutes = 60): Date {
  const zoned = getZonedParts(now, timezone);
  const today = zonedWallClockToUtc(zoned.year, zoned.month, zoned.day, runHour, 0, timezone);
  if (today.getTime() >= now.getTime() + leadMinutes * 60_000) return today;
  const tomorrow = new Date(Date.UTC(zoned.year, zoned.month - 1, zoned.day + 1));
  return zonedWallClockToUtc(tomorrow.getUTCFullYear(), tomorrow.getUTCMonth() + 1, tomorrow.getUTCDate(), runHour, 0, timezone);
}

/** A run that has sat PENDING or RUNNING this long was cut short (the process stopped under it): nothing legitimate takes this long. */
export const STALE_RUN_MINUTES = 15;

/** A proposal nobody has handled this long is withdrawn rather than sent on stale information; a reminder goes out before that. */
export const PROPOSAL_REMINDER_DAYS = 3;
export const PROPOSAL_EXPIRY_DAYS = 14;

/** When ProgramDecisionService.decideDifficulty() sets `recommendRetest`, the point isn't "resend
 * the same test faster" — it's "verify the training worked" (see §18 of the automation brief: a
 * retest measures a skill, not a memorized email, so it always runs a fresh scenario picked by
 * `pickScenario`'s anti-repetition rule, never a copy of the failed one). 14 days gives training a
 * real chance to be read before the follow-up, without waiting out a monthly/quarterly cadence —
 * distinct from `computeRetryAt`'s 15-minute transient-overlap retry, which is a different concern
 * (a mechanical collision, not a pedagogical decision). Fixed rather than configurable for now: a
 * per-program "retest delay" setting is a real feature but not one anyone has asked for yet — see
 * docs/architecture/campaign-automation.md. */
export function computeRetestFollowUpAt(from: Date): Date {
  return new Date(from.getTime() + 14 * 24 * 60 * 60_000);
}
