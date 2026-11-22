import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { GoogleWorkspaceService } from './google-workspace.service';
import { googleWorkspaceConfig } from './google.config';

export type GoogleSyncJob = { jobId: string };

/**
 * Background Google Workspace import and sync. Same shape as the Microsoft queue: BullMQ when Redis is configured, otherwise an inline run that
 * never blocks the HTTP request. Concurrency 1 keeps the Directory API quota (per Google Cloud project) shared fairly between organisations.
 */
@Injectable()
export class GoogleSyncQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(GoogleSyncQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<GoogleSyncJob> | null = null;
  private readonly worker: Worker<GoogleSyncJob> | null = null;
  private readonly connections: Redis[] = [];

  constructor(private readonly sync: GoogleWorkspaceService) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; Google Workspace syncs will run inline (non-blocking).');
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<GoogleSyncJob>('google-workspace-sync', { connection: queueConnection });
    // Only an instance that can reach Google consumes the queue: during a rolling deployment (or two local APIs sharing one Redis), an instance
    // without the Google configuration would otherwise take jobs and fail them all with NOT_CONFIGURED.
    if (!googleWorkspaceConfig()) {
      this.logger.warn('Google Workspace is not configured on this instance: it enqueues nothing and runs no Google job.');
      return;
    }
    this.worker = new Worker<GoogleSyncJob>('google-workspace-sync', async (job) => this.sync.runJob(job.data.jobId), { connection: workerConnection, concurrency: 1 });
    this.worker.on('failed', (job, error) => this.logger.error(`google-workspace-sync job ${job?.id ?? 'unknown'} failed: ${error.message}`));
  }

  /** Never throws on the request path. The job row already holds the QUEUED state, so a lost enqueue is visible, not silent. */
  enqueue(jobId: string): void {
    if (this.queue) {
      void this.queue.add('sync', { jobId }, { removeOnComplete: 100, removeOnFail: 100 }).catch((error) => this.logger.warn(`google-workspace-sync: could not enqueue: ${(error as Error).message}`));
      return;
    }
    void this.sync.runJob(jobId).catch(() => this.logger.error('google-workspace-sync inline run failed unexpectedly.'));
  }

  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    for (const connection of this.connections) connection.disconnect();
  }
}
