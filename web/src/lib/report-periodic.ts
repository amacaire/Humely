// Pure helpers of the « Rapports périodiques » section of /reports. No React, no translated text: the components own the wording.
import type { ReportDelivery, ReportSchedule, ReportSnapshotSummary } from './report-overview';

export type DeliveryKind = 'sent' | 'legacy-sent' | 'partial' | 'failed' | 'pending' | 'not-sent';

/** What the « envoi » column says for one report. A report made before deliveries were recorded keeps its single known fact (« envoyé le … »). */
export function deliveryKind(report: Pick<ReportSnapshotSummary, 'delivery' | 'emailedAt'>): DeliveryKind {
  const d = report.delivery;
  if (!d) return report.emailedAt ? 'legacy-sent' : 'not-sent';
  if (d.legacyEmailed) return 'legacy-sent';
  return d.summary;
}

/** « Renvoyer » is offered only when it can do something: someone is to receive the report and someone has not received it. */
export function canResend(report: Pick<ReportSnapshotSummary, 'delivery'>): boolean {
  const d = report.delivery;
  if (!d || d.recipientsNow === 0) return false;
  return d.summary === 'not-sent' || d.summary === 'partial' || d.summary === 'failed';
}

/** The month before `now`, in the viewer's calendar — the report most people want first. */
export function lastFullMonth(now = new Date()): { year: number; month: number } {
  const month0 = now.getMonth() - 1;
  return month0 < 0 ? { year: now.getFullYear() - 1, month: 12 } : { year: now.getFullYear(), month: month0 + 1 };
}

/** The reports to list: the latest few, or all when expanded. */
export function visibleReports<T>(reports: T[], expanded: boolean, limit = 6): { shown: T[]; hidden: number } {
  return expanded || reports.length <= limit ? { shown: reports, hidden: 0 } : { shown: reports.slice(0, limit), hidden: reports.length - limit };
}

/** Whether a report is already there for the month before `now` (so « générer le rapport du mois dernier » is not offered twice). */
export function hasReportFor(reports: Array<Pick<ReportSnapshotSummary, 'periodType' | 'periodFrom' | 'timeZone'>>, year: number, month: number): boolean {
  return reports.some((r) => {
    if (r.periodType !== 'MONTH') return false;
    // The period's first day, read in the zone it was cut in: 30 September 22:00 UTC is 1 October in Paris.
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: r.timeZone ?? 'UTC', year: 'numeric', month: 'numeric' }).formatToParts(new Date(r.periodFrom));
    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    return y === year && m === month;
  });
}

export type ScheduleView = 'locked' | 'off' | 'no-recipients' | 'active';

export function scheduleView(schedule: ReportSchedule | undefined): ScheduleView | null {
  if (!schedule) return null;
  return schedule.entitled ? schedule.state : 'locked';
}

export const summaryTone = (summary: ReportDelivery['summary']) => (summary === 'sent' ? 'good' : summary === 'failed' ? 'alert' : summary === 'partial' ? 'watch' : 'neutral') as 'good' | 'alert' | 'watch' | 'neutral';
