import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { leaderboardCachePrefix } from '../gamification/gamification.service';
import { sanitizeTrainingSettings } from '../training/engine/settings';
import { CourseLearningService } from '../training/course-learning.service';
import {
  campaignRecipients,
  campaigns,
  employeeGroups,
  employees,
  groups,
  importJobs,
  learningEvents,
  learningSessions,
  challengeProgress,
  employeeBadges,
  gamificationActivityEvents,
  gamificationProfiles,
  gamificationXpEvents,
  leagueSeasonResults,
  employeeExposureChecks,
  organizations,
  riskInterventions,
  riskSnapshots,
  trainingAssignments,
  trainingModules,
  auditLogs,
  awarenessProgramAudience,
  microsoftSyncJobs,
  notifications,
  realPhishingReports,
  leagueRecapEmails,
  employeePortalLinks,
} from '../db/schema';
import { csvCell, detectDelimiter, parseCsv } from '../common/csv';
import { generateSecureToken, hashToken } from '../common/tokens';
import { removeStoredAvatar } from './avatar-storage';
import { GroupsService } from '../groups/groups.service';
import { EmployeeHistoryService, type HistoryEntry } from './history/employee-history.service';
import { diffFields, diffGroups, type HistoryChanges } from './history/employee-history-rules';
import { normalizeDepartment } from '../groups/department-rules';
import { MAX_EMAIL_LENGTH, MAX_NAME_LENGTH } from './dto';

/** Postgres unique violation, whether the driver error is surfaced directly or wrapped by Drizzle. */
const isUniqueViolation = (error: unknown) =>
  (error as { code?: string })?.code === '23505' || (error as { cause?: { code?: string } })?.cause?.code === '23505';

export type EmployeeCreateInput = {
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  department?: string | null;
  groupIds?: string[];
  /** Who did it, for the person's history. */
  actorEmail?: string;
};

const MAX_IMPORT_ROWS = 2000;
const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 25;

export type EmployeeListOptions = {
  search?: string;
  /** 'ARCHIVED': deleted (archived) people instead of the current ones — never erased (GDPR) ones, which are gone for good. */
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  groupId?: string;
  ids?: string[];
  page?: number;
  limit?: number;
  /** 'name' (default: last name, first name) | 'recent' (newest first) | 'email'. */
  sort?: 'name' | 'recent' | 'email';
  /** Group-scoped access (docs/audits/permissions-audit.md §J action #17) — `undefined`/`null` is
   * unrestricted; an array (possibly empty) is the exact employee-id allowlist, intersected with
   * any other filter already in play (e.g. `ids`), never replacing it. Resolve via
   * `employee-scope.ts#loadScopedEmployeeIds` at the controller, never computed here. */
  scopedIds?: string[] | null;
};

/** `inArray(col, [])` would match nothing in a way that's easy to get backwards — this sentinel
 * (an id that can never exist) makes "scoped/filtered to an empty set" explicit and unambiguous,
 * the same trick `buildListWhere`'s own `groupId` branch already uses below. */
const NONE_SENTINEL = '00000000-0000-0000-0000-000000000000';
/** An erased person (GDPR) keeps an anonymised row for the statistics; it is not "archived" and can never be restored. */
const ERASED_EMAIL_SUFFIX = '@deleted.invalid';
const NOT_ERASED = sql`${employees.email} not like ${`%${ERASED_EMAIL_SUFFIX}`}`;

@Injectable()
export class EmployeesService {
  private readonly logger = new Logger(EmployeesService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
    private readonly courseLearning: CourseLearningService,
    private readonly groups: GroupsService,
    private readonly history: EmployeeHistoryService,
  ) {}

