// Pure module (Jest-testable): when the next periodic report is generated, and the rules that decide who still has to receive an archived report.
// The e-mailing of a report is a chain that can break in several places (a recipient refused, the mail server down, the process restarted between
// the generation and the sending): these rules make every break visible and retried a bounded number of times — never silent, never in a loop.
import { getZonedParts, startOfLocalDay } from '../common/zoned-time';
import { monthRange, periodLabel, previousMonthOf, previousQuarterOf, quarterRange, type ReportPeriodType } from './report-period';
import type { ReportFrequency, ReportSettings } from './report-settings';

/** Local hour from which the 1st's reports are generated — the previous period is over everywhere by then (the scheduler's cron uses it too). */
export const GENERATION_HOUR = 4;
const QUARTER_START_MONTHS = new Set([1, 4, 7, 10]);

/** A recipient gets at most this many attempts for one report (the first one included). */
export const MAX_ATTEMPTS = 3;
/** Between two attempts for the same recipient. */
export const RETRY_AFTER_MS = 60 * 60 * 1000;
/** A claimed attempt that never completed (the process died) is read as failed after this long. */
export const STALE_PENDING_MS = 15 * 60 * 1000;
/** A report older than this is no longer retried automatically: a late report is worse than a clearly flagged missing one. The page offers a manual resend. */
export const RETRY_WINDOW_MS = 5 * 24 * 60 * 60 * 1000;
/** Between two manual resends of the same report. */
export const RESEND_COOLDOWN_MS = 60 * 1000;

// ---- schedule -------------------------------------------------------------------------------------------------------------------------------------

export type ScheduleState = 'off' | 'no-recipients' | 'active';

/** « Active » means a report WILL be generated and mailed: switched on AND someone to send it to. Nothing is ever shown active when it would send to nobody. */
export function scheduleState(settings: Pick<ReportSettings, 'enabled' | 'recipients'>): ScheduleState {
  if (!settings.enabled) return 'off';
  return settings.recipients.length === 0 ? 'no-recipients' : 'active';
}

export type NextGeneration = { periodType: ReportPeriodType; /** First instant of the day it happens (organisation's zone); the cron acts from GENERATION_HOUR on. */ at: Date; /** The period the report will cover, « novembre 2026 » / « T3 2026 ». */ covers: string };

/**
 * The next time the cron generates (and mails) a report: the 1st of a month (monthly) or of January/April/July/October (quarterly), in the organisation's zone, from
 * GENERATION_HOUR. The 1st itself counts only until the cron has run (before that hour). Enabling the schedule never produces a report for a past period.
 */
export function nextGeneration(frequency: ReportFrequency, now: Date, timeZone: string): NextGeneration {
  const periodType: ReportPeriodType = frequency === 'MONTHLY' ? 'MONTH' : 'QUARTER';
  const local = getZonedParts(now, timeZone);
  const qualifies = (month: number) => periodType === 'MONTH' || QUARTER_START_MONTHS.has(month);
  let year = local.year;
  let month = local.month;
  const todayStillComing = local.day === 1 && local.hour < GENERATION_HOUR && qualifies(month);
  if (!todayStillComing) {
    do { month += 1; if (month === 13) { month = 1; year += 1; } } while (!qualifies(month));
  }
  const at = startOfLocalDay(year, month, 1, timeZone);
  // The report generated that day covers the period that just ended.
  const reference = new Date(at.getTime() + GENERATION_HOUR * 3_600_000);
  const covers = periodType === 'MONTH'
    ? (() => { const p = previousMonthOf(reference, timeZone); return periodLabel('MONTH', monthRange(p.year, p.month, timeZone).from, timeZone); })()
    : (() => { const p = previousQuarterOf(reference, timeZone); return periodLabel('QUARTER', quarterRange(p.year, p.quarter, timeZone).from, timeZone); })();
  return { periodType, at, covers };
}

// ---- deliveries -----------------------------------------------------------------------------------------------------------------------------------

