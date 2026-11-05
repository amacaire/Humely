// Pure module (Jest-testable): the "Évolution des taux" curve of the dashboard, the Reports page and its PDF.
import { localDayOf } from '../common/zoned-time';

/** One person who received a simulation: when it was sent, and what they did with it — whenever they did it. */
export type SendCohortRow = { sentAt: Date | string; clicked: boolean; submitted: boolean; reported: boolean };
export type TrendPoint = { date: string; sent: number; clickRate: number; submissionRate: number; reportRate: number };

const rate = (n: number, d: number) => (d > 0 ? Number((n / d).toFixed(3)) : 0);

/**
 * One point per day on which simulations were SENT: among the people who received one that day, the share who clicked,
 * submitted or reported — at any time afterwards. Grouping by send day (a cohort) is what keeps every rate between 0 and
 * 100 % and consistent with the period's KPIs: with a single sending day, the curve shows exactly the KPI. (Dividing a
 * day's clicks by that same day's sends, as before, read 0 % whenever people clicked on a later day — the usual case —
 * and could exceed 100 % when a small send coincided with the clicks of an earlier, larger one.)
 * Days are calendar days of the organisation's time zone (`timeZone`, UTC when not given): a simulation sent at 00:30 in
 * Paris belongs to that day, not to the previous one.
 */
export function trendBySendDay(rows: SendCohortRow[], timeZone = 'UTC'): TrendPoint[] {
  const byDay = new Map<string, { sent: number; clicked: number; submitted: number; reported: number }>();
  const dayOf = localDayOf(timeZone);
  for (const row of rows) {
    const day = dayOf(row.sentAt);
    const bucket = byDay.get(day) ?? { sent: 0, clicked: 0, submitted: 0, reported: 0 };
    bucket.sent += 1;
    if (row.clicked) bucket.clicked += 1;
    if (row.submitted) bucket.submitted += 1;
    if (row.reported) bucket.reported += 1;
    byDay.set(day, bucket);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, b]) => ({ date, sent: b.sent, clickRate: rate(b.clicked, b.sent), submissionRate: rate(b.submitted, b.sent), reportRate: rate(b.reported, b.sent) }));
}
