import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { DatabaseService } from '../db/database.service';
import { SentinelAnalysisService } from './sentinel-analysis.service';
import { SentinelSyncService } from './sentinel-sync.service';
import { sentinelProcessRole } from './sentinel.config';

export type SentinelJob = { kind: 'ENTRA_RUN' | 'AGENT_RUN'; organizationId: string; runId: string } | { kind: 'ANALYSE'; organizationId: string };

/**
 * Collections and analyses, outside any request. Same shape as the other queues: BullMQ when Redis is there, a detached run when it is not. A job names its organisation, and the services look
 * its run up inside that organisation. Attempts stay at 1: the state of a run lives in its row, and a lost run ends as RUN_TIMED_OUT instead of being silently replayed.
 */
@Injectable()
export class SentinelQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(SentinelQueueService.name);
  private readonly queue: Queue<SentinelJob> | null = null;
  private readonly worker: Worker<SentinelJob> | null = null;
  private readonly connections: Redis[] = [];
  /** Whether this process runs Sentinel's jobs and schedules, or only enqueues them (PERF-02). */
  private readonly runsJobs = sentinelProcessRole() !== 'producer';

  constructor(
    private readonly sync: SentinelSyncService,
    private readonly analysis: SentinelAnalysisService,
    private readonly database: DatabaseService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (process.env.REDIS_ENABLED === 'false' || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; Sentinel collections will run inline (non-blocking).');
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<SentinelJob>('sentinel', { connection: queueConnection });
    if (!this.runsJobs) {
      this.logger.log('Sentinel jobs run in the separate worker process (SENTINEL_WORKER=external): this process only enqueues them.');
      return;
    }
    this.worker = new Worker<SentinelJob>('sentinel', async (job) => this.run(job.data), { connection: workerConnection, concurrency: 2 });
    this.worker.on('failed', (job, error) => this.logger.error(`sentinel job ${job?.id ?? 'unknown'} failed: ${error.name}`));
  }

  private run(job: SentinelJob) {
    if (job.kind === 'ENTRA_RUN') return this.sync.runEntra(job.organizationId, job.runId);
    if (job.kind === 'AGENT_RUN') return this.sync.processAgentRun(job.organizationId, job.runId);
    return this.analysis.analyse(job.organizationId);
  }

  /** Never throws on the request path. The run row already says QUEUED, so a lost enqueue is visible and times out. */
  enqueue(job: SentinelJob, delayMs = 0): void {
    const inline = () => {
      setTimeout(() => void this.run(job).catch((error: Error) => this.logger.error(`sentinel inline job failed: ${error.name}`)), delayMs).unref?.();
    };
    if (!this.queue) return inline();
    void this.queue.add(job.kind, job, { delay: delayMs, removeOnComplete: 100, removeOnFail: 100 }).catch((error: Error) => {
      this.logger.warn(`sentinel: Redis unavailable, running inline: ${error.name}`);
      inline();
    });
  }

  /** Daily: a Microsoft collection for each connection due, spread out to respect Graph's limits. Agents collect on their own schedule. */
  @Cron('25 3 * * *')
  async dailyCollections() {
    if (!this.database.enabled || !this.runsJobs) return;
    const due = await this.sync.dueConnections();
    for (const [index, connection] of due.entries()) {
      try {
        const run = await this.sync.createRun(connection.organizationId, connection.id, 'AUTO', null);
        this.enqueue({ kind: 'ENTRA_RUN', organizationId: connection.organizationId, runId: run.id }, index * 30_000);
      } catch {
        // A live run already covers it.
      }
    }
  }

  /** Hourly: lost runs are ended. */
  @Cron('5 * * * *')
  async sweep() {
    if (!this.database.enabled || !this.runsJobs) return;
    const released = await this.sync.releaseStaleRuns();
    if (released > 0) this.logger.warn(`sentinel: ${released} run(s) timed out.`);
  }

  /** Daily: without any new data the world still ages. This is what turns old data into STALE, and it applies each organisation's retention. */
  @Cron('50 4 * * *')
  async nightly() {
    if (!this.database.enabled || !this.runsJobs) return;
    const organizations = await this.sync.organizationsWithConnections();
    for (const [index, organizationId] of organizations.entries()) {
      this.enqueue({ kind: 'ANALYSE', organizationId }, index * 5_000);
      await this.analysis.purgeExpired(organizationId).catch((error: Error) => this.logger.error(`sentinel retention failed: ${error.name}`));
      await this.analysis.thinSnapshots(organizationId).catch((error: Error) => this.logger.error(`sentinel history thinning failed: ${error.name}`));
    }
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    for (const connection of this.connections) connection.disconnect();
  }
}
