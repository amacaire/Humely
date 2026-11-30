import { Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, ilike, inArray, isNotNull, isNull, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, notifications, organizationMembers, organizations, userNotificationPreferences, users } from '../db/schema';
import { effectivePermissions, type Role } from '../auth/permissions';
import { containsPattern, CRITICAL_TYPES, NOTIFICATION_TYPES, PREFERENCE_COLUMN, retentionCutoffs, severityOf, SEVERITY_BY_TYPE, type ListFilter, type NotificationType } from './notification-rules';

export type { NotificationType } from './notification-rules';

const DEFAULT_PAGE_SIZE = 20;
const MAX_PAGE_SIZE = 100;
/** The notification panel (the bell) shows what needs handling first, then the latest information: a few of each, the page has the rest. */
const PANEL_TODO = 8;
const PANEL_RECENT = 6;
const PURGE_BATCH = 5000;
const TODO_TYPES = NOTIFICATION_TYPES.filter((type) => SEVERITY_BY_TYPE[type] !== 'INFO');
const INFO_TYPES = NOTIFICATION_TYPES.filter((type) => SEVERITY_BY_TYPE[type] === 'INFO');

export type NotifyInput = {
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  metadata?: Record<string, unknown>;
  /** The same situation arriving again (a wave of reports of one message, a sync failing again) updates the person's open notification instead of adding one. */
  groupKey?: string;
  /** What a regrouped notification says instead of `body`; `{count}` is replaced by how many times the situation happened. */
  regroupBody?: string;
};

const COLUMNS = {
  id: notifications.id, type: notifications.type, title: notifications.title, body: notifications.body, link: notifications.link, readAt: notifications.readAt,
  archivedAt: notifications.archivedAt, eventCount: notifications.eventCount, createdAt: notifications.createdAt, updatedAt: notifications.updatedAt,
};
type Row = { id: string; type: NotificationType; title: string; body: string | null; link: string | null; readAt: Date | null; archivedAt: Date | null; eventCount: number; createdAt: Date; updatedAt: Date };
/** What the interface receives: the row and how serious it is. `metadata` stays on the server, nothing reads it there. */
const present = (row: Row) => ({ ...row, severity: severityOf(row.type) });

@Injectable()
export class NotificationsService {
  constructor(private readonly database: DatabaseService) {}

  private get db() {
    return this.database.client;
  }

