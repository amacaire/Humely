import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, lte, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { CampaignQueueService } from './campaign-queue.service';
import { CampaignsService } from './campaigns.service';

@Injectable()
export class CampaignSchedulerService {
  private readonly logger = new Logger(CampaignSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly audit: AuditService,
    private readonly campaignsService: CampaignsService,
  ) {}

  /** See CampaignsService.recoverStalledDeliveries: no e-mail stays "pending" and no campaign stays "sending" for ever, unseen. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async recoverStalledDeliveries() {
    if (!this.database.enabled) return;
    try {
      const result = await this.campaignsService.recoverStalledDeliveries();
      if (result.lostRecipients || result.paused || result.completed) this.logger.warn(`delivery watchdog: ${result.lostRecipients} interrupted recipient(s) marked failed, ${result.paused} campaign(s) paused, ${result.completed} completed`);
    } catch (error) {
      this.logger.error('delivery watchdog failed', error instanceof Error ? error.stack : String(error));
    }
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async launchDueCampaigns() {
    if (!this.database.enabled) return;

    // Atomic bulk claim: the SELECT-then-act version of this could let an overlapping tick (or a
    // second backend instance) also see the same due campaign and launch it twice. Flipping status
    // to QUEUED as part of the same statement that finds "due" rows means a campaign can only ever
    // be claimed once — whichever tick's UPDATE matches it first — exactly mirroring the pattern
    // already used for awareness-program runs (claim via a single atomic write, not read-then-write).
    const due = await this.database.client
      .update(campaigns)
      .set({ status: 'QUEUED', startedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(campaigns.status, 'SCHEDULED'), lte(campaigns.scheduledAt, new Date()), sql`${campaigns.organizationId} in (select id from organizations where is_active)`))
      .returning();

    for (const campaign of due) {
      try {
        const { recipients } = await this.campaignQueue.launchClaimedCampaign(campaign.organizationId, campaign);
        await this.audit.record({
          organizationId: campaign.organizationId,
          actorEmail: 'system@phishaware',
          action: 'CAMPAIGN_LAUNCHED',
          resourceType: 'campaign',
          resourceId: campaign.id,
          metadata: { recipientCount: recipients.length, trigger: 'scheduled' },
        });
        this.logger.log(`Auto-launched scheduled campaign ${campaign.name} (${campaign.id})`);
      } catch (error) {
        this.logger.error(`Failed to auto-launch campaign ${campaign.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
  }
}
