import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { Queue, Worker } from 'bullmq';
import Redis from 'ioredis';
import { DatabaseService } from '../db/database.service';
import { GamificationService } from './gamification.service';
import { LeagueSeasonService } from './league-season.service';

export type GamificationJob =
  | { name: 'process-gamification-event'; organizationId: string; employeeId: string }
  | { name: 'reconcile'; organizationId: string };

const DEBOUNCE_MS = Number(process.env.GAMIFICATION_DEBOUNCE_MS ?? 15_000);

/**
 * Same shape as RiskQueueService (BullMQ + Redis-less inline fallback), on its own queue so the two never contend.
 *  - `process-gamification-event` — re-derives ONE person's XP/badges/challenges/streak (debounced per person);
 *  - `reconcile` — the whole organisation: XP, badges, challenges, profiles and the leaderboard cache. It is also the
 *    historical backfill (original dates) and the nightly safety net. Idempotent and retry-safe: every write is
 *    ON CONFLICT DO NOTHING on the XP idempotency key.
 * Callers only enqueue; nothing is computed inside an HTTP request except the synchronous `awardXP` for the immediate reward.
 */
@Injectable()
export class GamificationQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(GamificationQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<GamificationJob> | null;
  private readonly worker: Worker<GamificationJob> | null;
  private readonly connections: Redis[] = [];
  private readonly inlinePending = new Set<string>();

  constructor(
    private readonly gamification: GamificationService,
    private readonly database: DatabaseService,
    private readonly seasons: LeagueSeasonService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; gamification jobs will run inline (non-blocking).');
      this.queue = null;
      this.worker = null;
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<GamificationJob>('gamification', { connection: queueConnection });
    this.worker = new Worker<GamificationJob>('gamification', async (job) => this.run(job.data), { connection: workerConnection, concurrency: 2 });
    this.worker.on('failed', (job, error) => this.logger.error(`gamification job ${job?.id ?? 'unknown'} failed: ${error.message}`));
  }

  /** Fire-and-forget: NEVER throws, so it can sit on hot paths (report, quiz, campaign completion). */
  requestEmployeeSync(organizationId: string, employeeId: string): void {
    void this.enqueue({ name: 'process-gamification-event', organizationId, employeeId }, { delayMs: DEBOUNCE_MS, jobId: `gami-emp-${organizationId}-${employeeId}` }).catch((error) =>
      this.logger.warn(`gamification: could not enqueue employee sync: ${(error as Error).message}`),
    );
  }

  requestReconcile(organizationId: string, delayMs = DEBOUNCE_MS): void {
    void this.enqueue({ name: 'reconcile', organizationId }, { delayMs, jobId: `gami-org-${organizationId}-pending` }).catch((error) =>
      this.logger.warn(`gamification: could not enqueue reconcile org=${organizationId}: ${(error as Error).message}`),
    );
  }

  /** Nightly safety net, staggered per organisation; jobId per org+day so several instances enqueue each org once. */
  @Cron('45 3 * * *')
  async nightly() {
    if (!this.database.enabled) return;
    const day = new Date().toISOString().slice(0, 10);
    const orgs = await this.gamification.organizationsWithGamification();
    for (const [index, organizationId] of orgs.entries()) {
      await this.enqueue({ name: 'reconcile', organizationId }, { delayMs: Math.min(index * 2000, 30 * 60_000), jobId: `gami-org-${organizationId}-daily-${day}` }).catch(() => undefined);
    }
  }

  private async run(job: GamificationJob) {
    if (job.name === 'process-gamification-event') await this.gamification.syncEmployee(job.organizationId, job.employeeId);
    else {
      await this.gamification.reconcileOrganization(job.organizationId);
      // Closes the finished months (podium + title): once, idempotent — also what gives a backfilled history its palmarès.
      await this.seasons.finalizeClosedSeasons(job.organizationId);
    }
    await this.gamification.invalidate(job.organizationId);
  }

  private async enqueue(job: GamificationJob, opts: { delayMs: number; jobId: string }) {
    if (this.queue) {
      try {
        await this.queue.add(job.name, job, { jobId: opts.jobId, delay: opts.delayMs, attempts: 3, backoff: { type: 'exponential', delay: 5000 }, removeOnComplete: true, removeOnFail: 100 });
        return;
      } catch (error) {
        this.logger.warn(`gamification: Redis unavailable, running inline: ${(error as Error).message}`);
      }
    }
    if (this.inlinePending.has(opts.jobId)) return;
    this.inlinePending.add(opts.jobId);
    setTimeout(() => {
      this.inlinePending.delete(opts.jobId);
      this.run(job).catch((error) => this.logger.error(`gamification inline run failed: ${(error as Error).message}`));
    }, Math.min(opts.delayMs, 2000)).unref?.();
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    await Promise.all(this.connections.map((c) => c.quit().catch(() => undefined)));
  }
}
