import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DatabaseService } from '../db/database.service';
import { EmailService } from '../campaigns/email.service';
import { appBaseUrl } from '../training/course-invite.service';
import { getZonedParts } from '../common/zoned-time';
import { monthRange, periodLabel, previousMonthOf, previousQuarterOf, quarterRange, type ReportPeriodType } from './report-period';
import { renderReportReadyEmail } from './report-ready-email';
import type { ReportFrequency } from './report-settings';
import { ReportOverview } from './reports.service';
import { ReportSnapshotsService } from './report-snapshots.service';
import { EntitlementsService } from '../commercial/entitlements.service';

const QUARTER_START_MONTHS = new Set([1, 4, 7, 10]); // Jan/Apr/Jul/Oct, month 1–12 of the organisation's calendar
/** Local hour from which the 1st's reports are generated — the previous month is over everywhere by then. */
const GENERATION_HOUR = 4;

/**
 * Automatic monthly/quarterly report generation and e-mailing (Rapports → Archives des rapports → "Envoi automatique").
 * On the 1st of every month IN THE ORGANISATION'S TIME ZONE (organizations.timezone), from 04:00 local time: every month is a
 * monthly-report boundary, and a month that also starts a quarter (Jan/Apr/Jul/Oct) is additionally a quarterly-report
 * boundary. The cron ticks every hour because the 1st does not begin at the same instant in Paris and in New York; a period
 * already archived is skipped without being recomputed (createIfMissing), so later ticks of the same day do nothing.
 */
@Injectable()
export class ReportSchedulerService {
  private readonly logger = new Logger(ReportSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly snapshots: ReportSnapshotsService,
    private readonly email: EmailService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Cron('0 * * * *')
  async generateScheduledReports(now = new Date()) {
    if (!this.database.enabled) return;
    await this.runFrequency('MONTHLY', now);
    await this.runFrequency('QUARTERLY', now);
  }

  private async runFrequency(frequency: ReportFrequency, now: Date) {
    const periodType: ReportPeriodType = frequency === 'MONTHLY' ? 'MONTH' : 'QUARTER';
    const organizations = (await this.snapshots.listEnabledOrganizations(frequency)).filter(({ timeZone }) => {
      const local = getZonedParts(now, timeZone);
      return local.day === 1 && local.hour >= GENERATION_HOUR && (periodType === 'MONTH' || QUARTER_START_MONTHS.has(local.month));
    });
    if (organizations.length === 0) return;
    this.logger.log(`reports: ${frequency.toLowerCase()} generation for ${organizations.length} organisation(s)`);

    for (const { id: organizationId, timeZone } of organizations) {
      try {
        // The archive is a Pro feature: an organisation whose offer no longer includes it (or whose access lapsed) is skipped, never billed in work.
        if (!(await this.entitlements.can(organizationId, 'reports.archive'))) continue;
        const range = periodType === 'MONTH'
          ? monthRange(previousMonthOf(now, timeZone).year, previousMonthOf(now, timeZone).month, timeZone)
          : quarterRange(previousQuarterOf(now, timeZone).year, previousQuarterOf(now, timeZone).quarter, timeZone);
        await this.generateAndSend(organizationId, periodType, range, timeZone);
      } catch (error) {
        this.logger.warn(`reports: could not generate for org=${organizationId}: ${(error as Error).message}`);
      }
    }
  }

  private async generateAndSend(organizationId: string, periodType: ReportPeriodType, range: { from: Date; to: Date }, timeZone: string) {
    // Idempotent: a restart, an overlapping run or the next hourly tick must never generate (and so never e-mail) the same period twice.
    const snapshot = await this.snapshots.createIfMissing(organizationId, periodType, range, timeZone);
    if (!snapshot) return;

    const settings = await this.snapshots.getSettings(organizationId);
    if (settings.recipients.length === 0) return;

    const overview = snapshot.overview as ReportOverview;
    const mail = renderReportReadyEmail({
      orgName: overview.organization.name,
      reportName: snapshot.name,
      periodLabel: periodLabel(periodType, snapshot.periodFrom, timeZone),
      clickRatePercent: overview.hasData ? Math.round(overview.kpis.clickRate.value * 100) : null,
      reportRatePercent: overview.hasData ? Math.round(overview.kpis.reportRate.value * 100) : null,
      awarenessScore: overview.hasData ? overview.kpis.awarenessScore.value : null,
      url: `${appBaseUrl()}/reports/archive/${snapshot.id}`,
    });

    let sentToAtLeastOne = false;
    for (const to of settings.recipients) {
      try {
        await this.email.sendTransactional({ organizationId, to, subject: mail.subject, html: mail.html, text: mail.text });
        sentToAtLeastOne = true;
      } catch (error) {
        this.logger.warn(`reports: e-mail failed to=${to} org=${organizationId}: ${(error as Error).message}`);
      }
    }
    if (sentToAtLeastOne) await this.snapshots.markEmailed(snapshot.id);
  }
}
