import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { DatabaseService } from '../db/database.service';
import { campaignEvents } from '../db/schema';
import { EmailService } from './email.service';
import { CampaignsService } from './campaigns.service';

export type CampaignDeliveryJob = {
  campaignId: string;
  organizationId: string;
  campaignName: string;
  scenario: { subject: string; senderName: string; senderEmail: string; bodyHtml: string };
  recipients: Array<{ recipientId: string; email: string; firstName: string; rawToken: string }>;
};

@Injectable()
export class CampaignQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(CampaignQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<CampaignDeliveryJob> | null;
  private readonly worker: Worker<CampaignDeliveryJob> | null;
  private readonly connections: Redis[] = [];

  constructor(
    private readonly database: DatabaseService,
    private readonly emailService: EmailService,
    private readonly campaignsService: CampaignsService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; campaign launch will run in local mode.');
      this.queue = null;
      this.worker = null;
      return;
    }

    const redisOptions = {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      lazyConnect: true,
      retryStrategy: () => null,
    } as const;
    const queueConnection = new Redis(redisUrl, redisOptions);
    const workerConnection = new Redis(redisUrl, {
      ...redisOptions,
      maxRetriesPerRequest: null,
    });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<CampaignDeliveryJob>('campaign-delivery', { connection: queueConnection });
    this.worker = new Worker<CampaignDeliveryJob>('campaign-delivery', (job) => this.process(job.data), {
      connection: workerConnection,
      concurrency: 5,
    });
    this.worker.on('failed', (job, error) => this.logger.error(`Campaign job ${job?.id ?? 'unknown'} failed`, error));
  }

  /** Shared by the manual launch endpoint and the scheduled-campaign cron so both go through one path. */
  async launchCampaign(organizationId: string, campaignId: string) {
    const { campaign, scenario, recipients } = await this.campaignsService.launch(organizationId, campaignId);

    const result = await this.enqueue({
      campaignId: campaign.id,
      organizationId,
      campaignName: campaign.name,
      scenario: {
        subject: scenario.subject,
        senderName: scenario.senderName,
        senderEmail: scenario.senderEmail,
        bodyHtml: scenario.bodyHtml,
      },
      recipients,
    });

    return { campaign, recipients, result };
  }

  async enqueue(job: CampaignDeliveryJob) {
    if (!this.queue) {
      await this.process(job);
      return { mode: 'local', jobId: `local-${Date.now()}` };
    }

    try {
      const queued = await this.queue.add('deliver-campaign', job, {
        attempts: 3,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 100,
        removeOnFail: 500,
      });

      return { mode: 'redis', jobId: queued.id };
    } catch (error) {
      this.logger.warn(`Redis unavailable; processing campaign locally: ${error instanceof Error ? error.message : 'connection error'}`);
      await this.process(job);
      return { mode: 'local', jobId: `local-${Date.now()}` };
    }
  }

  private async process(job: CampaignDeliveryJob) {
    await this.campaignsService?.markRunning(job.campaignId);

    for (const recipient of job.recipients) {
      const appUrl = process.env.APP_URL ?? 'http://localhost:3000';
      const apiUrl = process.env.API_URL ?? 'http://localhost:3001';
      await this.emailService.sendSimulationEmail({
        to: recipient.email,
        subject: job.scenario.subject,
        senderName: job.scenario.senderName,
        senderEmail: job.scenario.senderEmail,
        bodyHtml: job.scenario.bodyHtml,
        clickUrl: `${apiUrl}/t/${recipient.rawToken}`,
        pixelUrl: `${apiUrl}/t/${recipient.rawToken}/pixel`,
      });

      if (this.database.enabled) {
        await this.database.client.insert(campaignEvents).values({
          campaignId: job.campaignId,
          organizationId: job.organizationId,
          campaignRecipientId: recipient.recipientId,
          eventType: 'SENT',
        });
      }
    }

    await this.campaignsService?.markCompleted(job.campaignId);
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    await Promise.all(this.connections.map((connection) => connection.quit()));
  }
}
