import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, isNotNull, isNull, lte } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns } from '../db/schema';
import { CampaignReportMailerService } from './campaign-report-mailer.service';

/** Campaigns handled per tick; the rest simply waits for the next one. */
const BATCH = 50;

/**
 * Sends each campaign's report e-mail once its observation window is over (campaigns.reportEmailDueAt, set by
 * CampaignsService.markCompleted). A campaign is CLAIMED before sending (report_email_sent_at set in a conditional update):
 * with several API instances, or a tick overlapping the previous one, exactly one of them sends it. A campaign cancelled
 * or deleted meanwhile is not COMPLETED any more and is left alone.
 */
@Injectable()
export class CampaignReportSchedulerService {
  private readonly logger = new Logger(CampaignReportSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly mailer: CampaignReportMailerService,
  ) {}

  @Cron(CronExpression.EVERY_30_MINUTES)
  async tick() {
    if (!this.database.enabled) return;
    try {
      await this.sendDue();
    } catch (error) {
      this.logger.error(`campaign report e-mails: tick failed: ${(error as Error).message}`);
    }
  }

  /** Sends the report e-mails due at `now`; returns how many campaigns were handled. Public for the tick and for tests. */
  async sendDue(now = new Date()): Promise<number> {
    const due = await this.database.client
      .select({ id: campaigns.id, name: campaigns.name, createdBy: campaigns.createdBy, organizationId: campaigns.organizationId, sendReportEmail: campaigns.sendReportEmail, reportRecipients: campaigns.reportRecipients })
      .from(campaigns)
      .where(and(eq(campaigns.status, 'COMPLETED'), isNotNull(campaigns.reportEmailDueAt), lte(campaigns.reportEmailDueAt, now), isNull(campaigns.reportEmailSentAt)))
      .orderBy(campaigns.reportEmailDueAt)
      .limit(BATCH);

    let handled = 0;
    for (const campaign of due) {
      const [claimed] = await this.database.client
        .update(campaigns)
        .set({ reportEmailSentAt: new Date() })
        .where(and(eq(campaigns.id, campaign.id), isNull(campaigns.reportEmailSentAt)))
        .returning({ id: campaigns.id });
      if (!claimed) continue; // another instance took it
      // The report is final from now on: tell its creator in the app (never throws, whatever the e-mail does).
      await this.mailer.announceReportReady(campaign.organizationId, { id: campaign.id, name: campaign.name, createdBy: campaign.createdBy });
      // Never throws (see the mailer): a failed e-mail is logged, the campaign is not retried in a loop.
      await this.mailer.notifyCampaignCompleted(campaign.organizationId, campaign.id, {
        sendReportEmail: campaign.sendReportEmail ?? false,
        reportRecipients: (campaign.reportRecipients as string[] | null) ?? [],
      });
      handled += 1;
    }
    if (handled > 0) this.logger.log(`campaign report e-mails: ${handled} campaign(s) handled after their observation window`);
    return handled;
  }
}
