import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { DatabaseService } from '../db/database.service';
import { EXPOSURE_V1 } from './hackmyip';
import { ExposureService } from './exposure.service';

export type ExposureJob = { name: 'scan-chunk'; organizationId: string };

/**
 * Background scan, same shape as the other queues (BullMQ, Redis-less inline fallback). A job is ONE bounded chunk; while people are still
 * due it schedules the next chunk itself, and when the provider is down or rate-limits it schedules the retry later instead of failing.
 * Nothing runs inside an HTTP request. Concurrency 1: the provider's limit is global, not per organisation.
 */
@Injectable()
export class ExposureQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(ExposureQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<ExposureJob> | null;
  private readonly worker: Worker<ExposureJob> | null;
  private readonly connections: Redis[] = [];
  private readonly inlinePending = new Set<string>();

  constructor(
    private readonly exposure: ExposureService,
    private readonly database: DatabaseService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; exposure scans will run inline (non-blocking).');
      this.queue = null;
      this.worker = null;
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<ExposureJob>('exposure', { connection: queueConnection });
    this.worker = new Worker<ExposureJob>('exposure', async (job) => this.run(job.data), { connection: workerConnection, concurrency: 1 });
    this.worker.on('failed', (job, error) => this.logger.error(`exposure job ${job?.id ?? 'unknown'} failed: ${error.message}`));
  }

  /** Never throws: safe on a request path. */
  requestScan(organizationId: string, delayMs = 0): void {
    void this.enqueue({ name: 'scan-chunk', organizationId }, delayMs).catch((error) => this.logger.warn(`exposure: could not enqueue (org=${organizationId}): ${(error as Error).message}`));
  }

  /** Daily: new employees and results older than 30 days. Staggered so the provider's rate limit is respected across organisations. */
  @Cron('10 4 * * *')
  async nightly() {
    if (!this.database.enabled) return;
    const orgs = await this.exposure.organizationsWithMonitoring();
    for (const [index, organizationId] of orgs.entries()) this.requestScan(organizationId, index * 60_000);
  }

  private async run(job: ExposureJob) {
    const result = await this.exposure.runChunk(job.organizationId);
    if (result.stopped === 'DISABLED') return;
    if (result.stopped) this.requestScan(job.organizationId, (result.retryAfterSeconds ?? EXPOSURE_V1.retryAfterFailureMinutes * 60) * 1000);
    else if (result.remaining > 0) this.requestScan(job.organizationId, Number(process.env.EXPOSURE_SPACING_MS) || EXPOSURE_V1.spacingMs);
  }

  private async enqueue(job: ExposureJob, delayMs: number) {
    const jobId = `exposure-${job.organizationId}-pending`;
    if (this.queue) {
      try {
        await this.queue.add(job.name, job, { jobId, delay: delayMs, attempts: 3, backoff: { type: 'exponential', delay: 10_000 }, removeOnComplete: true, removeOnFail: 50 });
        return;
      } catch (error) {
        this.logger.warn(`exposure: Redis unavailable, running inline: ${(error as Error).message}`);
      }
    }
    if (this.inlinePending.has(jobId)) return;
    this.inlinePending.add(jobId);
    setTimeout(() => {
      this.inlinePending.delete(jobId);
      this.run(job).catch((error) => this.logger.error(`exposure inline run failed: ${(error as Error).message}`));
    }, delayMs).unref?.();
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    await Promise.all(this.connections.map((c) => c.quit().catch(() => undefined)));
  }
}
