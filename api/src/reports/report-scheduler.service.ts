import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DatabaseService } from '../db/database.service';
import { getZonedParts } from '../common/zoned-time';
import { monthRange, previousMonthOf, previousQuarterOf, quarterRange, type ReportPeriodType } from './report-period';
import { GENERATION_HOUR } from './report-delivery';
import { ReportDeliveryService } from './report-delivery.service';
import type { ReportFrequency } from './report-settings';
import { ReportSnapshotsService } from './report-snapshots.service';
import { EntitlementsService } from '../commercial/entitlements.service';

const QUARTER_START_MONTHS = new Set([1, 4, 7, 10]); // Jan/Apr/Jul/Oct, month 1–12 of the organisation's calendar

/**
 * Automatic monthly/quarterly report generation and e-mailing (Rapports → Rapports périodiques → "Envoi automatique").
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
    private readonly delivery: ReportDeliveryService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Cron('0 * * * *')
  async generateScheduledReports(now = new Date()) {
    if (!this.database.enabled) return;
    await this.runFrequency('MONTHLY', now);
    await this.runFrequency('QUARTERLY', now);
    // Then whatever an earlier tick left incomplete (a refused address, a mail server that was down, a restart): bounded retries, recorded (report-delivery.ts).
    try {
      const retried = await this.delivery.retryPending(now);
      if (retried > 0) this.logger.log(`reports: ${retried} delivery attempt(s) retried`);
    } catch (error) {
      this.logger.warn(`reports: retry pass failed: ${(error as Error).message}`);
    }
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
    // Every attempt is recorded per recipient; nothing is marked « sent » unless a mail server accepted it (ReportDeliveryService).
    await this.delivery.deliver(snapshot, settings.recipients, 'SCHEDULED');
  }
}