export type DeliveryRow = { recipient: string; status: 'PENDING' | 'SENT' | 'FAILED'; attemptedAt: Date; error?: string | null };
export type RecipientState = { recipient: string; state: 'sent' | 'failed' | 'pending' | 'none'; attempts: number; lastAttemptAt: Date | null; lastError: string | null };

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

/**
 * Where each CURRENT recipient stands for one report. A recipient with a delivered row is « sent » whatever came after; an attempt claimed long ago and never completed
 * counts as failed. A person removed from the recipients list since is not listed (they are not owed the report any more); one added later is « none ».
 */
export function recipientStates(recipients: string[], rows: DeliveryRow[], now: Date): RecipientState[] {
  return recipients.map((recipient) => {
    const mine = rows.filter((r) => same(r.recipient, recipient)).sort((a, b) => b.attemptedAt.getTime() - a.attemptedAt.getTime());
    if (mine.length === 0) return { recipient, state: 'none', attempts: 0, lastAttemptAt: null, lastError: null };
    const delivered = mine.find((r) => r.status === 'SENT');
    const latest = mine[0];
    const stalePending = latest.status === 'PENDING' && now.getTime() - latest.attemptedAt.getTime() >= STALE_PENDING_MS;
    const state: RecipientState['state'] = delivered ? 'sent' : latest.status === 'PENDING' && !stalePending ? 'pending' : 'failed';
    return { recipient, state, attempts: mine.length, lastAttemptAt: latest.attemptedAt, lastError: state === 'failed' ? (latest.error ?? (stalePending ? 'Envoi interrompu avant sa fin.' : null)) : null };
  });
}

export type DeliverySummary = 'not-sent' | 'pending' | 'sent' | 'partial' | 'failed';

/**
 * One word for a report: nobody tried yet · in progress · everyone got it · some got it · nobody got it despite attempts. `deliveredEver` is how many people received it at any
 * time: with no recipient configured any more, a report that WAS delivered is « sent » (its past does not change), not « not sent ».
 */
export function summarizeDelivery(states: RecipientState[], deliveredEver = 0): DeliverySummary {
  if (states.length === 0) return deliveredEver > 0 ? 'sent' : 'not-sent';
  if (states.every((s) => s.state === 'none')) return deliveredEver > 0 ? 'sent' : 'not-sent';
  if (states.some((s) => s.state === 'pending')) return 'pending';
  const sent = states.filter((s) => s.state === 'sent').length;
  if (sent === states.length) return 'sent';
  if (sent > 0) return 'partial';
  return states.some((s) => s.state === 'failed') ? 'failed' : 'not-sent';
}

/** The recipients an automatic pass should try (again) now: not delivered, not being sent, under the attempt limit, and not tried within the backoff. */
export function recipientsToRetry(states: RecipientState[], now: Date): string[] {
  return states
    .filter((s) => (s.state === 'failed' || s.state === 'none') && s.attempts < MAX_ATTEMPTS && (s.lastAttemptAt === null || now.getTime() - s.lastAttemptAt.getTime() >= RETRY_AFTER_MS))
    .map((s) => s.recipient);
}

/** Only recent, cron-generated reports are retried by themselves (a report made by hand is mailed by hand). */
export function isRetryable(snapshot: { createdAt: Date; generatedBy: string | null }, now: Date): boolean {
  return snapshot.generatedBy === null && now.getTime() - snapshot.createdAt.getTime() <= RETRY_WINDOW_MS;
}

/** The reason shown for a refused or failed attempt: short, French, never a stack trace or an address from the server's own message. */
export function deliveryErrorText(cause: unknown): string {
  const text = cause instanceof Error ? cause.message : '';
  if (/NO_TRANSPORT|aucun transport/i.test(text)) return 'Aucun serveur d’envoi n’est configuré pour l’organisation.';
  if (/ECONNREFUSED|ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN|timeout/i.test(text)) return 'Le serveur d’envoi est injoignable.';
  if (/\b5\d\d\b|reject|refus|invalid|mailbox|unknown user/i.test(text)) return 'Le serveur de messagerie a refusé cette adresse.';
  return 'L’envoi a échoué.';
}
