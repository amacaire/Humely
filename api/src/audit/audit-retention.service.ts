import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { AuditService } from './audit.service';
import { PLATFORM_AUDIT_RETENTION_DAYS, auditCutoff, auditRetentionDays } from './audit-retention';

const BATCH = 5000;

/**
 * Applies the audit log's retention (audit-retention.ts): once a day, entries past their window are deleted in batches (a long single
 * DELETE would hold locks on a table every request writes to). The purge itself leaves ONE platform-level entry saying how many were
 * erased and under which window — the log of the log.
 */
@Injectable()
export class AuditRetentionService {
  private readonly logger = new Logger(AuditRetentionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  static retentionDays(): number {
    return auditRetentionDays(process.env.AUDIT_LOG_RETENTION_DAYS);
  }

  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async run() {
    if (!this.database.enabled) return;
    try {
      const days = AuditRetentionService.retentionDays();
      const tenant = await this.purge(true, auditCutoff(days));
      const platform = await this.purge(false, auditCutoff(PLATFORM_AUDIT_RETENTION_DAYS));
      if (tenant + platform > 0) {
        this.logger.log(`Audit log retention: ${tenant} organisation entr${tenant === 1 ? 'y' : 'ies'} (> ${days} days) and ${platform} platform entr${platform === 1 ? 'y' : 'ies'} (> ${PLATFORM_AUDIT_RETENTION_DAYS} days) erased.`);
        await this.audit.record({ organizationId: null, actorEmail: 'system@humely', action: 'AUDIT_LOG_PURGED', resourceType: 'audit_log', metadata: { organizationEntries: tenant, platformEntries: platform, retentionDays: days, platformRetentionDays: PLATFORM_AUDIT_RETENTION_DAYS } });
      }
    } catch (error) {
      this.logger.error(`Audit log retention failed: ${(error as Error).message}`);
    }
  }

  /** Deletes the entries of one kind older than `cutoff`, `BATCH` at a time; returns how many. */
  async purge(organisationEntries: boolean, cutoff: Date): Promise<number> {
    let total = 0;
    for (;;) {
      const result = await this.database.client.execute(sql`
        delete from audit_logs where id in (
          select id from audit_logs
          where created_at < ${cutoff.toISOString()} and ${organisationEntries ? sql`organization_id is not null` : sql`organization_id is null and action <> 'AUDIT_LOG_PURGED'`}
          limit ${BATCH})`);
      const deleted = Number((result as unknown as { count?: number }).count ?? 0);
      total += deleted;
      if (deleted < BATCH) return total;
    }
  }
}
