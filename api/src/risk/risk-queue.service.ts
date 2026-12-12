import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { desc, eq } from 'drizzle-orm';
import Redis from 'ioredis';
import { DatabaseService } from '../db/database.service';
import { organizations, riskCalculationRuns } from '../db/schema';
import { RiskCalculationService, dayString, type RunOptions } from './risk-calculation.service';
import { shouldRefreshOnSignIn, signInJobId } from './sign-in-refresh';
import { eventJobDelay, eventJobId } from './event-job-id';

export interface RiskJob {
  organizationId: string;
  trigger: RunOptions['trigger'];
  actorEmail?: string;
}

// Overridable so integration tests do not wait 20 s; production keeps the coalescing window.
const EVENT_DEBOUNCE_MS = Number(process.env.RISK_EVENT_DEBOUNCE_MS ?? 20_000);

/**
 * Same shape as CampaignQueueService (BullMQ + Redis-less inline fallback). Scores are never
 * computed inside an HTTP request: callers only enqueue, and event-driven bursts are coalesced —
 * one delayed job per organisation absorbs every event that lands during the debounce window.
 */
@Injectable()
export class RiskQueueService implements OnModuleDestroy {
  private readonly logger = new Logger(RiskQueueService.name);
  private readonly enabled = process.env.REDIS_ENABLED !== 'false' && Boolean(process.env.REDIS_URL);
  private readonly queue: Queue<RiskJob> | null;
  private readonly worker: Worker<RiskJob> | null;
  private readonly connections: Redis[] = [];
  private readonly inlinePending = new Set<string>();

  constructor(
    private readonly calculation: RiskCalculationService,
    private readonly database: DatabaseService,
  ) {
    const redisUrl = process.env.REDIS_URL;
    if (!this.enabled || !redisUrl) {
      this.logger.warn('REDIS_URL is not configured; risk calculations will run inline (non-blocking).');
      this.queue = null;
      this.worker = null;
      return;
    }
    const options = { maxRetriesPerRequest: 1, enableOfflineQueue: false, lazyConnect: true, retryStrategy: () => null } as const;
    const queueConnection = new Redis(redisUrl, options);
    const workerConnection = new Redis(redisUrl, { ...options, maxRetriesPerRequest: null });
    this.connections.push(queueConnection, workerConnection);
    this.queue = new Queue<RiskJob>('risk-calculation', { connection: queueConnection });
    this.worker = new Worker<RiskJob>('risk-calculation', async (job) => {
      try {
        // A manual request (the « Recalculer » button, a changed confidentiality threshold) is never dropped because another run is in flight: it would keep the old threshold until the night run.
        await this.calculation.calculateOrganization(job.data.organizationId, { trigger: job.data.trigger, actorEmail: job.data.actorEmail, force: job.data.trigger === 'MANUAL' });
      } catch (error) {
        // The organisation was erased while the job ran (a sign-in right before its erasure): there is nothing to calculate and nobody to tell.
        const [still] = await this.database.client.select({ id: organizations.id }).from(organizations).where(eq(organizations.id, job.data.organizationId));
        if (!still) { this.logger.log(`risk job for an organisation that no longer exists: dropped (org=${job.data.organizationId})`); return; }
        throw error;
      }
    }, {
      connection: workerConnection,
      concurrency: 2,
    });
    this.worker.on('failed', (job, error) => this.logger.error(`risk job ${job?.id ?? 'unknown'} failed: ${error.message}`));
  }

  /**
   * Event-driven recalculation. Fire-and-forget: NEVER throws, so it can sit on hot paths (campaign completion, quiz). One job per organisation and debounce
   * window (event-job-id.ts): a burst still makes one calculation, and neither a failed job nor a running one can swallow the events that come after it.
   */
  requestRecalculation(organizationId: string, trigger: RiskJob['trigger']): void {
    const now = new Date();
    void this.enqueue({ organizationId, trigger }, { delayMs: eventJobDelay(now, EVENT_DEBOUNCE_MS), jobId: eventJobId(organizationId, now, EVENT_DEBOUNCE_MS) }).catch((error) =>
      this.logger.warn(`risk: could not enqueue recalculation org=${organizationId}: ${(error as Error).message}`),
    );
  }