  /** The people among `userIds` who still belong to the organisation and whose account is active: nobody else is notified (a removed member would never see it). */
  private async activeMembers(organizationId: string, userIds: string[]): Promise<string[]> {
    if (userIds.length === 0) return [];
    const rows = await this.db
      .select({ userId: organizationMembers.userId })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true), inArray(organizationMembers.userId, userIds)));
    return rows.map((r) => r.userId);
  }

  /** Drops the recipients who opted out of this notification TYPE (personal preferences). Absence of a row means "never touched their settings", which is opted in. A type with no column is never filtered. */
  private async optedIn(userIds: string[], type: NotificationType): Promise<string[]> {
    const column = PREFERENCE_COLUMN[type];
    if (!column || userIds.length === 0) return userIds;
    const rows = await this.db
      .select({ userId: userNotificationPreferences.userId, optedIn: userNotificationPreferences[column] })
      .from(userNotificationPreferences)
      .where(inArray(userNotificationPreferences.userId, userIds));
    const optedOut = new Set(rows.filter((r) => !r.optedIn).map((r) => r.userId));
    return userIds.filter((id) => !optedOut.has(id));
  }

  private async deliver(organizationId: string, userIds: string[], input: NotifyInput): Promise<void> {
    const members = await this.activeMembers(organizationId, [...new Set(userIds)]);
    const recipients = await this.optedIn(members, input.type);
    if (recipients.length === 0) return;
    const insert = this.db.insert(notifications).values(recipients.map((userId) => ({ organizationId, userId, type: input.type, title: input.title, body: input.body, link: input.link, metadata: input.metadata ?? {}, groupKey: input.groupKey ?? null })));
    if (!input.groupKey) {
      await insert;
      return;
    }
    await insert.onConflictDoUpdate({
      target: [notifications.userId, notifications.groupKey],
      targetWhere: sql`${notifications.groupKey} is not null and ${notifications.archivedAt} is null`,
      set: {
        title: sql`excluded.title`,
        body: input.regroupBody ? sql`replace(${input.regroupBody}, '{count}', (${notifications.eventCount} + 1)::text)` : sql`excluded.body`,
        link: sql`excluded.link`,
        metadata: sql`excluded.metadata`,
        eventCount: sql`${notifications.eventCount} + 1`,
        // It happened again: it is new again, even if the previous one had been read.
        readAt: null,
        updatedAt: sql`now()`,
      },
    });
  }

  /** Single known recipient — e.g. a campaign's creator. */
  async notifyUser(organizationId: string, userId: string, input: NotifyInput) {
    await this.deliver(organizationId, [userId], input);
  }

  /** Several known recipients at once (e.g. the owners of an organisation for a security alert). Preferences apply. */
  async notifyUsers(organizationId: string, userIds: string[], input: NotifyInput) {
    await this.deliver(organizationId, userIds, input);
  }

  /** One notification per active member who currently holds `permissionKey` — checked with effectivePermissions(), the same rule
   * PermissionsGuard enforces, so the recipients can never drift from who can act. `alsoUserIds`: people to add whatever their permissions
   * (a campaign's creator), still only if they are active members. */
  async notifyUsersWithPermission(organizationId: string, permissionKey: string, input: NotifyInput, options: { alsoUserIds?: string[] } = {}) {
    const { eligibleIds, activeIds } = await this.membersWithPermission(organizationId, permissionKey);
    const extra = (options.alsoUserIds ?? []).filter((id) => activeIds.has(id));
    await this.deliver(organizationId, [...eligibleIds, ...extra], input);
  }

  /** The active members who hold `permissionKey`, by the very rule PermissionsGuard applies (so recipients never drift from who can act). */
  private async membersWithPermission(organizationId: string, permissionKey: string) {
    const members = await this.db
      .select({
        userId: organizationMembers.userId,
        role: organizationMembers.role,
        grants: organizationMembers.permissionGrants,
        revokes: organizationMembers.permissionRevokes,
        customRoleId: organizationMembers.customRoleId,
        customRolePermissions: customRoles.permissions,
      })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true)));
    const eligibleIds = members
      .filter((m) => effectivePermissions(m.role as Role, m.grants as string[], m.revokes as string[], m.customRoleId ? (m.customRolePermissions as string[]) : undefined).includes(permissionKey))
      .map((m) => m.userId);
    return { eligibleIds, activeIds: new Set(members.map((m) => m.userId)) };
  }

  /** The e-mail addresses of the people who hold `permissionKey` in the organisation (for the e-mails the platform sends about the subscription). */
  async emailsForPermission(organizationId: string, permissionKey: string): Promise<string[]> {
    const { eligibleIds } = await this.membersWithPermission(organizationId, permissionKey);
    if (eligibleIds.length === 0) return [];
    const rows = await this.db.select({ email: users.email }).from(users).where(inArray(users.id, eligibleIds));
    return [...new Set(rows.map((r) => r.email).filter((e): e is string => Boolean(e)))];
  }

  /* ─── Reading ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

  private scope(organizationId: string, userId: string) {
    return and(eq(notifications.organizationId, organizationId), eq(notifications.userId, userId));
  }

  /**
   * One page of the inbox, and what the page around it needs to be honest: how many there are in each status and of each type, counted in
   * the database (never from the rows loaded). `counts` follow the type and the search (not the status), so that the three tabs always add up
   * for what is being looked at; `totals` ignore both (they are what "mark all as read" and "archive the read" really act on); `types` follow
   * the status and the search (not the type), so that each type says how much it would show.
   */
  async list(organizationId: string, userId: string, options: { page?: number; limit?: number; filter?: ListFilter; type?: NotificationType; q?: string } = {}) {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, options.limit ?? DEFAULT_PAGE_SIZE));
    const filter = options.filter ?? 'open';
    const scope = this.scope(organizationId, userId);
    const pattern = containsPattern(options.q);
    const search = pattern ? or(ilike(notifications.title, pattern), ilike(notifications.body, pattern)) : undefined;
    const typeIs = options.type ? eq(notifications.type, options.type) : undefined;
    const statusOf = (f: ListFilter) => (f === 'archived' ? isNotNull(notifications.archivedAt) : f === 'unread' ? and(isNull(notifications.archivedAt), isNull(notifications.readAt)) : isNull(notifications.archivedAt));
    const where = and(scope, statusOf(filter), typeIs, search);
    const buckets = {
      open: sql<number>`count(*) filter (where ${notifications.archivedAt} is null)`,
      unread: sql<number>`count(*) filter (where ${notifications.archivedAt} is null and ${notifications.readAt} is null)`,
      archived: sql<number>`count(*) filter (where ${notifications.archivedAt} is not null)`,
    };

    const [rows, [filtered], [overall], byType] = await Promise.all([
      this.db
        .select({ ...COLUMNS, total: sql<number>`count(*) over()` })
        .from(notifications)
        .where(where)
        .orderBy(desc(notifications.updatedAt), desc(notifications.id))
        .limit(limit)
        .offset((page - 1) * limit),
      this.db.select(buckets).from(notifications).where(and(scope, typeIs, search)),
      this.db.select(buckets).from(notifications).where(scope),
      this.db.select({ type: notifications.type, count: count() }).from(notifications).where(and(scope, statusOf(filter), search)).groupBy(notifications.type),
    ]);
    // A page beyond the last one has no row to carry the total.
    const total = rows.length > 0 ? Number(rows[0].total) : page > 1 ? Number((await this.db.select({ value: count() }).from(notifications).where(where))[0]?.value ?? 0) : 0;
    const asCounts = (row: { open: number; unread: number; archived: number } | undefined) => ({ open: Number(row?.open ?? 0), unread: Number(row?.unread ?? 0), archived: Number(row?.archived ?? 0) });
    return {
      items: rows.map(({ total: _total, ...row }) => present(row as Row)),
      total,
      counts: asCounts(filtered),
      totals: asCounts(overall),
      types: byType.map((r) => ({ type: r.type, count: Number(r.count) })).sort((x, y) => y.count - x.count || x.type.localeCompare(y.type)),
    };
  }

  /** The bell's panel in one request: what needs handling (critical first, then the most recent actions; read or not), then the latest information. */
  async panel(organizationId: string, userId: string) {
    const open = and(this.scope(organizationId, userId), isNull(notifications.archivedAt));
    const [todo, recent, [totals]] = await Promise.all([
      this.db.select(COLUMNS).from(notifications).where(and(open, inArray(notifications.type, TODO_TYPES))).orderBy(sql`case when ${inArray(notifications.type, CRITICAL_TYPES)} then 0 else 1 end`, desc(notifications.updatedAt)).limit(PANEL_TODO),
      this.db.select(COLUMNS).from(notifications).where(and(open, inArray(notifications.type, INFO_TYPES))).orderBy(desc(notifications.updatedAt)).limit(PANEL_RECENT),
      this.db
        .select({
          todo: sql<number>`count(*) filter (where ${inArray(notifications.type, TODO_TYPES)})`,
          recent: sql<number>`count(*) filter (where ${inArray(notifications.type, INFO_TYPES)})`,
        })
        .from(notifications)
        .where(open),
    ]);
    return { todo: todo.map((r) => present(r as Row)), recent: recent.map((r) => present(r as Row)), todoTotal: Number(totals?.todo ?? 0), recentTotal: Number(totals?.recent ?? 0) };
  }

  /** The badge: what is unread here, how much of it is critical, and what is waiting in the person's other organisations. */
  async unreadCount(organizationId: string, userId: string) {
    const unread = and(isNull(notifications.readAt), isNull(notifications.archivedAt));
    const [[here], others] = await Promise.all([
      this.db
        .select({ count: count(), critical: sql<number>`count(*) filter (where ${inArray(notifications.type, CRITICAL_TYPES)})` })
        .from(notifications)
        .where(and(this.scope(organizationId, userId), unread)),
      // Only organisations the person still belongs to: a removed membership must not keep announcing what it holds.
      this.db
        .select({ organizationId: notifications.organizationId, name: organizations.name, count: count() })
        .from(notifications)
        .innerJoin(organizationMembers, and(eq(organizationMembers.organizationId, notifications.organizationId), eq(organizationMembers.userId, notifications.userId), eq(organizationMembers.status, 'ACTIVE')))
        .innerJoin(organizations, eq(organizations.id, notifications.organizationId))
        .where(and(eq(notifications.userId, userId), ne(notifications.organizationId, organizationId), unread))
        .groupBy(notifications.organizationId, organizations.name)
        .orderBy(desc(count()))
        .limit(5),
    ]);
    return { count: Number(here?.count ?? 0), critical: Number(here?.critical ?? 0), others: others.map((o) => ({ organizationId: o.organizationId, name: o.name, count: Number(o.count) })) };
  }

  /* ─── Handling ────────────────────────────────────────────────────────────────────────────────────────────────────── */

  /** One of the person's own notifications, changed; "not found" for anything else — another person's, another organisation's or none — without telling which. */
  private async change(organizationId: string, userId: string, id: string, set: Partial<typeof notifications.$inferInsert> | Record<string, SQL | null>) {
    const [row] = await this.db
      .update(notifications)
      .set(set as never)
      .where(and(eq(notifications.id, id), this.scope(organizationId, userId)))
      .returning(COLUMNS);
    if (!row) throw new NotFoundException('Notification introuvable.');
    return present(row as Row);
  }

  markRead(organizationId: string, userId: string, id: string) {
    return this.change(organizationId, userId, id, { readAt: sql`coalesce(${notifications.readAt}, now())` });
  }

  markUnread(organizationId: string, userId: string, id: string) {
    return this.change(organizationId, userId, id, { readAt: null });
  }

  /** "Traité": out of the inbox. Handling something is reading it. */
  archive(organizationId: string, userId: string, id: string) {
    return this.change(organizationId, userId, id, { archivedAt: sql`coalesce(${notifications.archivedAt}, now())`, readAt: sql`coalesce(${notifications.readAt}, now())` });
  }

  /** Back in the inbox. It leaves its group: another open notification of the same situation may exist by now. */
  restore(organizationId: string, userId: string, id: string) {
    return this.change(organizationId, userId, id, { archivedAt: null, groupKey: null, updatedAt: sql`now()` });
  }

  async markAllRead(organizationId: string, userId: string) {
    const updated = await this.db
      .update(notifications)
      .set({ readAt: new Date() })
      .where(and(this.scope(organizationId, userId), isNull(notifications.readAt), isNull(notifications.archivedAt)))
      .returning({ id: notifications.id });
    return { updated: updated.length };
  }

  /** Everything already read is taken out of the inbox. What is still unread stays. */
  async archiveRead(organizationId: string, userId: string) {
    const updated = await this.db
      .update(notifications)
      .set({ archivedAt: new Date() })
      .where(and(this.scope(organizationId, userId), isNotNull(notifications.readAt), isNull(notifications.archivedAt)))
      .returning({ id: notifications.id });
    return { updated: updated.length };
  }

  /** Deletes what the retention rules no longer keep (notification-rules.ts#RETENTION); by batches so that a large backlog never holds the table.
   * `organizationId` limits it to one organisation (the scheduled run covers them all). */
  async purge(now = new Date(), options: { organizationId?: string } = {}): Promise<number> {
    const cutoffs = retentionCutoffs(now);
    const noLongerKept = or(
      and(isNotNull(notifications.archivedAt), lt(notifications.archivedAt, cutoffs.archivedBefore)),
      and(isNotNull(notifications.readAt), lt(notifications.readAt, cutoffs.readBefore), inArray(notifications.type, INFO_TYPES)),
      lt(notifications.createdAt, cutoffs.createdBefore),
    );
    const expired = options.organizationId ? and(eq(notifications.organizationId, options.organizationId), noLongerKept) : noLongerKept;
    let deleted = 0;
    for (;;) {
      const batch = await this.db.select({ id: notifications.id }).from(notifications).where(expired).limit(PURGE_BATCH);
      if (batch.length === 0) break;
      await this.db.delete(notifications).where(inArray(notifications.id, batch.map((b) => b.id)));
      deleted += batch.length;
      if (batch.length < PURGE_BATCH) break;
    }
    return deleted;
  }
}
