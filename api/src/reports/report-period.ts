// Pure module (Jest-testable): calendar month/quarter boundaries and the automatic naming for the report archive. A "month"
// here is a calendar month, not a rolling 30-day window (that's what the existing 7d/30d/90d presets are for), so its numbers
// stay identical however many times it's regenerated. Months are cut in the ORGANISATION's time zone (organizations.timezone,
// passed as `timeZone`): October in Paris starts at 22:00 UTC on 30 September. UTC when no zone is given.
import { getZonedParts, startOfLocalDay } from '../common/zoned-time';

export type ReportPeriodType = 'MONTH' | 'QUARTER';
export type DateRange = { from: Date; to: Date };

const MONTH_NAMES_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

export function isValidMonth(month: number): boolean {
  return Number.isInteger(month) && month >= 1 && month <= 12;
}
export function isValidQuarter(quarter: number): boolean {
  return Number.isInteger(quarter) && quarter >= 1 && quarter <= 4;
}

/** [from, to) — `to` is the first instant of the FOLLOWING month, exclusive, matching how every other range in this codebase
 * (ReportsService.resolvePeriod, resolveCampaignIds) is compared with `gte`/`lt`. */
export function monthRange(year: number, month: number, timeZone = 'UTC'): DateRange {
  if (!isValidMonth(month)) throw new RangeError('month doit être compris entre 1 et 12.');
  return { from: startOfLocalDay(year, month, 1, timeZone), to: startOfLocalDay(year, month + 1, 1, timeZone) };
}

/** A period can be archived once it is over: `to` is exclusive, so a month is over from the first instant of the next one. */
export function isPeriodOver(range: DateRange, now: Date = new Date()): boolean {
  return range.to.getTime() <= now.getTime();
}

/** Quarter 1 = Jan-Mar, 2 = Apr-Jun, 3 = Jul-Sep, 4 = Oct-Dec. */
export function quarterRange(year: number, quarter: number, timeZone = 'UTC'): DateRange {
  if (!isValidQuarter(quarter)) throw new RangeError('quarter doit être compris entre 1 et 4.');
  return { from: startOfLocalDay(year, (quarter - 1) * 3 + 1, 1, timeZone), to: startOfLocalDay(year, quarter * 3 + 1, 1, timeZone) };
}

/** The calendar month (1–12) or quarter (1–4) a period starting at `from` is, read in the organisation's zone. */
export function periodOf(periodType: ReportPeriodType, from: Date, timeZone = 'UTC'): { year: number; month: number; quarter: number } {
  const { year, month } = getZonedParts(from, timeZone);
  void periodType;
  return { year, month, quarter: quarterOf(month - 1) };
}

/** The comparison period of an archived report: the previous CALENDAR month or quarter — not "the same number of
 * milliseconds before", which compared October (31 days) with 31 August – 1 October instead of September. */
export function previousRange(periodType: ReportPeriodType, from: Date, timeZone = 'UTC'): DateRange {
  const { year, month, quarter } = periodOf(periodType, from, timeZone);
  if (periodType === 'MONTH') return month === 1 ? monthRange(year - 1, 12, timeZone) : monthRange(year, month - 1, timeZone);
  return quarter === 1 ? quarterRange(year - 1, 4, timeZone) : quarterRange(year, quarter - 1, timeZone);
}

export function quarterOf(month0to11: number): number {
  return Math.floor(month0to11 / 3) + 1;
}

/** The previous calendar month relative to `reference` — what the monthly cron generates a report for on the 1st. */
export function previousMonthOf(reference: Date, timeZone = 'UTC'): { year: number; month: number } {
  const { year, month } = getZonedParts(reference, timeZone);
  return month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
}

/** The previous calendar quarter relative to `reference` — what the quarterly cron generates a report for on the 1st of
 * January/April/July/October. */
export function previousQuarterOf(reference: Date, timeZone = 'UTC'): { year: number; quarter: number } {
  const { year, month } = getZonedParts(reference, timeZone);
  const currentQuarter = quarterOf(month - 1);
  return currentQuarter === 1 ? { year: year - 1, quarter: 4 } : { year, quarter: currentQuarter - 1 };
}

/** "août 2026" / "T3 2026" — the period on its own, used inside sentences (the report-ready e-mail body) where
 * "Rapport mensuel - août 2026" would read oddly. */
export function periodLabel(periodType: ReportPeriodType, from: Date, timeZone = 'UTC'): string {
  const { year, month, quarter } = periodOf(periodType, from, timeZone);
  return periodType === 'MONTH' ? `${MONTH_NAMES_FR[month - 1]} ${year}` : `T${quarter} ${year}`;
}

/** "Rapport mensuel - août 2026" / "Rapport trimestriel - T3 2026" — the exact label shown in the archive table and used
 * as the e-mail subject line. Never user-editable: a stable, predictable name is what makes the list scannable. */
export function reportName(periodType: ReportPeriodType, from: Date, timeZone = 'UTC'): string {
  return periodType === 'MONTH' ? `Rapport mensuel - ${periodLabel(periodType, from, timeZone)}` : `Rapport trimestriel - ${periodLabel(periodType, from, timeZone)}`;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** The rolling "last N days" of the live views (dashboard, Reports page) and the window just before it, of the same length:
 * a duration ending now — N × 24 h whatever the server's own time zone or a DST change in between. */
export function rollingPeriod(days: number, now = new Date()) {
  const to = new Date(now);
  const from = new Date(to.getTime() - days * DAY_MS);
  return { from, to, comparisonFrom: new Date(from.getTime() - days * DAY_MS), comparisonTo: new Date(from) };
}
