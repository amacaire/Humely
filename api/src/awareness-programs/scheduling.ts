import { getZonedParts, zonedWallClockToUtc } from '../common/zoned-time';

export type ProgramFrequency = 'WEEKLY' | 'BIWEEKLY' | 'MONTHLY' | 'QUARTERLY';

/** The hour (0-23), in the given timezone, that a UTC instant falls on — used to derive a
 * program's recurring `runHour` from the exact `startAt` moment the user picked, rather than
 * asking them to state the same hour twice (once inside the datetime picker, once again as a
 * separate "run hour" field that could silently disagree with it). */
export function extractHourInTimezone(date: Date, timeZone: string): number {
  return getZonedParts(date, timeZone).hour;
}

function addCalendarInterval(year: number, month: number, day: number, frequency: ProgramFrequency) {
  const date = new Date(Date.UTC(year, month - 1, day));
  switch (frequency) {
    case 'WEEKLY':
      date.setUTCDate(date.getUTCDate() + 7);
      break;
    case 'BIWEEKLY':
      date.setUTCDate(date.getUTCDate() + 14);
      break;
    case 'MONTHLY':
      date.setUTCMonth(date.getUTCMonth() + 1);
      break;
    case 'QUARTERLY':
      date.setUTCMonth(date.getUTCMonth() + 3);
      break;
  }
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
}

/** The one function every "when does this program run next" decision goes through — the manual
 * schedule preview, the scheduler's own advance-after-a-run, and the create-time first run all
 * call this, so there is exactly one definition of what "next month" means for this product. */
export function computeNextRunAt(from: Date, frequency: ProgramFrequency, timezone: string, runHour: number): Date {
  const zoned = getZonedParts(from, timezone);
  const next = addCalendarInterval(zoned.year, zoned.month, zoned.day, frequency);
  return zonedWallClockToUtc(next.year, next.month, next.day, runHour, 0, timezone);
}

/** A short, deliberately unaligned retry delay used only when a run is SKIPPED because the
 * previous campaign is still in flight — distinct from the real cadence so a monthly program
 * doesn't wait a full month to retry a transient overlap. */
export function computeRetryAt(from: Date): Date {
  return new Date(from.getTime() + 15 * 60_000);
}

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