  /** Group ids → names, for the history (names are kept as they are now). */
  private async groupNames(organizationId: string, ids: string[]) {
    if (ids.length === 0) return new Map<string, string>();
    const rows = await this.database.client.select({ id: groups.id, name: groups.name }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, ids)));
    return new Map(rows.map((r) => [r.id, r.name]));
  }

  /** Hand-managed group ids of each person (automatic ones are recorded by GroupsService.refreshDepartmentGroups). */
  private async manualMemberships(organizationId: string, employeeIds: string[]) {
    const byEmployee = new Map<string, string[]>(employeeIds.map((id) => [id, []]));
    if (employeeIds.length === 0) return byEmployee;
    const rows = await this.database.client
      .select({ employeeId: employeeGroups.employeeId, groupId: employeeGroups.groupId })
      .from(employeeGroups)
      .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
      .where(and(inArray(employeeGroups.employeeId, employeeIds), eq(groups.organizationId, organizationId), isNull(groups.departmentRule)));
    for (const row of rows) byEmployee.get(row.employeeId)?.push(row.groupId);
    return byEmployee;
  }

  /** Instant assignment of trainingSettings.mandatoryCourseIds (see /settings/training) to freshly created employees —
   * covers both a single `create()` and an `importCsv()` batch. Never blocks or fails the employee creation itself: a
   * course that was unpublished or removed after being marked mandatory just gets logged and skipped. */
  private async assignMandatoryCourses(organizationId: string, employeeIds: string[]) {
    if (employeeIds.length === 0) return;
    const [org] = await this.database.client.select({ settings: organizations.trainingSettings }).from(organizations).where(eq(organizations.id, organizationId));
    const { mandatoryCourseIds } = sanitizeTrainingSettings(org?.settings).settings;
    for (const trainingId of mandatoryCourseIds) {
      try {
        await this.courseLearning.assign(organizationId, { trainingId, employeeIds });
      } catch (cause) {
        this.logger.warn(`mandatory course ${trainingId} could not be assigned to new employee(s): ${cause instanceof Error ? cause.message : 'unknown'}`);
      }
    }
  }

  private async buildListWhere(organizationId: string, options: EmployeeListOptions) {
    const conditions: SQL[] = [eq(employees.organizationId, organizationId)];
    if (options.status === 'ARCHIVED') {
      conditions.push(isNotNull(employees.deletedAt), NOT_ERASED);
    } else {
      conditions.push(isNull(employees.deletedAt));
      if (options.status) conditions.push(eq(employees.status, options.status));
    }
    if (options.ids !== undefined) {
      if (options.ids.length === 0) return null;
      conditions.push(inArray(employees.id, options.ids));
    }
    if (options.scopedIds !== undefined && options.scopedIds !== null) {
      conditions.push(inArray(employees.id, options.scopedIds.length > 0 ? options.scopedIds : [NONE_SENTINEL]));
    }
    const search = options.search?.trim();
    if (search) {
      const term = `%${search.replace(/[%_]/g, (m) => `\\${m}`)}%`;
      const clause = or(ilike(employees.firstName, term), ilike(employees.lastName, term), ilike(employees.email, term), ilike(employees.department, term));
      if (clause) conditions.push(clause);
    }
    if (options.groupId === 'none') {
      // "Sans groupe": people who belong to no group at all (handy to place newcomers).
      conditions.push(sql`not exists (select 1 from employee_groups eg where eg.employee_id = ${employees.id})`);
    } else if (options.groupId) {
      const members = await this.database.client
        .select({ id: employeeGroups.employeeId })
        .from(employeeGroups)
        .where(eq(employeeGroups.groupId, options.groupId));
      const memberIds = members.map((m) => m.id);
      conditions.push(inArray(employees.id, memberIds.length > 0 ? memberIds : ['00000000-0000-0000-0000-000000000000']));
    }
    return and(...conditions)!;
  }

  /** Powers both the legacy "give me everyone" callers (campaign recipient picker, the org
   * settings GDPR tool) and the paginated Employees page — same query, two shapes. Passing no
   * `page`/`limit` returns every matching row in creation order, exactly the historical contract
   * those callers depend on; passing either switches to a real LIMIT/OFFSET query ordered
   * alphabetically (the natural order for a people directory), which is what makes the page usable
   * at thousands of employees instead of shipping the whole table on every load. */
  async list(organizationId: string, options: EmployeeListOptions = {}) {
    const where = await this.buildListWhere(organizationId, options);
    if (!where) return { items: [], total: 0 };

    const paginated = options.page !== undefined || options.limit !== undefined;
    if (!paginated) {
      const rows = await this.database.client.select().from(employees).where(where).orderBy(employees.createdAt);
      const items = await this.attachGroups(organizationId, rows);
      return { items, total: items.length };
    }

    const page = Math.max(1, options.page ?? 1);
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, options.limit ?? DEFAULT_PAGE_SIZE));
    const [{ value: total }] = await this.database.client.select({ value: count() }).from(employees).where(where);
    const rows = await this.database.client
      .select()
      .from(employees)
      .where(where)
      .orderBy(...(options.sort === 'recent' ? [desc(employees.createdAt), asc(employees.lastName)] : options.sort === 'email' ? [asc(employees.email)] : [asc(employees.lastName), asc(employees.firstName)]))
      .limit(limit)
      .offset((page - 1) * limit);
    const items = await this.attachGroups(organizationId, rows);
    return { items, total: Number(total) };
  }

  /** Ids only, unpaginated — backs "select all N employees matching these filters" in the UI,
   * which needs every id across all pages without paying for attachGroups() on rows the caller
   * will never render. */
  async listIds(organizationId: string, options: Omit<EmployeeListOptions, 'page' | 'limit' | 'ids'>) {
    const where = await this.buildListWhere(organizationId, options);
    if (!where) return [];
    const rows = await this.database.client.select({ id: employees.id }).from(employees).where(where);
    return rows.map((row) => row.id);
  }

  async getStats(organizationId: string, scopedIds: string[] | null = null) {
    const base = and(
      eq(employees.organizationId, organizationId),
      isNull(employees.deletedAt),
      scopedIds !== null ? inArray(employees.id, scopedIds.length > 0 ? scopedIds : [NONE_SENTINEL]) : undefined,
    )!;
    const archivedWhere = and(
      eq(employees.organizationId, organizationId),
      isNotNull(employees.deletedAt),
      NOT_ERASED,
      scopedIds !== null ? inArray(employees.id, scopedIds.length > 0 ? scopedIds : [NONE_SENTINEL]) : undefined,
    )!;
    const [[{ value: total }], [{ value: active }], [{ value: groupCount }], [{ value: archived }]] = await Promise.all([
      this.database.client.select({ value: count() }).from(employees).where(base),
      this.database.client.select({ value: count() }).from(employees).where(and(base, eq(employees.status, 'ACTIVE'))!),
      this.database.client.select({ value: count() }).from(groups).where(eq(groups.organizationId, organizationId)),
      this.database.client.select({ value: count() }).from(employees).where(archivedWhere),
    ]);
    const totalCount = Number(total);
    const activeCount = Number(active);
    return { total: totalCount, active: activeCount, inactive: totalCount - activeCount, groups: Number(groupCount), archived: Number(archived) };
  }

  async get(organizationId: string, id: string, scopedIds: string[] | null = null) {
    // A scoped membership outside this employee's groups gets the exact same 404 a cross-tenant
    // read would — never a 403, which would confirm the row exists at all (same convention as
    // every tenant-isolation check elsewhere in this codebase).
    if (scopedIds !== null && !scopedIds.includes(id)) {
      throw new NotFoundException('Employé introuvable.');
    }
    const [employee] = await this.database.client
      .select()
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));

    if (!employee) {
      throw new NotFoundException('Employé introuvable.');
    }

    const [withGroups] = await this.attachGroups(organizationId, [employee]);
    return withGroups;
  }

  async getHistory(organizationId: string, id: string, scopedIds: string[] | null = null) {
    await this.get(organizationId, id, scopedIds);

    const campaignHistory = await this.database.client
      .select({
        campaignId: campaigns.id,
        campaignName: campaigns.name,
        status: campaignRecipients.status,
        sentAt: campaignRecipients.sentAt,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .where(and(eq(campaignRecipients.employeeId, id), eq(campaigns.organizationId, organizationId)))
      .orderBy(desc(campaigns.createdAt));

    const trainingHistory = await this.database.client
      .select({
        trainingId: trainingModules.id,
        title: trainingModules.title,
        status: trainingAssignments.status,
        score: trainingAssignments.score,
        completedAt: trainingAssignments.completedAt,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(eq(trainingAssignments.employeeId, id), eq(trainingAssignments.organizationId, organizationId)))
      .orderBy(desc(trainingAssignments.createdAt));

    return { campaigns: campaignHistory, trainings: trainingHistory };
  }

  /** Adding an address that belongs to a deleted (archived) person brings that same person back, with
   * their campaign and training history, instead of colliding with them: one address is one person for
   * the whole life of the organisation (the unique index has no deleted_at exclusion on purpose). The
   * Entra import already behaves this way. Erased people never come back — their address is anonymised. */
  async create(input: EmployeeCreateInput) {
    const normalizedEmail = input.email.trim().toLowerCase();
    const existing = await this.findActiveByEmail(input.organizationId, normalizedEmail);

    if (existing) {
      throw new ConflictException('Cet employé existe déjà dans votre organisation.');
    }

    const archived = await this.findArchivedByEmail(input.organizationId, normalizedEmail);
    const [archivedRow] = archived ? await this.database.client.select().from(employees).where(eq(employees.id, archived.id)) : [];
    const groupsBefore = archived ? (await this.manualMemberships(input.organizationId, [archived.id])).get(archived.id) ?? [] : [];
    let row: typeof employees.$inferSelect;
    if (archived) {
      // `deleted_at is not null` in the WHERE: two simultaneous additions of the same archived address restore the person once;
      // the other one finds them already back and gets the usual 409, not a second restoration.
      const restoredRows = await this.database.client
        .update(employees)
        .set({ firstName: input.firstName, lastName: input.lastName, status: 'ACTIVE', deletedAt: null, ...(input.department !== undefined ? { department: normalizeDepartment(input.department) } : {}) })
        .where(and(eq(employees.id, archived.id), eq(employees.organizationId, input.organizationId), isNotNull(employees.deletedAt)))
        .returning();
      if (restoredRows.length === 0) throw new ConflictException('Cet employé existe déjà dans votre organisation.');
      [row] = restoredRows;
    } else {
      try {
        [row] = await this.database.client
          .insert(employees)
          .values({
            organizationId: input.organizationId,
            email: normalizedEmail,
            firstName: input.firstName,
            lastName: input.lastName,
            department: normalizeDepartment(input.department),
          })
          .returning();
      } catch (error) {
        // Two simultaneous additions of the same address: the second one is a duplicate, not a server error.
        if (isUniqueViolation(error)) throw new ConflictException('Cet employé existe déjà dans votre organisation.');
        throw error;
      }
    }

    // A restored person gets exactly the groups asked for now, like a new one.
    if (archived || (input.groupIds && input.groupIds.length > 0)) {
      await this.setGroups(input.organizationId, row.id, input.groupIds ?? []);
    }

    await this.assignMandatoryCourses(input.organizationId, [row.id]);
    const groupsAfter = (await this.manualMemberships(input.organizationId, [row.id])).get(row.id) ?? [];
    await this.history.record([{
      organizationId: input.organizationId, employeeId: row.id, action: archived ? 'RESTORED' : 'CREATED', source: 'USER', actorEmail: input.actorEmail,
      changes: {
        fields: diffFields(archivedRow ?? {}, { firstName: row.firstName, lastName: row.lastName, email: row.email, department: row.department, ...(archived ? { status: row.status } : {}) }),
        ...diffGroups(groupsBefore, groupsAfter, await this.groupNames(input.organizationId, [...groupsBefore, ...groupsAfter])),
      },
    }]);
    // Their department may put them in an automatic group right away.
    await this.groups.refreshDepartmentGroups(input.organizationId);

    const [withGroups] = await this.attachGroups(input.organizationId, [row]);
    return { ...withGroups, restored: Boolean(archived) };
  }

  async update(
    organizationId: string,
    id: string,
    input: { email?: string; firstName?: string; lastName?: string; department?: string | null; status?: 'ACTIVE' | 'INACTIVE'; groupIds?: string[] },
    scopedIds: string[] | null = null,
    actorEmail?: string,
  ) {
    const current = await this.get(organizationId, id, scopedIds);
    const groupsBefore = (await this.manualMemberships(organizationId, [id])).get(id) ?? [];

    const updates: Partial<typeof employees.$inferInsert> = {};
    if (input.firstName !== undefined) updates.firstName = input.firstName;
    if (input.lastName !== undefined) updates.lastName = input.lastName;
    if (input.status !== undefined) updates.status = input.status;
    const newEmail = input.email?.trim().toLowerCase();
    const emailChanged = newEmail !== undefined && newEmail !== current.email;
    if (emailChanged) {
      await this.assertEmailChangeAllowed(organizationId, current, newEmail);
      updates.email = newEmail;
    }
    const newDepartment = input.department !== undefined ? normalizeDepartment(input.department) : undefined;
    const departmentChanged = newDepartment !== undefined && newDepartment !== current.department;
    if (departmentChanged) {
      // Like the address: for a synced person the directory is the source, the next sync would put its value back.
      if (current.externalId) throw new ConflictException("Ce département vient de Microsoft Entra : modifiez-le dans l'annuaire, il sera repris à la prochaine synchronisation.");
      updates.department = newDepartment;
    }

    if (Object.keys(updates).length > 0) {
      try {
        await this.database.client.update(employees).set(updates).where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
        // A status or name change shows at once in the Cyber League (an inactive person leaves every ranking).
        if (input.status !== undefined || input.firstName !== undefined || input.lastName !== undefined) await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
      } catch (error) {
        // The address was taken by someone else between the check and the write.
        if (isUniqueViolation(error)) throw new ConflictException('Cette adresse e-mail est déjà utilisée par un autre employé de votre organisation.');
        throw error;
      }
    }
    // A data-breach lookup was made for the old address: it says nothing about the new one, so it is dropped and redone later.
    if (emailChanged) {
      await this.database.client.delete(employeeExposureChecks).where(and(eq(employeeExposureChecks.employeeId, id), eq(employeeExposureChecks.organizationId, organizationId)));
    }

    if (input.groupIds !== undefined) {
      await this.setGroups(organizationId, id, input.groupIds);
    }
    const groupsAfter = (await this.manualMemberships(organizationId, [id])).get(id) ?? [];
    const changes: HistoryChanges = { fields: diffFields(current, updates), ...diffGroups(groupsBefore, groupsAfter, await this.groupNames(organizationId, [...groupsBefore, ...groupsAfter])) };
    await this.history.record([{ organizationId, employeeId: id, action: 'UPDATED', source: 'USER', actorEmail, changes }]);
    if (departmentChanged) await this.groups.refreshDepartmentGroups(organizationId);

    // `changes` feeds the audit log (see auditDetails); it is not sent to the browser.
    return { employee: await this.get(organizationId, id, scopedIds), changes };
  }

  /** The person's history, newest first (see EmployeeHistoryService). Same visibility as the profile itself. */
  async listHistory(organizationId: string, id: string, scopedIds: string[] | null = null, offset = 0) {
    await this.get(organizationId, id, scopedIds);
    return this.history.list(organizationId, id, offset);
  }

  /** One address is one person: a new address must not belong to anyone else here, deleted people included (adding that
   * address restores them, see create()). A person synced from a directory keeps the directory's address — a sync would overwrite it. */
  private async assertEmailChangeAllowed(organizationId: string, current: { id: string; externalId: string | null }, newEmail: string) {
    if (current.externalId) {
      throw new ConflictException("Cette adresse vient de Microsoft Entra : corrigez-la dans l'annuaire, elle sera reprise à la prochaine synchronisation.");
    }
    const [taken] = await this.database.client
      .select({ id: employees.id, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.email, newEmail)));
    if (taken && taken.id !== current.id) {
      throw new ConflictException(
        taken.deletedAt
          ? "Cette adresse appartient à un employé supprimé. Ajoutez-la depuis la liste pour le restaurer avec son historique."
          : 'Cette adresse e-mail est déjà utilisée par un autre employé de votre organisation.',
      );
    }
  }

  /**
   * Brings archived (deleted) people back, active, with everything they had: history, groups (automatic ones included), department.
   * Only archived people of the organisation (and of the caller's scope) qualify; erased ones never do — any other id is a 404.
   */
  async restore(organizationId: string, ids: string[], scopedIds: string[] | null = null, actorEmail?: string) {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0) throw new BadRequestException('Aucun employé sélectionné.');
    if (scopedIds !== null && wanted.some((id) => !scopedIds.includes(id))) throw new NotFoundException('Un ou plusieurs employés archivés sont introuvables.');
    // Existence is checked apart from "still archived": someone restored a moment ago by a simultaneous request is a 409
    // ("already restored"), not a 404 — only an id that is unknown here, or erased, is "not found".
    const rows = await this.database.client
      .select({ id: employees.id, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.id, wanted), NOT_ERASED));
    if (rows.length !== wanted.length) throw new NotFoundException('Un ou plusieurs employés archivés sont introuvables.');
    if (rows.every((r) => r.deletedAt === null)) throw new ConflictException('Ces employés ont déjà été restaurés.');
    const before = await this.database.client.select({ id: employees.id, status: employees.status }).from(employees).where(inArray(employees.id, wanted));
    // Only people still archived are brought back: a simultaneous restore of the same person counts once (see below).
    const restoredNow = await this.database.client
      .update(employees)
      .set({ deletedAt: null, status: 'ACTIVE' })
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.id, wanted), isNotNull(employees.deletedAt)))
      .returning({ id: employees.id });
    if (restoredNow.length === 0) throw new ConflictException('Ces employés ont déjà été restaurés.');
    const restoredSet = new Set(restoredNow.map((r) => r.id));
    await this.history.record(before.filter((b) => restoredSet.has(b.id)).map((b) => ({ organizationId, employeeId: b.id, action: 'RESTORED' as const, source: 'USER' as const, actorEmail, changes: { fields: diffFields(b, { status: 'ACTIVE' }) } })));
    // Same as a re-added person: mandatory courses they may not have yet (assignment is idempotent).
    await this.assignMandatoryCourses(organizationId, [...restoredSet]);
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { restored: restoredSet.size, restoredIds: [...restoredSet], wereInactive: before.filter((b) => restoredSet.has(b.id) && b.status !== 'ACTIVE').length };
  }

  async softDelete(organizationId: string, id: string, scopedIds: string[] | null = null, actorEmail?: string) {
    const current = await this.get(organizationId, id, scopedIds);
    await this.database.client
      .update(employees)
      .set({ deletedAt: new Date(), status: 'INACTIVE', avatarUrl: null })
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    await removeStoredAvatar(current.avatarUrl);
    await this.database.client.delete(employeePortalLinks).where(eq(employeePortalLinks.employeeId, id));
    const changes: HistoryChanges = { fields: diffFields(current, { status: 'INACTIVE' }) };
    await this.history.record([{ organizationId, employeeId: id, action: 'ARCHIVED', source: 'USER', actorEmail, changes }]);
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { id, deleted: true, changes };
  }

  /** Guards every bulk mutation against forged/foreign ids in one round trip, mirroring
   * GroupsService.assertOwnership — a bulk endpoint is exactly the place a cross-tenant id could
   * slip through if each id weren't re-checked against the caller's own organization. */
  private async assertOwnedEmployeeIds(organizationId: string, ids: string[], scopedIds: string[] | null = null) {
    if (ids.length === 0) {
      throw new BadRequestException('Aucun employé sélectionné.');
    }
    // A scoped membership trying to bulk-act on an id outside its groups gets the same "not found"
    // treatment as a cross-tenant id slipping through — never a 403 revealing the row exists.
    if (scopedIds !== null) {
      const outOfScope = ids.filter((id) => !scopedIds.includes(id));
      if (outOfScope.length > 0) throw new NotFoundException('Un ou plusieurs employés sont introuvables.');
    }
    const rows = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), inArray(employees.id, ids)));
    if (rows.length !== new Set(ids).size) {
      throw new NotFoundException('Un ou plusieurs employés sont introuvables.');
    }
  }

  async bulkSetStatus(organizationId: string, ids: string[], status: 'ACTIVE' | 'INACTIVE', scopedIds: string[] | null = null, actorEmail?: string) {
    await this.assertOwnedEmployeeIds(organizationId, ids, scopedIds);
    const before = await this.database.client.select({ id: employees.id, status: employees.status }).from(employees).where(and(eq(employees.organizationId, organizationId), inArray(employees.id, ids)));
    await this.history.record(before.map((b) => ({ organizationId, employeeId: b.id, action: 'STATUS_CHANGED' as const, source: 'USER' as const, actorEmail, changes: { fields: diffFields(b, { status }) } })));
    await this.database.client
      .update(employees)
      .set({ status })
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.id, ids)));
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { updated: ids.length, changedIds: before.filter((b) => b.status !== status).map((b) => b.id) };
  }

  async bulkSoftDelete(organizationId: string, ids: string[], scopedIds: string[] | null = null, actorEmail?: string) {
    await this.assertOwnedEmployeeIds(organizationId, ids, scopedIds);
    const before = await this.database.client.select({ id: employees.id, status: employees.status }).from(employees).where(and(eq(employees.organizationId, organizationId), inArray(employees.id, ids)));
    await this.history.record(before.map((b) => ({ organizationId, employeeId: b.id, action: 'ARCHIVED' as const, source: 'USER' as const, actorEmail, changes: { fields: diffFields(b, { status: 'INACTIVE' }) } })));
    // A deleted person has no use for a photo or a link, and coming back later starts clean.
    const photos = await this.database.client.select({ url: employees.avatarUrl }).from(employees).where(and(eq(employees.organizationId, organizationId), inArray(employees.id, ids)));
    await this.database.client
      .update(employees)
      .set({ deletedAt: new Date(), status: 'INACTIVE', avatarUrl: null })
      .where(and(eq(employees.organizationId, organizationId), inArray(employees.id, ids)));
    await Promise.all(photos.map((p) => removeStoredAvatar(p.url)));
    await this.database.client.delete(employeePortalLinks).where(and(eq(employeePortalLinks.organizationId, organizationId), inArray(employeePortalLinks.employeeId, ids)));
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { deleted: ids.length, deletedIds: before.map((b) => b.id), wereActive: before.filter((b) => b.status === 'ACTIVE').length };
  }

  async bulkUpdateGroups(organizationId: string, ids: string[], addGroupIds: string[], removeGroupIds: string[], scopedIds: string[] | null = null, actorEmail?: string) {
    await this.assertOwnedEmployeeIds(organizationId, ids, scopedIds);
    await this.groups.assertManualGroups(organizationId, [...addGroupIds, ...removeGroupIds]);
    const before = await this.manualMemberships(organizationId, ids);
    const names = await this.groupNames(organizationId, [...addGroupIds, ...removeGroupIds]);
    const entries: HistoryEntry[] = [...before.entries()].map(([employeeId, current]) => {
      const after = [...new Set([...current.filter((g) => !removeGroupIds.includes(g)), ...addGroupIds])];
      return { organizationId, employeeId, action: 'GROUPS_CHANGED', source: 'USER', actorEmail, changes: diffGroups(current, after, names) };
    });
    if (removeGroupIds.length > 0) {
      await this.database.client
        .delete(employeeGroups)
        .where(and(inArray(employeeGroups.employeeId, ids), inArray(employeeGroups.groupId, removeGroupIds)));
    }
    if (addGroupIds.length > 0) {
      const values = ids.flatMap((employeeId) => addGroupIds.map((groupId) => ({ employeeId, groupId })));
      await this.database.client.insert(employeeGroups).values(values).onConflictDoNothing();
    }
    await this.history.record(entries);
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    const changed = entries.filter((e) => e.changes?.groupsAdded?.length || e.changes?.groupsRemoved?.length);
    return { updated: ids.length, changedIds: changed.map((e) => e.employeeId), groupsAdded: addGroupIds.map((g) => names.get(g) ?? g), groupsRemoved: removeGroupIds.map((g) => names.get(g) ?? g) };
  }

  /** Same escaping/shape as CampaignAnalyticsService.exportRecipientsCsv, so every CSV this
   * product produces looks and behaves the same way in Excel/Sheets. */
  async exportCsv(organizationId: string, options: EmployeeListOptions): Promise<string> {
    const { items } = await this.list(organizationId, { ...options, page: undefined, limit: undefined });
    const header = ['Prénom', 'Nom', 'Email', 'Département', 'Statut', 'Groupes', 'Ajouté le'];
    // Names come from imports and directory syncs: every cell goes through the formula-injection guard.
    const escape = (value: string) => csvCell(value);
    const lines = [header.map(escape).join(',')];
    for (const item of items) {
      lines.push(
        [
          item.firstName,
          item.lastName,
          item.email,
          item.department ?? '',
          item.status === 'ACTIVE' ? 'Actif' : 'Inactif',
          item.groups.map((g) => g.name).join(' / '),
          item.createdAt.toISOString().slice(0, 10),
        ]
          .map(escape)
          .join(','),
      );
    }
    return lines.join('\r\n');
  }

  /** GDPR data export (data portability): the employee record plus everything the org holds about them. */
  async exportData(organizationId: string, id: string, scopedIds: string[] | null = null) {
    const employee = await this.get(organizationId, id, scopedIds);
    const history = await this.getHistory(organizationId, id, scopedIds);
    return { employee, ...history, exportedAt: new Date().toISOString() };
  }

  /** GDPR right to erasure: personal identifiers are scrubbed but the row is kept so campaign/training
   * aggregates for the organization stay accurate — a hard delete would corrupt historical metrics. */
  async eraseData(organizationId: string, id: string, scopedIds: string[] | null = null) {
    if (scopedIds !== null && !scopedIds.includes(id)) {
      throw new NotFoundException('Employé introuvable.');
    }
    const [existing] = await this.database.client
      .select({ id: employees.id, email: employees.email, avatarUrl: employees.avatarUrl, externalId: employees.externalId })
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    if (!existing) {
      throw new NotFoundException('Employé introuvable.');
    }
    const anonymizedEmail = `erased-${id}@deleted.invalid`;
    const alreadyErased = existing.email === anonymizedEmail;

    // Every identifying field of the row itself goes — not only name and address: photo, directory identity
    // (Entra link, job title, company), and the personal "Mon espace" links just below (each hash is a credential).
    await this.database.client
      .update(employees)
      .set({
        email: anonymizedEmail, firstName: 'Anonymisé', lastName: '', status: 'INACTIVE', deletedAt: new Date(),
        avatarUrl: null, jobTitle: null, company: null,
        externalProvider: null, externalId: null, externalTenantId: null, lastSyncedAt: null, directoryActive: null, department: null,
        leagueOptIn: false,
      })
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    await removeStoredAvatar(existing.avatarUrl);
    await this.database.client.delete(employeePortalLinks).where(eq(employeePortalLinks.employeeId, id));
    // Their simulation links (league, Cyber Health, post-click pages all resolve through them) stop working: the
    // column is NOT NULL, so each hash is replaced by the hash of a random token nobody holds. The rows stay for the aggregates.
    const recipientRows = await this.database.client.select({ id: campaignRecipients.id }).from(campaignRecipients).where(eq(campaignRecipients.employeeId, id));
    for (const row of recipientRows) {
      await this.database.client.update(campaignRecipients).set({ trackingTokenHash: hashToken(generateSecureToken()) }).where(eq(campaignRecipients.id, row.id));
    }
    // Real phishing reports stay (they are about the external e-mail, useful to the organisation) but no longer say who sent them —
    // and the same address copied into their audit entry and their "Signalé par …" notification goes too.
    if (!alreadyErased) {
      await this.database.client
        .update(realPhishingReports)
        .set({ reporterEmail: anonymizedEmail })
        .where(and(eq(realPhishingReports.organizationId, organizationId), or(eq(realPhishingReports.employeeId, id), eq(realPhishingReports.reporterEmail, existing.email))));
      await this.database.client
        .update(auditLogs)
        .set({ actorEmail: anonymizedEmail })
        .where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.actorEmail, existing.email), eq(auditLogs.action, 'REAL_PHISHING_REPORTED')));
      await this.database.client
        .update(notifications)
        .set({ body: sql`replace(${notifications.body}, ${existing.email}, 'une personne dont les données ont été effacées')` })
        .where(and(eq(notifications.organizationId, organizationId), ilike(notifications.body, `%${existing.email.replace(/[\\%_]/g, (c) => `\\${c}`)}%`)));
    }
    // Their monthly Cyber League recaps (links, open/click marks) go with them.
    await this.database.client.delete(leagueRecapEmails).where(and(eq(leagueRecapEmails.organizationId, organizationId), eq(leagueRecapEmails.employeeId, id)));
    // A program aimed at this person by name no longer lists them.
    await this.database.client.delete(awarenessProgramAudience).where(eq(awarenessProgramAudience.employeeId, id));
    // The directory identifier also sits in the history of Entra import jobs (the people selected for an import).
    if (existing.externalId) {
      await this.database.client
        .update(microsoftSyncJobs)
        .set({ payload: sql`jsonb_set(${microsoftSyncJobs.payload}, '{externalIds}', (${microsoftSyncJobs.payload}->'externalIds') - ${existing.externalId}::text)` })
        .where(and(eq(microsoftSyncJobs.organizationId, organizationId), sql`${microsoftSyncJobs.payload}->'externalIds' ? ${existing.externalId}::text`));
    }
    await this.database.client.delete(employeeGroups).where(eq(employeeGroups.employeeId, id));
    // The history keeps former names, addresses and departments: it goes with the person.
    await this.history.erase(organizationId, id);
    // Human Risk data about an erased person is personal data too (outcomes cascade from interventions).
    await this.database.client.delete(riskSnapshots).where(and(eq(riskSnapshots.employeeId, id), eq(riskSnapshots.organizationId, organizationId)));
    await this.database.client.delete(riskInterventions).where(and(eq(riskInterventions.employeeId, id), eq(riskInterventions.organizationId, organizationId)));
    // Studio-course assignments (their secret link is a credential) and attempts (cascade) of this person.
    await this.database.client.delete(trainingAssignments).where(and(eq(trainingAssignments.employeeId, id), eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId)));
    // Learning progress/telemetry is personal data as well.
    await this.database.client.delete(learningEvents).where(and(eq(learningEvents.employeeId, id), eq(learningEvents.organizationId, organizationId)));
    await this.database.client.delete(learningSessions).where(and(eq(learningSessions.employeeId, id), eq(learningSessions.organizationId, organizationId)));
    // The strength level of a value typed on a simulated page (identified mode) is personal data too.
    await this.database.client
      .update(campaignRecipients)
      .set({ passwordStrengthLevel: null })
      .where(eq(campaignRecipients.employeeId, id));
    // Cyber League: XP journal, profile, badges, challenge progress and usage events of this person are personal data too.
    await this.database.client.delete(gamificationXpEvents).where(and(eq(gamificationXpEvents.employeeId, id), eq(gamificationXpEvents.organizationId, organizationId)));
    await this.database.client.delete(gamificationProfiles).where(and(eq(gamificationProfiles.employeeId, id), eq(gamificationProfiles.organizationId, organizationId)));
    await this.database.client.delete(employeeBadges).where(and(eq(employeeBadges.employeeId, id), eq(employeeBadges.organizationId, organizationId)));
    await this.database.client.delete(challengeProgress).where(and(eq(challengeProgress.employeeId, id), eq(challengeProgress.organizationId, organizationId)));
    await this.database.client.delete(gamificationActivityEvents).where(and(eq(gamificationActivityEvents.employeeId, id), eq(gamificationActivityEvents.organizationId, organizationId)));
    // Data-breach lookup result of this person (the address is not stored there, but the result is personal data).
    await this.database.client.delete(employeeExposureChecks).where(and(eq(employeeExposureChecks.employeeId, id), eq(employeeExposureChecks.organizationId, organizationId)));
    // Podium / title / "plus belle progression" entries of closed seasons.
    await this.database.client.delete(leagueSeasonResults).where(and(eq(leagueSeasonResults.employeeId, id), eq(leagueSeasonResults.organizationId, organizationId)));

    // Ranking caches hold masked rows of this person (season podium, leaderboards): drop them now rather than at their TTL.
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    await this.cache.delByPrefix(`risk:organization:${organizationId}:`);

    return { id, erased: true };
  }

  /** The three list*Active* methods resolve who a campaign or a program may target: not deleted AND status ACTIVE.
   * An INACTIVE person ("Exclus des campagnes" on the Employees page, or a leaver disabled in Entra) must never be one. */
  async listActiveByIds(organizationId: string, ids: string[]) {
    if (ids.length === 0) return [];
    return this.database.client
      .select()
      .from(employees)
      .where(
        and(
          eq(employees.organizationId, organizationId),
          isNull(employees.deletedAt),
          eq(employees.status, 'ACTIVE'),
          inArray(employees.id, ids),
        ),
      );
  }

  async listActiveByGroups(organizationId: string, groupIds: string[]) {
    if (groupIds.length === 0) return [];
    const rows = await this.database.client
      .select({ employee: employees })
      .from(employeeGroups)
      .innerJoin(employees, eq(employees.id, employeeGroups.employeeId))
      .where(
        and(
          inArray(employeeGroups.groupId, groupIds),
          eq(employees.organizationId, organizationId),
          isNull(employees.deletedAt),
          eq(employees.status, 'ACTIVE'),
        ),
      );
    return rows.map((row) => row.employee);
  }

  async listAllActive(organizationId: string) {
    return this.database.client
      .select()
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')));
  }

  /** Ids of a group's members whatever their status (deleted ones aside) — for reports, where an
   * inactive person's past results still belong to their group. Never use this to pick recipients. */
  async listMemberIdsOfGroup(organizationId: string, groupId: string) {
    const rows = await this.database.client
      .select({ id: employees.id })
      .from(employeeGroups)
      .innerJoin(employees, eq(employees.id, employeeGroups.employeeId))
      .where(and(eq(employeeGroups.groupId, groupId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
    return rows.map((row) => row.id);
  }

  async importCsv(organizationId: string, createdBy: string, csvText: string, actorEmail?: string) {
    const rows = parseCsv(csvText, detectDelimiter(csvText));
    if (rows.length === 0) {
      throw new ConflictException('Le fichier CSV est vide.');
    }

    const header = rows[0].map((cell) => cell.trim().toLowerCase());
    const emailIdx = header.indexOf('email');
    const firstNameIdx = header.indexOf('first_name');
    const lastNameIdx = header.indexOf('last_name');
    // Optional column. When present, it fills the department of new and restored people, and updates it for people already here.
    const departmentIdx = header.findIndex((h) => ['department', 'departement', 'département'].includes(h));

    if (emailIdx === -1) {
      throw new ConflictException('La colonne "email" est requise dans le CSV.');
    }

    const dataRows = rows.slice(1).slice(0, MAX_IMPORT_ROWS);
    const errors: Array<{ row: number; message: string }> = [];
    const validEntries: Array<{ row: number; email: string; firstName: string; lastName: string; hasNames: boolean; department: string | null }> = [];
    const seenEmails = new Set<string>();

    dataRows.forEach((cells, index) => {
      const email = (cells[emailIdx] ?? '').trim().toLowerCase();
      const rawFirstName = (cells[firstNameIdx] ?? '').trim();
      const rawLastName = (cells[lastNameIdx] ?? '').trim();
      const rowNumber = index + 2;

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push({ row: rowNumber, message: `Email invalide: "${cells[emailIdx] ?? ''}"` });
        return;
      }
      if (email.length > MAX_EMAIL_LENGTH) {
        errors.push({ row: rowNumber, message: `Email trop long (${MAX_EMAIL_LENGTH} caractères maximum)` });
        return;
      }
      if (rawFirstName.length > MAX_NAME_LENGTH || rawLastName.length > MAX_NAME_LENGTH) {
        errors.push({ row: rowNumber, message: `Prénom ou nom trop long (${MAX_NAME_LENGTH} caractères maximum): ${email}` });
        return;
      }
      if (seenEmails.has(email)) {
        errors.push({ row: rowNumber, message: `Email en doublon dans le fichier: ${email}` });
        return;
      }
      seenEmails.add(email);
      const department = departmentIdx === -1 ? null : normalizeDepartment(cells[departmentIdx]);
      validEntries.push({ row: rowNumber, email, firstName: rawFirstName || '—', lastName: rawLastName || '—', hasNames: Boolean(rawFirstName || rawLastName), department });
    });

    const [job] = await this.database.client
      .insert(importJobs)
      .values({
        organizationId,
        type: 'EMPLOYEES_CSV',
        status: 'PROCESSING',
        totalCount: dataRows.length,
        createdBy,
      })
      .returning();

    // Whatever happens below, the job is closed: a job left PROCESSING would spin forever in the UI.
    try {
      // Phase 1 — every row is classified from one read of the organisation's people. Nothing is written yet.
      const sameOrganization = await this.database.client
        .select({ id: employees.id, email: employees.email, deletedAt: employees.deletedAt, externalId: employees.externalId, department: employees.department })
        .from(employees)
        .where(eq(employees.organizationId, organizationId));
      // Every non-deleted address, inactive ones included: an inactive person already exists.
      const presentByEmail = new Map(sameOrganization.filter((e) => e.deletedAt === null).map((e) => [e.email, e]));
      // Deleted people are brought back with their history, like a manual addition (see create()).
      const archivedByEmail = new Map(sameOrganization.filter((e) => e.deletedAt !== null).map((e) => [e.email, e.id]));

      const departmentUpdates: Array<{ id: string; department: string; previous: string | null }> = [];
      const restores: Array<{ id: string; entry: (typeof validEntries)[number] }> = [];
      const creates: Array<(typeof validEntries)[number]> = [];
      for (const entry of validEntries) {
        const present = presentByEmail.get(entry.email);
        if (present) {
          // Someone already here: the file may only set their department (the usual way to add departments to an existing list).
          if (entry.department && entry.department !== present.department && !present.externalId) {
            departmentUpdates.push({ id: present.id, department: entry.department, previous: present.department });
            continue;
          }
          errors.push({ row: entry.row, message: present.externalId && entry.department && entry.department !== present.department ? `Déjà présent (département géré par Microsoft Entra): ${entry.email}` : `Déjà présent: ${entry.email}` });
          continue;
        }
        const archivedId = archivedByEmail.get(entry.email);
        if (archivedId) restores.push({ id: archivedId, entry });
        else creates.push(entry);
      }

      // Phase 2 — every write in ONE transaction: the file is imported as a whole, or — if anything unexpected fails — not at all.
      // New people are inserted in batches (not one query per line); an address added elsewhere meanwhile is skipped, not a crash.
      const inserted = await this.database.client.transaction(async (tx) => {
        for (const u of departmentUpdates) {
          await tx.update(employees).set({ department: u.department }).where(and(eq(employees.id, u.id), eq(employees.organizationId, organizationId)));
        }
        for (const r of restores) {
          await tx
            .update(employees)
            // Empty name cells keep the names the person had, rather than overwriting them with "—".
            .set({ status: 'ACTIVE', deletedAt: null, ...(r.entry.hasNames ? { firstName: r.entry.firstName, lastName: r.entry.lastName } : {}), ...(r.entry.department ? { department: r.entry.department } : {}) })
            .where(and(eq(employees.id, r.id), eq(employees.organizationId, organizationId)));
        }
        const rows: Array<{ id: string; email: string }> = [];
        for (let i = 0; i < creates.length; i += 500) {
          const batch = creates.slice(i, i + 500).map((e) => ({ organizationId, email: e.email, firstName: e.firstName, lastName: e.lastName, department: e.department }));
          rows.push(...(await tx.insert(employees).values(batch).onConflictDoNothing().returning({ id: employees.id, email: employees.email })));
        }
        return rows;
      });
      const insertedByEmail = new Map(inserted.map((r) => [r.email, r.id]));
      for (const entry of creates) if (!insertedByEmail.has(entry.email)) errors.push({ row: entry.row, message: `Déjà présent: ${entry.email}` });
      const successCount = departmentUpdates.length + restores.length + inserted.length;

      // Phase 3 — only once committed: course invitations (real e-mails), the people's history, the department groups.
      // A failure here never fails the import — the people are in.
      try {
        await this.assignMandatoryCourses(organizationId, [...restores.map((r) => r.id), ...inserted.map((r) => r.id)]);
        await this.history.record([
          ...departmentUpdates.map((u): HistoryEntry => ({ organizationId, employeeId: u.id, action: 'UPDATED', source: 'IMPORT', actorEmail, changes: { fields: diffFields({ department: u.previous }, { department: u.department }) } })),
          ...restores.map((r): HistoryEntry => ({ organizationId, employeeId: r.id, action: 'RESTORED', source: 'IMPORT', actorEmail, changes: { fields: { status: { from: 'INACTIVE', to: 'ACTIVE' }, ...(r.entry.department ? { department: { from: null, to: r.entry.department } } : {}) } } })),
          ...creates.filter((e) => insertedByEmail.has(e.email)).map((e): HistoryEntry => ({ organizationId, employeeId: insertedByEmail.get(e.email)!, action: 'CREATED', source: 'IMPORT', actorEmail, changes: { fields: diffFields({}, { firstName: e.firstName, lastName: e.lastName, email: e.email, department: e.department }) } })),
        ]);
        await this.groups.refreshDepartmentGroups(organizationId);
      } catch (error) {
        this.logger.error(`CSV import ${job.id}: follow-up after commit failed`, error instanceof Error ? error.stack : String(error));
      }

      const failureCount = dataRows.length - successCount;
      const status = failureCount === 0 ? 'COMPLETED' : successCount === 0 ? 'FAILED' : 'PARTIAL_FAILURE';
      errors.sort((a, b) => a.row - b.row);

      const [updatedJob] = await this.database.client
        .update(importJobs)
        .set({
          status,
          successCount,
          failureCount,
          errors: errors.slice(0, 200),
          completedAt: new Date(),
        })
        .where(eq(importJobs.id, job.id))
        .returning();

      // Breakdown for the audit log only (counts, no personal data).
      return Object.assign(updatedJob, { breakdown: { created: inserted.length, restored: restores.length, departmentUpdated: departmentUpdates.length } });
    } catch (error) {
      // The transaction rolled back: nothing from this file was written, so it can simply be imported again.
      await this.database.client
        .update(importJobs)
        .set({ status: 'FAILED', successCount: 0, failureCount: dataRows.length, errors: [...errors, { row: 0, message: "L'import a été interrompu par une erreur inattendue : aucune ligne n'a été importée, vous pouvez le relancer." }].slice(0, 200), completedAt: new Date() })
        .where(eq(importJobs.id, job.id));
      throw error;
    }
  }

  async getImportJob(organizationId: string, jobId: string) {
    const [job] = await this.database.client
      .select()
      .from(importJobs)
      .where(and(eq(importJobs.id, jobId), eq(importJobs.organizationId, organizationId)));

    if (!job) {
      throw new NotFoundException('Import introuvable.');
    }
    return job;
  }

  private async findArchivedByEmail(organizationId: string, email: string) {
    const [row] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.email, email), isNotNull(employees.deletedAt)));
    return row;
  }

  private async findActiveByEmail(organizationId: string, email: string) {
    const [existing] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(
        and(
          eq(employees.organizationId, organizationId),
          eq(employees.email, email),
          isNull(employees.deletedAt),
        ),
      );
    return existing;
  }

  /** Sets the hand-managed groups of a person. Automatic (department) groups are left as they are, whatever the list says:
   * their membership follows the department (GroupsService.refreshDepartmentGroups). */
  private async setGroups(organizationId: string, employeeId: string, groupIds: string[]) {
    const current = await this.database.client.select({ groupId: employeeGroups.groupId }).from(employeeGroups).where(eq(employeeGroups.employeeId, employeeId));
    const automatic = await this.groups.automaticGroupIds(organizationId, [...new Set([...current.map((c) => c.groupId), ...groupIds])]);
    const manualCurrent = current.map((c) => c.groupId).filter((id) => !automatic.has(id));
    if (manualCurrent.length > 0) {
      await this.database.client.delete(employeeGroups).where(and(eq(employeeGroups.employeeId, employeeId), inArray(employeeGroups.groupId, manualCurrent)));
    }
    const manualWanted = [...new Set(groupIds)].filter((id) => !automatic.has(id));
    if (manualWanted.length > 0) {
      await this.database.client
        .insert(employeeGroups)
        .values(manualWanted.map((groupId) => ({ employeeId, groupId })))
        .onConflictDoNothing();
    }
    // Team rankings count members: a membership change must show up at once, not at the cache TTL.
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
  }

  private async attachGroups(organizationId: string, rows: (typeof employees.$inferSelect)[]) {
    if (rows.length === 0) return [];
    const ids = rows.map((row) => row.id);
    const links = await this.database.client
      .select({ employeeId: employeeGroups.employeeId, groupId: groups.id, groupName: groups.name })
      .from(employeeGroups)
      .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
      .where(and(inArray(employeeGroups.employeeId, ids), eq(groups.organizationId, organizationId)));

    const byEmployee = new Map<string, Array<{ id: string; name: string }>>();
    for (const link of links) {
      const list = byEmployee.get(link.employeeId) ?? [];
      list.push({ id: link.groupId, name: link.groupName });
      byEmployee.set(link.employeeId, list);
    }

    return rows.map((row) => ({ ...row, groups: byEmployee.get(row.id) ?? [] }));
  }
}
