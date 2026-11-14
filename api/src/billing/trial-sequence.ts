// WHEN each e-mail of the trial sequence is due. Pure (no framework, no database) so the calendar is unit-tested.
//
// Five e-mails (founder decision): a welcome, a mid-trial check-in, "3 days left", "1 day left", and "the trial is over". One rule keeps them honest: at any time
// only the LATEST step whose moment has come can be sent. A service that was down for two days never sends three messages in a row; a trial extended by staff
// simply moves the "days left" steps with its end date.

export type TrialStep = 'WELCOME' | 'MIDWAY' | 'ENDING_3' | 'ENDING_1' | 'ENDED';

/** Audit action that records a step as sent (the idempotency key: once per organisation). */
export const TRIAL_STEP_ACTION: Record<TrialStep, string> = {
  WELCOME: 'TRIAL_EMAIL_WELCOME',
  MIDWAY: 'TRIAL_EMAIL_MIDWAY',
  ENDING_3: 'TRIAL_EMAIL_ENDING_3',
  ENDING_1: 'TRIAL_EMAIL_ENDING_1',
  ENDED: 'TRIAL_EMAIL_ENDED',
};

const DAY_MS = 24 * 60 * 60 * 1000;
/** Days after the start of the trial at which the check-in is due, provided there are still more than 3 days left. */
export const MIDWAY_AFTER_DAYS = 7;

/** The latest step whose moment has come, or null when none has (never started). Steps are ordered: a later one makes every earlier one obsolete. */
export function latestDueStep(input: { startedAt: Date; trialEndsAt: Date; now: Date }): TrialStep | null {
  const { startedAt, trialEndsAt, now } = input;
  const t = now.getTime();
  if (t < startedAt.getTime()) return null;
  if (t >= trialEndsAt.getTime()) return 'ENDED';
  const left = trialEndsAt.getTime() - t;
  if (left <= DAY_MS) return 'ENDING_1';
  if (left <= 3 * DAY_MS) return 'ENDING_3';
  if (t - startedAt.getTime() >= MIDWAY_AFTER_DAYS * DAY_MS) return 'MIDWAY';
  return 'WELCOME';
}