  /**
   * A person signing in: the organisation's scores are brought up to date in the background, so the risk pages show today's
   * reading without anyone pressing "Recalculer" (which stays available). Skipped when a calculation started recently
   * (sign-in-refresh.ts). Fire-and-forget like requestRecalculation: NEVER throws, never delays the sign-in.
   */
  refreshOnSignIn(organizationId: string): void {
    void (async () => {
      if (!this.database.enabled) return;
      const now = new Date();
      // Nothing is started for an organisation being erased or switched off: the job would write into it while it goes away.
      const [state] = await this.database.client.select({ isActive: organizations.isActive, deletionRequestedAt: organizations.deletionRequestedAt }).from(organizations).where(eq(organizations.id, organizationId));
      if (!state || !state.isActive || state.deletionRequestedAt) return;
      const [last] = await this.database.client
        .select({ startedAt: riskCalculationRuns.startedAt })
        .from(riskCalculationRuns)
        .where(eq(riskCalculationRuns.organizationId, organizationId))
        .orderBy(desc(riskCalculationRuns.startedAt))
        .limit(1);
      if (!shouldRefreshOnSignIn(last?.startedAt ?? null, now)) return;
      await this.enqueue({ organizationId, trigger: 'SIGN_IN' }, { delayMs: 0, jobId: signInJobId(organizationId, now) });
    })().catch((error) => this.logger.warn(`risk: could not refresh on sign-in org=${organizationId}: ${(error as Error).message}`));
  }

  async enqueueDaily(organizationId: string, staggerMs: number, day = dayString(new Date())) {
    await this.enqueue({ organizationId, trigger: 'DAILY' }, { delayMs: staggerMs, jobId: `risk-${organizationId}-daily-${day}` });
  }

  /** Manual recalculation (audited by the caller). Runs through the same queue. */
  async requestManual(organizationId: string, actorEmail: string) {
    return this.enqueue({ organizationId, trigger: 'MANUAL', actorEmail }, { delayMs: 0, jobId: `risk-${organizationId}-manual-${Date.now()}` });
  }

  private async enqueue(job: RiskJob, opts: { delayMs: number; jobId: string }) {
    if (this.queue) {
      try {
        const queued = await this.queue.add('calculate-risk', job, {
          jobId: opts.jobId,
          delay: opts.delayMs,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5000 },
          removeOnComplete: true,
          removeOnFail: 100,
        });
        return { mode: 'redis' as const, jobId: queued.id ?? opts.jobId };
      } catch (error) {
        this.logger.warn(`risk: Redis unavailable, running inline: ${(error as Error).message}`);
      }
    }
    this.runInline(job, opts);
    return { mode: 'local' as const, jobId: `local-${Date.now()}` };
  }

  private runInline(job: RiskJob, opts: { delayMs: number; jobId: string }) {
    // Same coalescing as the delayed BullMQ job: one pending inline run per key.
    if (this.inlinePending.has(opts.jobId)) return;
    this.inlinePending.add(opts.jobId);
    setTimeout(() => {
      this.inlinePending.delete(opts.jobId);
      this.calculation.calculateOrganization(job.organizationId, { trigger: job.trigger, actorEmail: job.actorEmail, force: job.trigger === 'MANUAL' }).catch((error) => this.logger.error(`risk inline run failed: ${(error as Error).message}`));
    }, Math.min(opts.delayMs, 2000)).unref?.();
  }

  async onModuleDestroy() {
    await this.worker?.close().catch(() => undefined);
    await this.queue?.close().catch(() => undefined);
    await Promise.all(this.connections.map((c) => c.quit().catch(() => undefined)));
  }
}
