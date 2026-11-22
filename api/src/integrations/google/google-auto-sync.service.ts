import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, exists, isNull, lt, ne, or, sql } from 'drizzle-orm';
import { EntitlementsService } from '../../commercial/entitlements.service';
import { DatabaseService } from '../../db/database.service';
import { employees, googleWorkspaceConnections } from '../../db/schema';
import { GoogleIntegrationError } from './google-errors';
import { GoogleSyncQueueService } from './google-sync.queue';
import { GoogleWorkspaceService } from './google-workspace.service';
import { googleWorkspaceConfig } from './google.config';

/** Connections started per tick — the queue runs them one at a time anyway. */
const BATCH = 25;
/** Same delay after which the manual button may take over a lock nobody released (worker crash). */
const STALE_SYNC_MS = 30 * 60_000;

/**
 * Automatic Google Workspace sync, exactly like MicrosoftAutoSyncService: every 10 minutes each directory whose last sync is older than its cadence
 * gets the same SYNC job as the « Mettre à jour » button (same lock, rules and audit). A directory waiting for a new authorisation is skipped — it
 * would only fail again — as are directories with nobody imported yet and organisations that are suspended or whose offer no longer includes it.
 */
@Injectable()
export class GoogleAutoSyncService {
  private readonly logger = new Logger(GoogleAutoSyncService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly integration: GoogleWorkspaceService,
    private readonly queue: GoogleSyncQueueService,
    private readonly entitlements: EntitlementsService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async tick() {
    if (!googleWorkspaceConfig()) return;
    try {
      await this.runDue();
    } catch (error) {
      this.logger.error(`Automatic Google Workspace sync tick failed: ${(error as Error).message}`);
    }
  }

  /** Starts the due syncs and says how many. Public for the tick and for tests. */
  async runDue(now = new Date()): Promise<number> {
    const due = await this.database.client
      .select({ id: googleWorkspaceConnections.id, organizationId: googleWorkspaceConnections.organizationId })
      .from(googleWorkspaceConnections)
      .where(and(
        eq(googleWorkspaceConnections.status, 'ACTIVE'),
        eq(googleWorkspaceConnections.authStatus, 'OK'),
        eq(googleWorkspaceConnections.autoSyncEnabled, true),
        sql`${googleWorkspaceConnections.organizationId} in (select id from organizations where is_active)`,
        or(isNull(googleWorkspaceConnections.lastSyncAt), lt(googleWorkspaceConnections.lastSyncAt, sql`(${now.toISOString()}::timestamptz at time zone 'UTC') - make_interval(hours => ${googleWorkspaceConnections.autoSyncIntervalHours})`)),
        or(ne(googleWorkspaceConnections.syncStatus, 'RUNNING'), lt(googleWorkspaceConnections.syncStartedAt, new Date(now.getTime() - STALE_SYNC_MS))),
        exists(this.database.client.select({ one: sql`1` }).from(employees).where(and(
          eq(employees.organizationId, googleWorkspaceConnections.organizationId),
          eq(employees.externalTenantId, googleWorkspaceConnections.customerId),
          eq(employees.externalProvider, 'GOOGLE_WORKSPACE'),
          isNull(employees.deletedAt),
        ))),
      ))
      .orderBy(googleWorkspaceConnections.lastSyncAt)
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
        if (error instanceof GoogleIntegrationError && (error.code === 'SYNC_IN_PROGRESS' || error.code === 'REAUTH_REQUIRED')) continue;
        this.logger.warn(`Automatic Google Workspace sync could not start for connection ${connection.id}: ${(error as Error).message}`);
      }
    }
    if (started > 0) this.logger.log(`Automatic Google Workspace sync started for ${started} directory(ies).`);
    return started;
  }
}
