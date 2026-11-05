import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { MicrosoftIntegrationService } from './microsoft-integration.service';

export type MicrosoftSyncJob = { jobId: string };

/**
 * Background directory sync. Same shape as the other queues: BullMQ when Redis is configured, otherwise an inline run that
 * never blocks the HTTP request. Concurrency 1 keeps Microsoft's rate limits global, not per organisation.
 */
@Injectable()
export class MicrosoftSyncQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(MicrosoftSyncQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<MicrosoftSyncJob> | null = null;
  private readonly worker: Worker<MicrosoftSyncJob> | null = null;
  private readonly connections: Redis[] = [];

  constructor(private readonly sync: MicrosoftIntegrationService) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; Microsoft syncs will run inline (non-blocking).');
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<MicrosoftSyncJob>('microsoft-sync', { connection: queueConnection });
    this.worker = new Worker<MicrosoftSyncJob>('microsoft-sync', async (job) => this.sync.runJob(job.data.jobId), { connection: workerConnection, concurrency: 1 });
    this.worker.on('failed', (job, error) => this.logger.error(`microsoft-sync job ${job?.id ?? 'unknown'} failed: ${error.message}`));
  }

  /** Never throws on the request path. The job row already holds the QUEUED state, so a lost enqueue is visible, not silent. */
  enqueue(jobId: string): void {
    if (this.queue) {
      void this.queue.add('sync', { jobId }, { removeOnComplete: 100, removeOnFail: 100 }).catch((error) => this.logger.warn(`microsoft-sync: could not enqueue: ${(error as Error).message}`));
      return;
    }
    void this.sync.runJob(jobId).catch(() => this.logger.error('microsoft-sync inline run failed unexpectedly.'));
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    for (const connection of this.connections) connection.disconnect();
  }
}
