import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, lte } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { CampaignQueueService } from './campaign-queue.service';

@Injectable()
export class CampaignSchedulerService {
  private readonly logger = new Logger(CampaignSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly audit: AuditService,
  ) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async launchDueCampaigns() {
    if (!this.database.enabled) return;

    const due = await this.database.client
      .select({ id: campaigns.id, organizationId: campaigns.organizationId, name: campaigns.name })
      .from(campaigns)
      .where(and(eq(campaigns.status, 'SCHEDULED'), lte(campaigns.scheduledAt, new Date())));

    for (const campaign of due) {
      try {
        const { recipients } = await this.campaignQueue.launchCampaign(campaign.organizationId, campaign.id);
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
