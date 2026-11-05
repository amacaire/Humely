import { Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, like, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { auditLogs, organizationMembers, organizations } from '../db/schema';

export type ActivityKind = 'ALL' | 'BULK' | 'MEMBERS' | 'STATUS';
const KIND_PATTERNS: Record<Exclude<ActivityKind, 'ALL'>, string[]> = { BULK: ['PORTFOLIO_BULK_%'], MEMBERS: ['MEMBER_%'], STATUS: ['ORGANIZATION_STATUS_CHANGED'] };
/** The only metadata keys a journal line carries: what ties lines together and what happened, never a payload. */
const SAFE_METADATA = ['batchId', 'bulkAction', 'outcome', 'message'] as const;

/**
 * "Mes actions sur tous mes clients": the audit entries written under the caller's OWN address, in the organisations they still belong to. Three limits:
 * only their own actions (never a colleague's), only clients they are still an active member of (an organisation they left is no longer theirs to read),
 * and only a short list of metadata keys (the line says what happened and links it to its batch, it does not replay the content).
 */
@Injectable()
export class PortfolioActivityService {
  constructor(private readonly database: DatabaseService) {}

  async list(userId: string, email: string, query: { page?: number; pageSize?: number; kind?: string; search?: string }) {
    const pageSize = Math.min(100, Math.max(1, query.pageSize ?? 25));
    const page = Math.max(1, query.page ?? 1);
    const kind = (['BULK', 'MEMBERS', 'STATUS'] as const).find((k) => k === query.kind?.toUpperCase()) ?? 'ALL';
    const memberships = await this.database.client.select({ id: organizationMembers.organizationId }).from(organizationMembers).where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'))).limit(1000);
    const ids = memberships.map((m) => m.id);
    if (ids.length === 0) return { items: [], total: 0, page, pageSize, pages: 1 };

    const conditions = [inArray(auditLogs.organizationId, ids), sql`lower(${auditLogs.actorEmail}) = ${email.toLowerCase()}`];
    if (kind !== 'ALL') conditions.push(or(...KIND_PATTERNS[kind].map((p) => (p.includes('%') ? like(auditLogs.action, p) : eq(auditLogs.action, p))))!);
    const search = (query.search ?? '').trim().slice(0, 100).replace(/[%_\\]/g, '\\$&');
    if (search) conditions.push(sql`${organizations.name} ilike ${`%${search}%`}`);

    const base = this.database.client.select({ id: auditLogs.id, action: auditLogs.action, createdAt: auditLogs.createdAt, organizationId: auditLogs.organizationId, clientName: organizations.name, resourceType: auditLogs.resourceType, metadata: auditLogs.metadata })
      .from(auditLogs).innerJoin(organizations, eq(organizations.id, auditLogs.organizationId)).where(and(...conditions));
    const [rows, [{ n }]] = await Promise.all([
      base.orderBy(desc(auditLogs.createdAt)).limit(pageSize).offset((page - 1) * pageSize),
      this.database.client.select({ n: sql<number>`count(*)::int` }).from(auditLogs).innerJoin(organizations, eq(organizations.id, auditLogs.organizationId)).where(and(...conditions)),
    ]);
    const total = Number(n);
    return {
      items: rows.map((r) => {
        const meta = (r.metadata ?? {}) as Record<string, unknown>;
        return { id: r.id, action: r.action, createdAt: r.createdAt.toISOString(), clientId: r.organizationId, clientName: r.clientName, resourceType: r.resourceType, batchId: typeof meta.batchId === 'string' ? meta.batchId : null, detail: Object.fromEntries(SAFE_METADATA.filter((k) => k in meta && k !== 'batchId').map((k) => [k, meta[k]])) };
      }),
      total, page, pageSize, pages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }
}
