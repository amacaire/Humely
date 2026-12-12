import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, gt, inArray, isNull, isNotNull, ne, notLike, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { hiddenBy, minGroupSizes } from './risk-privacy-floor';
import { auditLogs, campaigns, customRoles, employees, googleWorkspaceConnections, microsoftConnections, organizationInvitations, organizationMembers, organizationPrivateMeta, organizations, realPhishingReports, riskAggregateSnapshots, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { loadEffectivePermissions } from '../auth/permissions.guard';
import { CURRENT_MODEL } from '../risk/engine/config';
import { MFA_REQUIRED_MESSAGE, loadAccess, mfaBlocks } from './portfolio-access';
import { hasProductAccess } from '../modules/subscription-access';
import { logoPathFromVersion } from '../organizations/branding';
import { computeScheduledDeletionAt } from '../organizations/deletion-schedule';
import { OrganizationsService } from '../organizations/organizations.service';
import { SecurityAlertsService } from '../organizations/security-alerts.service';
import { STATUS_LABEL, type OrganizationStatus } from '../organizations/organization-status';
import { UsersService, type ActingUser } from '../users/users.service';
import { PartnerWebhooksService } from '../partner/partner-webhooks.service';
import {
  FAILED_CAMPAIGN_DAYS, attentionQueue, duplicateNameIds, attentionSignals, filterAndSort, normalizeCommercialStatus, normalizeNote, normalizeTags, paginate, parsePortfolioQuery, portfolioCounters, subscriptionState,
  type OrgStatus, type PortfolioItem, type Role,
} from './portfolio-rules';

/** An account never belongs to more organisations than this (organizations.service.ts) — also the hard bound of the portfolio's in-memory work. */
const SAFETY_LIMIT = 1000;
const DAY = 24 * 60 * 60 * 1000;
const manages = (role: string) => role === 'OWNER' || role === 'ADMIN';

type Authority = { role: Role; organization: typeof organizations.$inferSelect; mfaBlocked: boolean };

/**
 * The reseller's portfolio: every organisation the account belongs to, with what a person managing several clients needs at a glance, and a
 * summary of one client that does NOT require entering it.
 *
 * Isolation, in one rule: **everything here starts from the caller's own ACTIVE memberships.** An id the client sends is only ever looked up
 * among them (a stranger's id is a 404), and each piece of information is gated by the caller's EFFECTIVE permissions in THAT organisation —
 * the same ones a request made from inside it would face. Commercial facts and "needs attention" signals are told to OWNER and ADMIN only.
 */
@Injectable()
export class PortfolioService {
  constructor(
    private readonly database: DatabaseService,
    private readonly organizationsService: OrganizationsService,
    private readonly usersService: UsersService,
    private readonly audit: AuditService,
    private readonly alerts: SecurityAlertsService,
    private readonly webhooks: PartnerWebhooksService,
  ) {}

  // ── The list ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  async list(userId: string, rawQuery: Record<string, string | undefined>) {
    const query = parsePortfolioQuery(rawQuery);
    const all = await this.items(userId);
    const homonyms = duplicateNameIds(all);
    for (const item of all) item.homonym = homonyms.has(item.id);
    const filtered = filterAndSort(all, query);
    const page = paginate(filtered, query.page, query.pageSize);
    // The tags the person already uses, for the filter — from the whole portfolio, not the current view.
    const tags = [...new Set(all.flatMap((i) => i.tags))].sort((a, b) => a.localeCompare(b, 'fr', { sensitivity: 'base' }));
    return { items: page.items, page: page.page, pages: page.pages, total: page.total, pageSize: query.pageSize, counters: portfolioCounters(all), queue: attentionQueue(all), tags };
  }

  /** The ids of every client matching the filters (the whole result, not one page): "select all N results" for a grouped action. */
  async ids(userId: string, rawQuery: Record<string, string | undefined>) {
    const query = parsePortfolioQuery(rawQuery);
    const filtered = filterAndSort(await this.items(userId), query);
    return { ids: filtered.map((i) => i.id), total: filtered.length };
  }

  /** Every organisation of the account, as portfolio items. Bounded work: a handful of set-based queries, none per organisation. */
  async items(userId: string, now: Date = new Date()): Promise<PortfolioItem[]> {
    const rows = await this.database.client
      .select({
        id: organizations.id, name: organizations.name, logoVersion: organizations.logoVersion, status: organizations.status, createdAt: organizations.createdAt,
        trialEndsAt: organizations.trialEndsAt, subscriptionStatus: organizations.subscriptionStatus, subscriptionPlan: organizations.subscriptionPlan, subscriptionBilling: organizations.subscriptionBilling,
        subscriptionCurrentPeriodEnd: organizations.subscriptionCurrentPeriodEnd, deletionRequestedAt: organizations.deletionRequestedAt,
        role: organizationMembers.role, customRoleName: customRoles.name, lastAccessedAt: organizationMembers.lastAccessedAt,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')))
      .orderBy(organizations.createdAt)
      .limit(SAFETY_LIMIT);
    if (rows.length === 0) return [];

    const ids = rows.map((r) => r.id);
    // Rights read with the client's MFA policy applied (loadAccess): a client that requires MFA tells an account without it nothing but its name.
    const { byId: access } = await loadAccess(this.database, userId);
    const blocked = (id: string) => access.get(id)?.mfaBlocked ?? true;
    const managed = rows.filter((r) => manages(r.role) && !blocked(r.id)).map((r) => r.id);
    const cutoff = new Date(now.getTime() - FAILED_CAMPAIGN_DAYS * DAY);
    const none = Promise.resolve([] as Array<{ organizationId: string; value: number }>);
    const count = sql<number>`count(*)::int`;

    const [members, meta, employeeCounts, failed, directory, googleDirectory, reports, activity] = await Promise.all([
      this.database.client.select({ organizationId: organizationMembers.organizationId, value: count }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
        .where(and(inArray(organizationMembers.organizationId, ids), eq(organizationMembers.status, 'ACTIVE'), eq(users.isActive, true))).groupBy(organizationMembers.organizationId),
      this.database.client.select({ organizationId: organizationPrivateMeta.organizationId, tags: organizationPrivateMeta.tags, commercialStatus: organizationPrivateMeta.commercialStatus, favorite: organizationPrivateMeta.favorite }).from(organizationPrivateMeta)
        .where(and(eq(organizationPrivateMeta.userId, userId), inArray(organizationPrivateMeta.organizationId, ids))),
      // Facts about a client's operations: only for the clients the person manages.
      managed.length ? this.database.client.select({ organizationId: employees.organizationId, value: count }).from(employees)
        .where(and(inArray(employees.organizationId, managed), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt))).groupBy(employees.organizationId) : none,
      managed.length ? this.database.client.select({ organizationId: campaigns.organizationId, value: count }).from(campaigns)
        .where(and(inArray(campaigns.organizationId, managed), eq(campaigns.status, 'FAILED'), gt(campaigns.updatedAt, cutoff))).groupBy(campaigns.organizationId) : none,
      managed.length ? this.database.client.select({ organizationId: microsoftConnections.organizationId, value: count }).from(microsoftConnections)
        .where(and(inArray(microsoftConnections.organizationId, managed), eq(microsoftConnections.status, 'ACTIVE'), isNotNull(microsoftConnections.lastSyncErrorCode))).groupBy(microsoftConnections.organizationId) : none,
      // Google Workspace directories too: a failing sync or an authorisation to renew is the same signal for the reseller.
      managed.length ? this.database.client.select({ organizationId: googleWorkspaceConnections.organizationId, value: count }).from(googleWorkspaceConnections)
        .where(and(inArray(googleWorkspaceConnections.organizationId, managed), eq(googleWorkspaceConnections.status, 'ACTIVE'), or(isNotNull(googleWorkspaceConnections.lastSyncErrorCode), ne(googleWorkspaceConnections.authStatus, 'OK')))).groupBy(googleWorkspaceConnections.organizationId) : none,
      managed.length ? this.database.client.select({ organizationId: realPhishingReports.organizationId, value: count }).from(realPhishingReports)
        .where(and(inArray(realPhishingReports.organizationId, managed), eq(realPhishingReports.verdict, 'PENDING'))).groupBy(realPhishingReports.organizationId) as unknown as Promise<Array<{ organizationId: string; value: number }>> : none,
      managed.length ? this.database.client.select({ organizationId: auditLogs.organizationId, last: sql<Date | null>`max(${auditLogs.createdAt})` }).from(auditLogs)
        .where(and(inArray(auditLogs.organizationId, managed), notLike(auditLogs.actorEmail, 'system@%'))).groupBy(auditLogs.organizationId) : Promise.resolve([] as Array<{ organizationId: string | null; last: Date | null }>),
    ]);

    // Risk: the latest organisation-level snapshot of each client the caller may read the risk of, one query — hidden by the client's own threshold like the report.
    const riskIds = rows.filter((r) => r.status === 'ACTIVE' && access.get(r.id)?.permissions.has('risk.view')).map((r) => r.id);
    const snapshots = riskIds.length === 0 ? [] : await this.database.client
      .selectDistinctOn([riskAggregateSnapshots.organizationId], { organizationId: riskAggregateSnapshots.organizationId, score: riskAggregateSnapshots.score, riskLevel: riskAggregateSnapshots.riskLevel, trend: riskAggregateSnapshots.trend, change30d: riskAggregateSnapshots.change30d, suppressed: riskAggregateSnapshots.suppressed, userCount: riskAggregateSnapshots.userCount, measuredCount: riskAggregateSnapshots.measuredCount, calculatedOn: riskAggregateSnapshots.calculatedOn })
      .from(riskAggregateSnapshots)
      .where(and(inArray(riskAggregateSnapshots.organizationId, riskIds), eq(riskAggregateSnapshots.calculationVersion, CURRENT_MODEL.version), isNull(riskAggregateSnapshots.groupId)))
      .orderBy(riskAggregateSnapshots.organizationId, desc(riskAggregateSnapshots.calculatedOn));
    const floors = await minGroupSizes(this.database, snapshots.map((x) => x.organizationId));
    const riskOf = new Map(snapshots.filter((x) => !x.suppressed && !hiddenBy(x, floors.get(x.organizationId)) && x.score !== null).map((x) => [x.organizationId, { score: x.score as number, level: x.riskLevel ?? null, trend: x.trend ?? null, change30d: x.change30d ?? null, calculatedOn: String(x.calculatedOn) }]));

    const tally = (list: Array<{ organizationId: string | null; value: number }>) => new Map(list.map((r) => [r.organizationId as string, Number(r.value)]));
    const memberCount = tally(members);
    const employeeCount = tally(employeeCounts);
    const failedCount = tally(failed);
    const directoryCount = tally([...directory, ...googleDirectory].reduce<Array<{ organizationId: string; value: number }>>((all, row) => {
      const same = all.find((r) => r.organizationId === row.organizationId);
      if (same) same.value = Number(same.value) + Number(row.value);
      else all.push({ organizationId: row.organizationId as string, value: Number(row.value) });
      return all;
    }, []));
    const reportCount = tally(reports);
    const lastActivity = new Map(activity.map((r) => [r.organizationId as string, r.last ? new Date(r.last) : null]));
    const tagsOf = new Map(meta.map((m) => [m.organizationId, normalizeTags(m.tags)]));
    const metaOf = new Map(meta.map((m) => [m.organizationId, m]));

    return rows.map((row): PortfolioItem => {
      const role = row.role as Role;
      const status = row.status as OrgStatus;
      const isManager = manages(role) && !blocked(row.id);
      const state = subscriptionState({ subscriptionStatus: row.subscriptionStatus, trialEndsAt: row.trialEndsAt, now });
      const last = isManager ? lastActivity.get(row.id) ?? null : null;
      return {
        id: row.id,
        name: row.name,
        role,
        customRoleName: row.customRoleName ?? null,
        logoUrl: logoPathFromVersion(row.id, row.logoVersion),
        memberCount: memberCount.get(row.id) ?? 0,
        createdAt: row.createdAt.toISOString(),
        status,
        subscription: isManager ? { state, status: row.subscriptionStatus, plan: row.subscriptionPlan, billing: row.subscriptionBilling, trialEndsAt: row.trialEndsAt ? row.trialEndsAt.toISOString() : null, currentPeriodEnd: row.subscriptionCurrentPeriodEnd ? row.subscriptionCurrentPeriodEnd.toISOString() : null } : null,
        productAccess: hasProductAccess({ trialEndsAt: row.trialEndsAt, subscriptionStatus: row.subscriptionStatus }, now),
        deletionScheduledAt: isManager && row.deletionRequestedAt ? computeScheduledDeletionAt(row.deletionRequestedAt).toISOString() : null,
        employeeCount: isManager ? employeeCount.get(row.id) ?? 0 : null,
        lastActivityAt: last ? last.toISOString() : null,
        risk: riskOf.get(row.id) ?? null,
        attention: isManager
          ? attentionSignals({ status, deletionRequested: Boolean(row.deletionRequestedAt), subscription: state, trialEndsAt: row.trialEndsAt, failedCampaigns: failedCount.get(row.id) ?? 0, directoryErrors: directoryCount.get(row.id) ?? 0, pendingReports: reportCount.get(row.id) ?? 0, employeeCount: employeeCount.get(row.id) ?? 0, lastActivityAt: last, createdAt: row.createdAt, riskTrend: riskOf.get(row.id)?.trend ?? null, riskChange30d: riskOf.get(row.id)?.change30d ?? null, now })
          : [],
        tags: tagsOf.get(row.id) ?? [],
        commercialStatus: normalizeCommercialStatus(metaOf.get(row.id)?.commercialStatus),
        favorite: metaOf.get(row.id)?.favorite ?? false,
        lastAccessedAt: row.lastAccessedAt ? row.lastAccessedAt.toISOString() : null,
        mfaRequired: blocked(row.id),
      };
    });
  }

  // ── One client, without entering it ──────────────────────────────────────────────────────────────────────────────────────────────

  /** The caller's membership in THIS organisation — or a 404 (a stranger's id is never told apart from an unknown one). */
  private async authority(userId: string, organizationId: string): Promise<Authority> {
    const [row] = await this.database.client
      .select({ role: organizationMembers.role, organization: organizations, mfaEnabled: users.mfaEnabled })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (!row) throw new NotFoundException('Organisation introuvable.');
    return { role: row.role as Role, organization: row.organization, mfaBlocked: mfaBlocks(row.organization.requireMfa, row.mfaEnabled) };
  }

  /** A summary of one client. Each section is present only when the caller's permissions IN THAT ORGANISATION allow it (null otherwise). */
  async detail(userId: string, organizationId: string, now: Date = new Date()) {
    const { role, organization, mfaBlocked } = await this.authority(userId, organizationId);
    // Without the MFA the client requires, no right there: only its name, status and the caller's own private note are told.
    const permissions = new Set(mfaBlocked ? [] : await loadEffectivePermissions(this.database, userId, organizationId));
    const can = (key: string) => permissions.has(key);
    const isManager = manages(role) && !mfaBlocked;
    const item = (await this.items(userId, now)).find((i) => i.id === organizationId);
    const db = this.database.client;

    const [meta] = await db.select({ note: organizationPrivateMeta.note, tags: organizationPrivateMeta.tags, commercialStatus: organizationPrivateMeta.commercialStatus, favorite: organizationPrivateMeta.favorite }).from(organizationPrivateMeta).where(and(eq(organizationPrivateMeta.userId, userId), eq(organizationPrivateMeta.organizationId, organizationId)));

    const [risk] = can('risk.view')
      ? await db.select({ score: riskAggregateSnapshots.score, riskLevel: riskAggregateSnapshots.riskLevel, trend: riskAggregateSnapshots.trend, dataState: riskAggregateSnapshots.dataState, suppressed: riskAggregateSnapshots.suppressed, measuredCount: riskAggregateSnapshots.measuredCount, calculatedOn: riskAggregateSnapshots.calculatedOn })
        .from(riskAggregateSnapshots).where(and(eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, CURRENT_MODEL.version), isNull(riskAggregateSnapshots.groupId))).orderBy(desc(riskAggregateSnapshots.calculatedOn)).limit(1)
      : [];

    const recentCampaigns = can('campaigns.view')
      ? (await db.select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, createdAt: campaigns.createdAt }).from(campaigns).where(eq(campaigns.organizationId, organizationId)).orderBy(desc(campaigns.createdAt)).limit(5)).map((c) => ({ ...c, createdAt: c.createdAt.toISOString() }))
      : null;

    let team: Array<{ id: string; name: string; email: string; role: Role; customRoleName: string | null; isYou: boolean }> | null = null;
    let pendingInvitations: number | null = null;
    if (can('users.view')) {
      const members = await this.usersService.list(organizationId);
      const roleNames = new Map((await db.select({ id: customRoles.id, name: customRoles.name }).from(customRoles).where(eq(customRoles.organizationId, organizationId))).map((r) => [r.id, r.name]));
      team = members.map((m) => ({ id: m.id, name: m.name, email: m.email, role: m.role, customRoleName: m.customRoleId ? roleNames.get(m.customRoleId) ?? null : null, isYou: m.id === userId }));
      const [pending] = await db.select({ value: sql<number>`count(*)::int` }).from(organizationInvitations)
        .where(and(eq(organizationInvitations.organizationId, organizationId), isNull(organizationInvitations.acceptedAt), isNull(organizationInvitations.revokedAt), gt(organizationInvitations.expiresAt, now)));
      pendingInvitations = Number(pending?.value ?? 0);
    }

    const activity = can('administration.audit.view')
      ? (await db.select({ action: auditLogs.action, actorEmail: auditLogs.actorEmail, createdAt: auditLogs.createdAt }).from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), notLike(auditLogs.actorEmail, 'system@%'))).orderBy(desc(auditLogs.createdAt)).limit(8)).map((a) => ({ ...a, createdAt: a.createdAt.toISOString() }))
      : null;

    return {
      id: organization.id,
      name: organization.name,
      status: organization.status as OrgStatus,
      createdAt: organization.createdAt.toISOString(),
      country: mfaBlocked ? null : organization.country,
      timezone: mfaBlocked ? null : organization.timezone,
      logoUrl: logoPathFromVersion(organization.id, organization.logoVersion),
      role,
      customRoleName: item?.customRoleName ?? null,
      memberCount: item?.memberCount ?? 0,
      // Managers only: where it stands commercially, what needs attention, how many people it holds.
      subscription: isManager ? item?.subscription ?? null : null,
      deletionScheduledAt: isManager ? item?.deletionScheduledAt ?? null : null,
      attention: isManager ? item?.attention ?? [] : [],
      employeeCount: can('employees.view') ? item?.employeeCount ?? (await this.countEmployees(organizationId)) : null,
      risk: risk ? (hiddenBy(risk, (await minGroupSizes(this.database, [organizationId])).get(organizationId)) ? { suppressed: true } : { suppressed: false, score: risk.score, level: risk.riskLevel, trend: risk.trend, dataState: risk.dataState, calculatedOn: risk.calculatedOn }) : null,
      recentCampaigns,
      team,
      pendingInvitations,
      activity,
      private: { note: meta?.note ?? '', tags: meta ? normalizeTags(meta.tags) : [], commercialStatus: normalizeCommercialStatus(meta?.commercialStatus), favorite: meta?.favorite ?? false },
      // What the caller may do here — the interface offers only these, the API re-checks each.
      actions: { changeStatus: role === 'OWNER' && !mfaBlocked, leave: true },
      mfaRequired: mfaBlocked,
    };
  }

  private async countEmployees(organizationId: string): Promise<number> {
    const [row] = await this.database.client.select({ value: sql<number>`count(*)::int` }).from(employees).where(and(eq(employees.organizationId, organizationId), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt)));
    return Number(row?.value ?? 0);
  }

  // ── Private note and tags ────────────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * The person's own note, tags, commercial stage and pin for a client — visible to nobody else (not the client's members, not the other
   * resellers of the same client), kept only while they belong to it. What is not sent is left as it is.
   */
  async savePrivate(userId: string, organizationId: string, input: { note?: string; tags?: string[]; commercialStatus?: string | null; favorite?: boolean }) {
    await this.authority(userId, organizationId);
    const [current] = await this.database.client.select({ note: organizationPrivateMeta.note, tags: organizationPrivateMeta.tags, commercialStatus: organizationPrivateMeta.commercialStatus, favorite: organizationPrivateMeta.favorite })
      .from(organizationPrivateMeta).where(and(eq(organizationPrivateMeta.userId, userId), eq(organizationPrivateMeta.organizationId, organizationId)));
    const note = input.note !== undefined ? normalizeNote(input.note) : current?.note ?? '';
    const tags = input.tags !== undefined ? normalizeTags(input.tags) : current ? normalizeTags(current.tags) : [];
    // `null` clears the stage; an unknown value is read as "none" (the field never rejects a save).
    const commercialStatus = input.commercialStatus !== undefined ? normalizeCommercialStatus(input.commercialStatus) : normalizeCommercialStatus(current?.commercialStatus);
    const favorite = input.favorite !== undefined ? input.favorite : current?.favorite ?? false;
    await this.database.client
      .insert(organizationPrivateMeta)
      .values({ userId, organizationId, note, tags, commercialStatus, favorite, updatedAt: new Date() })
      .onConflictDoUpdate({ target: [organizationPrivateMeta.userId, organizationPrivateMeta.organizationId], set: { note, tags, commercialStatus, favorite, updatedAt: new Date() } });
    return { note, tags, commercialStatus, favorite };
  }

  // ── The command palette ──────────────────────────────────────────────────────────────────────────────────────────────────────────

  /**
   * What the palette (Ctrl+K) needs, light on purpose — it opens on every keystroke of a shortcut: the pinned clients, the recent ones (by the
   * last time THIS account entered them) and the matches for what is typed. No signals, no counts: only the account's own memberships and its own pins.
   */
  async quick(userId: string, rawSearch: string | undefined) {
    const search = (rawSearch ?? '').trim().slice(0, 100);
    const rows = await this.database.client
      .select({ id: organizations.id, name: organizations.name, logoVersion: organizations.logoVersion, status: organizations.status, role: organizationMembers.role, lastAccessedAt: organizationMembers.lastAccessedAt, favorite: organizationPrivateMeta.favorite })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(organizationPrivateMeta, and(eq(organizationPrivateMeta.organizationId, organizationMembers.organizationId), eq(organizationPrivateMeta.userId, organizationMembers.userId)))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'), ne(organizations.status, 'ARCHIVED')))
      .orderBy(asc(organizations.name))
      .limit(SAFETY_LIMIT);
    const toItem = (r: (typeof rows)[number]) => ({ id: r.id, name: r.name, logoUrl: logoPathFromVersion(r.id, r.logoVersion), status: r.status as OrgStatus, role: r.role as Role, favorite: r.favorite ?? false, lastAccessedAt: r.lastAccessedAt ? r.lastAccessedAt.toISOString() : null });
    const norm = (v: string) => v.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    return {
      total: rows.length,
      favorites: rows.filter((r) => r.favorite).slice(0, 8).map(toItem),
      recent: rows.filter((r) => r.lastAccessedAt).sort((a, b) => b.lastAccessedAt!.getTime() - a.lastAccessedAt!.getTime()).slice(0, 5).map(toItem),
      results: search ? rows.filter((r) => norm(r.name).includes(norm(search))).slice(0, 8).map(toItem) : [],
    };
  }

  // ── Lifecycle ────────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  /** Suspends, archives or reactivates a client. Its OWNER only, the role read afresh from the membership row (never the token's claim). */
  async changeStatus(userId: string, actorEmail: string, organizationId: string, status: OrganizationStatus) {
    const { role, mfaBlocked } = await this.authority(userId, organizationId);
    if (role !== 'OWNER') throw new ForbiddenException('Seul le propriétaire peut suspendre, archiver ou réactiver l’organisation.');
    if (mfaBlocked) throw new ForbiddenException({ code: 'MFA_SETUP_REQUIRED', message: MFA_REQUIRED_MESSAGE });
    const { changed, from } = await this.organizationsService.setStatus(organizationId, status);
    if (changed) {
      await this.audit.record({ organizationId, actorEmail, action: 'ORGANIZATION_STATUS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { from, to: status } });
      await this.webhooks.emit(userId, 'organization.status_changed', { organizationId, from, to: status });
      // The other owners learn it at once: switching a client off (or back on) is not something to find out by its effects.
      await this.alerts.alert(organizationId, {
        audience: 'OWNERS', exceptUserId: userId, type: 'SECURITY_POLICY_CHANGED', actorEmail, link: '/settings/organization/general',
        title: status === 'ACTIVE' ? 'Organisation réactivée' : status === 'SUSPENDED' ? 'Organisation suspendue' : 'Organisation archivée',
        lines: [status === 'ACTIVE' ? 'Les simulations, formations et envois reprennent.' : `L’organisation est passée à « ${STATUS_LABEL[status]} » : les simulations, formations et envois sont à l’arrêt. Aucune donnée n’est supprimée et elle peut être réactivée à tout moment.`],
      });
    }
    return { status, changed };
  }

  /** The caller leaves a client (UsersService.leave). The organisation the session is currently in cannot be left from here: the session would point at it. */
  async leave(actor: ActingUser, organizationId: string, currentOrganizationId: string | null | undefined) {
    if (organizationId === currentOrganizationId) throw new ForbiddenException('Ouvrez d’abord une autre organisation, puis quittez celle-ci depuis le portefeuille.');
    await this.authority(actor.sub, organizationId);
    return this.usersService.leave(organizationId, actor);
  }
}
