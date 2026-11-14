import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, exists, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { employees, microsoftConnections } from '../../db/schema';
import { MicrosoftIntegrationError } from './microsoft-errors';
import { MicrosoftIntegrationService } from './microsoft-integration.service';
import { MicrosoftSyncQueueService } from './microsoft-sync.queue';
import { microsoftConfig } from './microsoft.config';
import { EntitlementsService } from '../../commercial/entitlements.service';

/** Connections started per tick — the queue runs them one at a time anyway (Microsoft rate limits are global). */
const BATCH = 25;
/** Same delay after which the manual button may take over a lock nobody released (worker crash). */
const STALE_SYNC_MS = 30 * 60_000;

/**
 * Automatic directory sync: every few minutes, each connected directory whose last sync (manual or automatic) is older than its
 * cadence gets the very same SYNC job the "Mettre à jour" button starts — same lock, same rules, same audit trail. Several API
 * instances may tick at once: the connection lock (MicrosoftIntegrationService.startJob) lets exactly one of them start the job.
 */
@Injectable()
export class MicrosoftAutoSyncService {
  private readonly logger = new Logger(MicrosoftAutoSyncService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly integration: MicrosoftIntegrationService,
    private readonly queue: MicrosoftSyncQueueService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async tick() {
    if (!microsoftConfig()) return;
    try {
      await this.runDue();
    } catch (error) {
      this.logger.error(`Automatic Microsoft sync tick failed: ${(error as Error).message}`);
    }
  }

  /** Starts the due syncs and says how many. Public for the tick and for tests. */
  async runDue(now = new Date()): Promise<number> {
    // Timestamps are stored as UTC wall-clock (timestamp without time zone), hence the explicit UTC conversion below.
    const due = await this.database.client
      .select({ id: microsoftConnections.id, organizationId: microsoftConnections.organizationId })
      .from(microsoftConnections)
      .where(and(
        eq(microsoftConnections.status, 'ACTIVE'),
        eq(microsoftConnections.autoSyncEnabled, true),
        // A suspended or archived client's directory is not synchronised.
        sql`${microsoftConnections.organizationId} in (select id from organizations where is_active)`,
        or(isNull(microsoftConnections.lastSyncAt), lt(microsoftConnections.lastSyncAt, sql`(${now.toISOString()}::timestamptz at time zone 'UTC') - make_interval(hours => ${microsoftConnections.autoSyncIntervalHours})`)),
        or(ne(microsoftConnections.syncStatus, 'RUNNING'), lt(microsoftConnections.syncStartedAt, new Date(now.getTime() - STALE_SYNC_MS))),
        // A directory with nobody linked yet has nothing to refresh: no empty job every few hours.
        exists(this.database.client.select({ one: sql`1` }).from(employees).where(and(
          eq(employees.organizationId, microsoftConnections.organizationId),
          eq(employees.externalTenantId, microsoftConnections.tenantId),
          eq(employees.externalProvider, 'MICROSOFT_ENTRA'),
          isNull(employees.deletedAt),
        ))),
      ))
      .orderBy(microsoftConnections.lastSyncAt)
      .limit(BATCH);

    let started = 0;
    for (const connection of due) {
      try {
        // Directory sync is a Pro feature: the offer is re-checked on every run, not only when the connection was made.
        if (!(await this.entitlements.can(connection.organizationId, 'directory.sync'))) continue;
        const { jobId } = await this.integration.startAutomaticSync(connection.organizationId, connection.id);
        this.queue.enqueue(jobId);
        started += 1;
      } catch (error) {
        // Another instance (or the button) took the lock first: nothing to do this time.
        if (error instanceof MicrosoftIntegrationError && error.code === 'SYNC_IN_PROGRESS') continue;
        this.logger.warn(`Automatic Microsoft sync could not start for connection ${connection.id}: ${(error as Error).message}`);
      }
    }
    if (started > 0) this.logger.log(`Automatic Microsoft sync started for ${started} directory(ies).`);
    return started;
  }
}
