import { Injectable, Logger } from '@nestjs/common';
import { and, count, desc, eq, gte, ilike, inArray, lt, notLike, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { auditLogs, users } from '../db/schema';
import { toCsv } from '../training/course-report';
import { auditRetentionDays } from './audit-retention';
import { AUTOMATIC_ACTOR_PREFIX, isFiltered, type AuditFilters } from './audit-filters';

/** The most entries one export carries: the log is kept 12 months by default, this is far above any honest volume and bounds the memory of a single request. */
export const AUDIT_EXPORT_MAX_ROWS = 50_000;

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

  /**
   * The WHERE of the log for one organisation and the filters read from the query string — shared by the list and the export, so that what is exported is
   * exactly what the screen shows. The free text looks at the actor, at the actions whose label contains it (named by the interface), at the kind and the
   * identifier of the target, and at the name or address of a member who is the target ("what happened to Marie").
   */
  private whereOf(organizationId: string, f?: AuditFilters): SQL | undefined {
    const conditions: Array<SQL | undefined> = [eq(auditLogs.organizationId, organizationId)];
    if (f?.actor) conditions.push(ilike(auditLogs.actorEmail, f.actor));
    if (f?.actions.length) conditions.push(inArray(auditLogs.action, f.actions));
    if (f?.text) {
      const pattern = f.text.pattern;
      const targetMembers = this.database.client.select({ id: sql<string>`${users.id}::text` }).from(users).where(or(ilike(users.name, pattern), ilike(users.email, pattern)));
      conditions.push(or(
        ilike(auditLogs.actorEmail, pattern),
        f.text.actions.length ? inArray(auditLogs.action, f.text.actions) : undefined,
        ilike(sql<string>`coalesce(${auditLogs.resourceType}, '')`, pattern),
        ilike(sql<string>`coalesce(${auditLogs.resourceId}::text, '')`, pattern),
        inArray(sql<string>`${auditLogs.resourceId}::text`, targetMembers),
      ));
    }
    if (f?.from) conditions.push(gte(auditLogs.createdAt, f.from));
    if (f?.to) conditions.push(lt(auditLogs.createdAt, f.to));
    if (f && !f.automatic) conditions.push(notLike(auditLogs.actorEmail, `${AUTOMATIC_ACTOR_PREFIX}%`));
    return and(...conditions);
  }

  /** Always scoped to one organization — never accepts or looks at another tenant's rows, and
   * never returns the platform-scope entries (organizationId null), which belong to Humely staff
   * only (docs/audits/permissions-audit.md §G, action #6: "qui a changé quoi, pour qui, quand"). */
  async list(organizationId: string, options: { page?: number; limit?: number; filters?: AuditFilters } = {}) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(100, Math.max(1, options.limit ?? 50));
    const scope = eq(auditLogs.organizationId, organizationId);
    const where = this.whereOf(organizationId, options.filters);

    const [rows, totalRow, actionFacet, actorFacet] = await Promise.all([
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
        .where(where)
        .orderBy(desc(auditLogs.createdAt))
        .limit(limit)
        .offset((page - 1) * limit),
      this.database.client.select({ value: count() }).from(auditLogs).where(where),
      // What can be filtered on, counted over the whole log of the organisation (not the current filters): the options never shrink to nothing.
      this.database.client.select({ action: auditLogs.action, count: count() }).from(auditLogs).where(scope).groupBy(auditLogs.action).orderBy(desc(count())).limit(200),
      this.database.client.select({ actor: auditLogs.actorEmail, count: count(), automatic: sql<boolean>`bool_and(${auditLogs.actorEmail} like ${`${AUTOMATIC_ACTOR_PREFIX}%`})` }).from(auditLogs).where(scope).groupBy(auditLogs.actorEmail).orderBy(desc(count())).limit(100),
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
      facets: {
        actions: actionFacet.map((r) => ({ action: r.action, count: Number(r.count) })),
        actors: actorFacet.map((r) => ({ actor: r.actor, count: Number(r.count), automatic: Boolean(r.automatic) })),
      },
    };
  }

  /**
   * The log of ONE organisation as CSV, newest first — the whole of it, or only what the same filters as the screen select (a feature of Entreprise: the route is behind FeatureGuard). Same scoping rule as `list`: the organisation comes from
   * the caller's token, never from the request. A cell that starts like a formula is neutralised by `toCsv`. The metadata is exported as JSON so nothing recorded is lost.
   */
  async exportCsv(organizationId: string, filters?: AuditFilters): Promise<{ csv: string; rows: number; truncated: boolean; filtered: boolean }> {
    const rows = await this.database.client
      .select({ createdAt: auditLogs.createdAt, actorEmail: auditLogs.actorEmail, action: auditLogs.action, resourceType: auditLogs.resourceType, resourceId: auditLogs.resourceId, metadata: auditLogs.metadata })
      .from(auditLogs)
      .where(this.whereOf(organizationId, filters))
      .orderBy(desc(auditLogs.createdAt))
      .limit(AUDIT_EXPORT_MAX_ROWS + 1);
    const truncated = rows.length > AUDIT_EXPORT_MAX_ROWS;
    const kept = truncated ? rows.slice(0, AUDIT_EXPORT_MAX_ROWS) : rows;
    const csv = toCsv(
      ['Date (UTC)', 'Acteur', 'Action', 'Type de cible', 'Identifiant de la cible', 'Détails (JSON)'],
      kept.map((r) => [r.createdAt.toISOString(), r.actorEmail, r.action, r.resourceType ?? null, r.resourceId ?? null, Object.keys(r.metadata ?? {}).length ? JSON.stringify(r.metadata) : null]),
    );
    return { csv, rows: kept.length, truncated, filtered: filters ? isFiltered(filters) : false };
  }
}
