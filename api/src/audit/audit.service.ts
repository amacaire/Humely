import { Injectable, Logger } from '@nestjs/common';
import { count, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { auditLogs, users } from '../db/schema';
import { auditRetentionDays } from './audit-retention';

export type AuditEntry = {
  /** null for platform-admin actions on global content — there is no tenant to attach them to. */
  organizationId: string | null;
  actorEmail: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly database: DatabaseService) {}

  async record(entry: AuditEntry) {
    if (!this.database.enabled) {
      this.logger.log(`[audit] ${entry.action} by ${entry.actorEmail} on ${entry.resourceType ?? 'n/a'}`);
      return;
    }

    await this.database.client.insert(auditLogs).values({
      organizationId: entry.organizationId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      metadata: entry.metadata ?? {},
    });
  }

  /** Always scoped to one organization — never accepts or looks at another tenant's rows, and
   * never returns the platform-scope entries (organizationId null), which belong to Humely staff
   * only (docs/audits/permissions-audit.md §G, action #6: "qui a changé quoi, pour qui, quand"). */
  async list(organizationId: string, options: { page?: number; limit?: number } = {}) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 50));

    const [rows, totalRow] = await Promise.all([
      this.database.client
        .select({
          id: auditLogs.id,
          actorEmail: auditLogs.actorEmail,
          action: auditLogs.action,
          resourceType: auditLogs.resourceType,
          resourceId: auditLogs.resourceId,
          metadata: auditLogs.metadata,
          createdAt: auditLogs.createdAt,
        })
        .from(auditLogs)
        .where(eq(auditLogs.organizationId, organizationId))
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.client.select({ value: count() }).from(auditLogs).where(eq(auditLogs.organizationId, organizationId)),
    ]);

    // Best-effort: a "user" target resolves to a readable name/email instead of a bare id — the
    // whole point of this screen is "who changed what, FOR WHOM". Falls back to null (the UI shows
    // the raw id instead) if the account was since hard-deleted; never blocks the rest of the entry.
    const targetUserIds = [...new Set(rows.filter((r) => r.resourceType === 'user' && r.resourceId).map((r) => r.resourceId as string))];
    const targetNames = targetUserIds.length
      ? new Map((await this.database.client.select({ id: users.id, name: users.name, email: users.email }).from(users).where(inArray(users.id, targetUserIds))).map((u) => [u.id, `${u.name} (${u.email})`]))
      : new Map<string, string>();

    return {
      // Told to the screen so it can say how far back the log goes (audit-retention.ts).
      retentionDays: auditRetentionDays(process.env.AUDIT_LOG_RETENTION_DAYS),
      items: rows.map((r) => ({ ...r, targetLabel: r.resourceType === 'user' && r.resourceId ? targetNames.get(r.resourceId) ?? null : null })),
      total: Number(totalRow[0]?.value ?? 0),
      page,
      limit,
    };
  }
}
