import { placeInScope, placementRefusal, type PlacementScope } from './scope-placement';
import { directoryErasureKey, emailErasureKey } from './erasure-keys';
import { SeatsService } from '../commercial/seats.service';
import { isSeatLimitError } from '../commercial/seats';
import { AppException } from '../common/app-exception';
import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import { departmentKey } from '../groups/department-rules';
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
  googleWorkspaceSyncJobs,
  notifications,
  realPhishingReports,
  leagueRecapEmails,
  employeePortalLinks,
} from '../db/schema';
import { csvCell } from '../common/csv';
import { generateSecureToken, hashToken } from '../common/tokens';
import { removeStoredAvatar } from './avatar-storage';
import { GroupsService } from '../groups/groups.service';
import { EmployeeHistoryService, type HistoryEntry } from './history/employee-history.service';
import { diffFields, diffGroups, type HistoryChanges } from './history/employee-history-rules';
import { normalizeDepartment } from '../groups/department-rules';
import { directoryName } from '../integrations/directory/directory-person';
import { EmployeeLearningService } from './employee-learning.service';
import { SEGMENT_IDS, TRAINING_SEGMENTS, overdueSortKey, segmentCondition, type SegmentId } from './learning-sql';
import type { LearningSummary } from './learning-summary';
import { ImportFileError, MAX_IMPORT_ROWS, MISSING_NAME, classifyImport, parseImportFile, summarizePlan, type ImportScope } from './import-plan';

/** Postgres unique violation, whether the driver error is surfaced directly or wrapped by Drizzle. */
const isUniqueViolation = (error: unknown) =>
  (error as { code?: string })?.code === '23505' || (error as { cause?: { code?: string } })?.cause?.code === '23505';

/** Who imports: the people they may act on and their groups (both null = the whole organisation). */
export type ImportAccess = { scopedIds: string[] | null; scopedGroupIds: string[] | null };

export type EmployeeCreateInput = {
  organizationId: string;
  email: string;
  firstName: string;
  lastName: string;
  department?: string | null;
  groupIds?: string[];
  /** Who did it, for the person's history. */
  actorEmail?: string;
  /** Group scope of the member adding the person (null/absent = unrestricted): an archived person outside it is not restored from here. */
  scopedIds?: string[] | null;
  /** The member's groups (null/absent = unrestricted): the person must land in one of them (scope-placement.ts). */
  scopedGroupIds?: string[] | null;
};

const MAX_PAGE_SIZE = 200;
const DEFAULT_PAGE_SIZE = 25;

export type EmployeeListOptions = {
  search?: string;
  /** 'ARCHIVED': deleted (archived) people instead of the current ones — never erased (GDPR) ones, which are gone for good. */
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  groupId?: string;
  /** A department (compared without regard to case), or 'none' for people without one. */
  department?: string;
  /** A work-queue segment (learning-sql.ts). A segment only ever describes ACTIVE people: it overrides the status filter, and the archive has no segments. */
  segment?: SegmentId;
  ids?: string[];
  page?: number;
  limit?: number;
  /** 'name' (default: last name, first name) | 'name_desc' | 'recent' (newest first) | 'email' | 'department' | 'status' | 'overdue' (most overdue courses first). */
  sort?: 'name' | 'name_desc' | 'recent' | 'email' | 'department' | 'status' | 'overdue';
  /** Attach each person's training situation (the caller has checked `training.view`). */
  withLearning?: boolean;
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
/** A person with nothing assigned: what the list shows when the caller reads training and the person has no summary row. */
const NO_LEARNING: LearningSummary = { state: 'NONE', assigned: 0, completed: 0, notStarted: 0, overdue: 0, inviteFailed: 0, nextDueAt: null, lastActivityAt: null };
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
    private readonly seats: SeatsService,
    private readonly learning: EmployeeLearningService,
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
   * course that was unpublished or removed after being marked mandatory just gets logged and skipped.
   * Returns how many course assignments were created (each one is an invitation, when a sender is configured). */
  private async assignMandatoryCourses(organizationId: string, employeeIds: string[]): Promise<number> {
    if (employeeIds.length === 0) return 0;
    const [org] = await this.database.client.select({ settings: organizations.trainingSettings }).from(organizations).where(eq(organizations.id, organizationId));
    const { mandatoryCourseIds } = sanitizeTrainingSettings(org?.settings).settings;
    let created = 0;
    for (const trainingId of mandatoryCourseIds) {
      try {
        created += (await this.courseLearning.assign(organizationId, { trainingId, employeeIds })).created.length;
      } catch (cause) {
        this.logger.warn(`mandatory course ${trainingId} could not be assigned to new employee(s): ${cause instanceof Error ? cause.message : 'unknown'}`);
      }
    }
    return created;
  }

  private async buildListWhere(organizationId: string, options: EmployeeListOptions, now = new Date()) {
    const conditions: SQL[] = [eq(employees.organizationId, organizationId)];
    if (options.segment) {
      // A segment answers "who needs something": it is about people who are in the rotation — active, not archived, never erased.
      if (options.status === 'ARCHIVED' || options.status === 'INACTIVE') return null;
      conditions.push(isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), segmentCondition(this.database, organizationId, options.segment, { now, organizationUsesDepartments: options.segment === 'incomplete' ? await this.organizationUsesDepartments(organizationId) : false }));
    } else if (options.status === 'ARCHIVED') {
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
    if (options.department) {
      const key = options.department === 'none' ? null : departmentKey(options.department);
      if (options.department !== 'none' && !key) return null;
      conditions.push(key === null ? isNull(employees.department) : sql`lower(${employees.department}) = ${key}`);
    }
    if (options.groupId === 'none') {
      // "Sans groupe": people who belong to no group at all (handy to place newcomers).
      conditions.push(sql`not exists (select 1 from employee_groups eg where eg.employee_id = ${employees.id})`);
    } else if (options.groupId) {
      // A subquery, not a round trip with the member ids: a group of thousands costs one query. The employee's own organisation
      // condition above is what keeps a group id of another organisation from matching anyone.
      conditions.push(inArray(employees.id, this.database.client.select({ id: employeeGroups.employeeId }).from(employeeGroups).where(eq(employeeGroups.groupId, options.groupId))));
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
    const now = new Date();
    const where = await this.buildListWhere(organizationId, options, now);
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
    const byName = [asc(employees.lastName), asc(employees.firstName)];
    const order = {
      recent: [desc(employees.createdAt), asc(employees.lastName)],
      email: [asc(employees.email)],
      name_desc: [desc(employees.lastName), desc(employees.firstName)],
      department: [sql`${employees.department} asc nulls last`, ...byName],
      status: [asc(employees.status), ...byName],
      overdue: [desc(overdueSortKey(organizationId, now)), ...byName],
      name: byName,
    }[options.sort ?? 'name'];
    const rows = await this.database.client.select().from(employees).where(where).orderBy(...order).limit(limit).offset((page - 1) * limit);
    const withGroups = await this.attachGroups(organizationId, rows);
    if (!options.withLearning) return { items: withGroups, total: Number(total) };
    // One grouped query for the people of THIS page — never one per person, never the whole organisation.
    const summaries = await this.learning.summaries(organizationId, rows.map((r) => r.id), now);
    return { items: withGroups.map((item) => ({ ...item, learning: summaries.get(item.id) ?? NO_LEARNING })), total: Number(total) };
  }

  /** Does the organisation use departments at all (an automatic department group exists)? Only then is a missing department "to complete". */
  private async organizationUsesDepartments(organizationId: string): Promise<boolean> {
    const [row] = await this.database.client.select({ id: groups.id }).from(groups).where(and(eq(groups.organizationId, organizationId), isNotNull(groups.departmentRule))).limit(1);
    return Boolean(row);
  }

  /**
   * The work-queue counters. They describe ACTIVE people only and follow the same search / group / department filters as the list, but never the
   * status filter or another segment — a counter says how many people the segment WOULD show. Training counters are null when the caller may not
   * read training (never a misleading zero). One count per segment, run together.
   */
  async segmentCounts(organizationId: string, filters: Pick<EmployeeListOptions, 'search' | 'groupId' | 'department' | 'scopedIds'>, includeTraining: boolean) {
    const now = new Date();
    const entries = await Promise.all(SEGMENT_IDS.map(async (segment) => {
      if (!includeTraining && (TRAINING_SEGMENTS as readonly string[]).includes(segment)) return [segment, null] as const;
      const where = await this.buildListWhere(organizationId, { ...filters, segment }, now);
      if (!where) return [segment, 0] as const;
      const [{ value }] = await this.database.client.select({ value: count() }).from(employees).where(where);
      return [segment, Number(value)] as const;
    }));
    return Object.fromEntries(entries) as Record<SegmentId, number | null>;
  }

  /** The departments people carry (case-insensitively merged), with how many live people each has — the filter's choices. Scope-aware. */
  async departments(organizationId: string, scopedIds: string[] | null = null) {
    const rows = await this.database.client
      .select({ department: employees.department, n: count() })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), isNotNull(employees.department), scopedIds === null ? undefined : inArray(employees.id, scopedIds.length > 0 ? scopedIds : [NONE_SENTINEL])))
      .groupBy(employees.department);
    const merged = new Map<string, { department: string; count: number }>();
    for (const r of rows) {
      const key = departmentKey(r.department);
      if (!key || !r.department) continue;
      const known = merged.get(key);
      if (known) known.count += Number(r.n);
      else merged.set(key, { department: r.department, count: Number(r.n) });
    }
    return [...merged.values()].sort((a, b) => a.department.localeCompare(b.department, 'fr'));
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

  /** Campaigns received and courses assigned. `include` is the part of it the caller may read (default: everything — the person's own GDPR
   * export); a part that is not included is returned empty without being queried. */
  async getHistory(organizationId: string, id: string, scopedIds: string[] | null = null, include: { campaigns?: boolean; trainings?: boolean } = {}) {
    await this.get(organizationId, id, scopedIds);
    const withCampaigns = include.campaigns !== false;
    const withTrainings = include.trainings !== false;

    const campaignHistory = !withCampaigns ? [] : await this.database.client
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

    const trainingHistory = !withTrainings ? [] : await this.database.client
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
    // Restoring someone is acting on them: a member limited to some groups cannot bring back a person outside those groups from here, exactly as
    // POST /employees/:id/restore refuses it (audit of 2026-12-10 — this path used to restore them, and replace their groups, whatever the scope).
    if (archived && input.scopedIds !== undefined && input.scopedIds !== null && !input.scopedIds.includes(archived.id)) {
      throw new ConflictException('Cette adresse appartient à une personne archivée en dehors de vos groupes : demandez à un administrateur de l’organisation de la restaurer.');
    }
    const [archivedRow] = archived ? await this.database.client.select().from(employees).where(eq(employees.id, archived.id)) : [];
    // A member limited to some groups adds people INTO those groups (decision of 2026-12-11): put in their only group, or refused before anything is written.
    let placedIn: string | null = null;
    const placementScope = await this.placementScope(input.organizationId, input.scopedGroupIds ?? null);
    if (placementScope) {
      const department = input.department !== undefined ? normalizeDepartment(input.department) : archivedRow?.department ?? null;
      const placement = placeInScope({ groupIds: input.groupIds ?? [], department }, placementScope);
      if (!placement.ok) throw new AppException('SCOPE_GROUP_REQUIRED', placementRefusal(placement.choices), 400, { choices: placement.choices });
      input = { ...input, groupIds: placement.groupIds };
      placedIn = placement.added?.name ?? null;
    }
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
    // Their department may put them in an automatic group right away (no department, no rule to apply: the full recompute is skipped).
    if (row.department) await this.groups.refreshDepartmentGroups(input.organizationId);

    const [withGroups] = await this.attachGroups(input.organizationId, [row]);
    return { ...withGroups, restored: Boolean(archived), placedIn };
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
      if (current.externalId) throw new ConflictException(`Ce département vient de ${directoryName(current.externalProvider)} : modifiez-le dans l'annuaire, il sera repris à la prochaine synchronisation.`);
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
  private async assertEmailChangeAllowed(organizationId: string, current: { id: string; externalId: string | null; externalProvider?: string | null }, newEmail: string) {
    if (current.externalId) {
      throw new ConflictException(`Cette adresse vient de ${directoryName(current.externalProvider)} : corrigez-la dans l'annuaire, elle sera reprise à la prochaine synchronisation.`);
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

  /** The groups of a member limited to some groups, as the placement rule reads them; null for a member with access to the whole organisation. */
  async placementScope(organizationId: string, scopedGroupIds: string[] | null): Promise<PlacementScope | null> {
    if (scopedGroupIds === null) return null;
    if (scopedGroupIds.length === 0) return { manual: [], automatic: [] };
    const rows = await this.database.client.select({ id: groups.id, name: groups.name, departmentRule: groups.departmentRule }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, scopedGroupIds)));
    return {
      manual: rows.filter((g) => !g.departmentRule).map((g) => ({ id: g.id, name: g.name })),
      automatic: rows.filter((g): g is { id: string; name: string; departmentRule: string } => Boolean(g.departmentRule)),
    };
  }

  /** What the screens need to place a new person for this reader: limited or not, and their groups (GET /employees/placement). */
  async placement(organizationId: string, scopedGroupIds: string[] | null) {
    const scope = await this.placementScope(organizationId, scopedGroupIds);
    if (!scope) return { limited: false as const, groups: [] };
    return { limited: true as const, groups: [...scope.manual.map((g) => ({ ...g, automatic: false, departmentRule: null })), ...scope.automatic.map((g) => ({ ...g, automatic: true }))] };
  }

  /**
   * Brings archived (deleted) people back, active, with everything they had: history, groups (automatic ones included), department.
   * Only archived people of the organisation (and of the caller's scope) qualify; erased ones never do — any other id is a 404.
   */
  async restore(organizationId: string, ids: string[], scopedIds: string[] | null = null, actorEmail?: string) {
    const wanted = [...new Set(ids)];
    if (wanted.length === 0) throw new BadRequestException('Aucun employé sélectionné.');
    if (scopedIds !== null) {
      const allowed = new Set(scopedIds);
      if (wanted.some((id) => !allowed.has(id))) throw new NotFoundException('Un ou plusieurs employés archivés sont introuvables.');
    }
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
      // A Set: thousands of selected ids against thousands of allowed ones stays linear.
      const allowed = new Set(scopedIds);
      const outOfScope = ids.filter((id) => !allowed.has(id));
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
    const { items } = await this.list(organizationId, { ...options, page: undefined, limit: undefined, withLearning: false });
    // Training columns only for a reader of training (the controller sets `withLearning`); the same definitions as the list and the segments.
    const learning = new Map<string, LearningSummary>();
    if (options.withLearning) {
      for (let i = 0; i < items.length; i += 1000) {
        for (const [id, summary] of await this.learning.summaries(organizationId, items.slice(i, i + 1000).map((p) => p.id))) learning.set(id, summary);
      }
    }
    const header = ['Prénom', 'Nom', 'Email', 'Département', 'Statut', 'Groupes', 'Ajouté le', ...(options.withLearning ? ['Formations assignées', 'Formations terminées', 'Formations en retard', 'Prochaine échéance', 'Dernière activité'] : [])];
    const day = (iso: string | null) => (iso ? iso.slice(0, 10) : '');
    // Names come from imports and directory syncs: every cell goes through the formula-injection guard.
    const escape = (value: string | number) => csvCell(value);
    const lines = [header.map(escape).join(',')];
    for (const item of items) {
      const l = learning.get(item.id) ?? NO_LEARNING;
      lines.push(
        [
          item.firstName,
          item.lastName,
          item.email,
          item.department ?? '',
          item.deletedAt ? 'Archivé' : item.status === 'ACTIVE' ? 'Actif' : 'Inactif',
          item.groups.map((g) => g.name).join(' / '),
          item.createdAt.toISOString().slice(0, 10),
          ...(options.withLearning ? [l.assigned, l.completed, l.overdue, day(l.nextDueAt), day(l.lastActivityAt)] : []),
        ]
          .map(escape)
          .join(','),
      );
    }
    return lines.join('\r\n');
  }

  /** GDPR data export (data portability): the employee record plus everything the org holds about them. */
  /**
   * The parts of the person's record the caller may read: `include` follows the same permissions as the history tab (campaign results need
   * `campaigns.results.view`, course results `training.view`). It used to hand everything to anyone holding `employees.export` (audit of 2026-12-10).
   * What is left out is named in `withheld`, never passed off as empty.
   */
  async exportData(organizationId: string, id: string, scopedIds: string[] | null = null, include: { campaigns: boolean; trainings: boolean } = { campaigns: true, trainings: true }) {
    const employee = await this.get(organizationId, id, scopedIds);
    const history = await this.getHistory(organizationId, id, scopedIds, include);
    const withheld = [...(include.campaigns ? [] : ['campaigns']), ...(include.trainings ? [] : ['trainings'])];
    return { employee, ...history, withheld, exportedAt: new Date().toISOString() };
  }

  /** GDPR right to erasure: personal identifiers are scrubbed but the row is kept so campaign/training
   * aggregates for the organization stay accurate — a hard delete would corrupt historical metrics. */
  async eraseData(organizationId: string, id: string, scopedIds: string[] | null = null) {
    if (scopedIds !== null && !scopedIds.includes(id)) {
      throw new NotFoundException('Employé introuvable.');
    }
    const [existing] = await this.database.client
      .select({ id: employees.id, email: employees.email, avatarUrl: employees.avatarUrl, externalId: employees.externalId, externalProvider: employees.externalProvider, erasedEmailHash: employees.erasedEmailHash, erasedDirectoryHash: employees.erasedDirectoryHash })
      .from(employees)
      .where(and(eq(employees.id, id), eq(employees.organizationId, organizationId)));
    if (!existing) {
      throw new NotFoundException('Employé introuvable.');
    }
    const anonymizedEmail = `erased-${id}@deleted.invalid`;
    const alreadyErased = existing.email === anonymizedEmail;
    // Opposition list (erasure-keys.ts): fingerprints of the address and of the directory identity, so the directory never brings them back as « new ».
    // Computed before the wipe; an erasure replayed keeps the fingerprints of the first one.
    const erasedEmailHash = alreadyErased ? existing.erasedEmailHash : emailErasureKey(organizationId, existing.email);
    const erasedDirectoryHash = alreadyErased ? existing.erasedDirectoryHash : existing.externalId && existing.externalProvider ? directoryErasureKey(organizationId, existing.externalProvider, existing.externalId) : null;

    // Every identifying field of the row itself goes — not only name and address: photo, directory identity
    // (Entra link, job title, company), and the personal "Mon espace" links just below (each hash is a credential).
    await this.database.client
      .update(employees)
      .set({
        email: anonymizedEmail, firstName: 'Anonymisé', lastName: '', status: 'INACTIVE', deletedAt: new Date(),
        avatarUrl: null, jobTitle: null, company: null,
        externalProvider: null, externalId: null, externalTenantId: null, lastSyncedAt: null, directoryActive: null, department: null, orgUnitPath: null,
        leagueOptIn: false, erasedEmailHash, erasedDirectoryHash,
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
    // The directory identifier also sits in the history of import jobs (the people selected for an import), Microsoft and Google alike.
    if (existing.externalId) {
      await this.database.client
        .update(microsoftSyncJobs)
        .set({ payload: sql`jsonb_set(${microsoftSyncJobs.payload}, '{externalIds}', (${microsoftSyncJobs.payload}->'externalIds') - ${existing.externalId}::text)` })
        .where(and(eq(microsoftSyncJobs.organizationId, organizationId), sql`${microsoftSyncJobs.payload}->'externalIds' ? ${existing.externalId}::text`));
      await this.database.client
        .update(googleWorkspaceSyncJobs)
        .set({ payload: sql`jsonb_set(${googleWorkspaceSyncJobs.payload}, '{externalIds}', (${googleWorkspaceSyncJobs.payload}->'externalIds') - ${existing.externalId}::text)` })
        .where(and(eq(googleWorkspaceSyncJobs.organizationId, organizationId), sql`${googleWorkspaceSyncJobs.payload}->'externalIds' ? ${existing.externalId}::text`));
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

  /** What an import of this file would do, without writing anything: the same parsing and classification as importCsv(), plus the
   * invitations that would leave and the effect on the subscription's headcount. A file the import would refuse is refused here too. */
  /** The scope of an import for this member (null = the whole organisation), see classifyImport. */
  private async importScope(organizationId: string, access: ImportAccess): Promise<ImportScope | null> {
    if (access.scopedIds === null) return null;
    return { employeeIds: access.scopedIds, placement: (await this.placementScope(organizationId, access.scopedGroupIds ?? [])) ?? { manual: [], automatic: [] } };
  }

  async previewImport(organizationId: string, csvText: string, access: ImportAccess) {
    const parsed = this.parseImportOrThrow(csvText);
    const context = await this.loadImportContext(organizationId);
    const plan = classifyImport(parsed, context.existing, context.groups, await this.importScope(organizationId, access));
    const [arrival, seat] = await Promise.all([this.invitationForecast(organizationId, plan), this.seats.status(organizationId)]);
    const adding = plan.creates.length + plan.restores.length;
    return {
      fileRows: parsed.totalRows,
      maxRows: MAX_IMPORT_ROWS,
      columns: parsed.columns,
      ignoredColumns: parsed.ignoredColumns,
      delimiter: parsed.delimiter,
      counts: summarizePlan(plan),
      invitations: arrival,
      seats: { billable: seat.billable, limit: seat.limit, adding, afterImport: seat.billable + adding, fits: seat.limit === null || seat.billable + adding <= seat.limit },
      // Every line, in file order: the screen lists the notable ones, the downloadable report all of them.
      rows: plan.rows,
    };
  }

  private parseImportOrThrow(csvText: string) {
    try {
      return parseImportFile(csvText);
    } catch (error) {
      if (error instanceof ImportFileError) throw new AppException(`IMPORT_${error.code}`, error.message, error.code === 'TOO_MANY_ROWS' ? 413 : 400, error.details);
      throw error;
    }
  }

  private async loadImportContext(organizationId: string) {
    const [existing, orgGroups] = await Promise.all([
      this.database.client
        .select({ id: employees.id, email: employees.email, deletedAt: employees.deletedAt, externalId: employees.externalId, department: employees.department })
        .from(employees)
        .where(eq(employees.organizationId, organizationId)),
      this.database.client.select({ id: groups.id, name: groups.name, departmentRule: groups.departmentRule }).from(groups).where(eq(groups.organizationId, organizationId)),
    ]);
    const manual = new Map(orgGroups.filter((g) => !g.departmentRule).map((g) => [g.name.trim().toLowerCase(), { id: g.id, name: g.name }]));
    const automaticNames = new Set(orgGroups.filter((g) => g.departmentRule).map((g) => g.name.trim().toLowerCase()));
    return { existing, groups: { manual, automaticNames } };
  }

  /** The mandatory courses a newly added (or restored) person is handed, and the e-mails that therefore leave — counted exactly:
   * a restored person who already holds a course does not get it twice. */
  private async invitationForecast(organizationId: string, plan: { creates: unknown[]; restores: Array<{ id: string }> }) {
    const { courses, canSendEmail } = await this.arrivalCourses(organizationId);
    let assignments = plan.creates.length * courses.length;
    if (courses.length > 0 && plan.restores.length > 0) {
      const held = await this.database.client
        .select({ n: count() })
        .from(trainingAssignments)
        .where(and(eq(trainingAssignments.organizationId, organizationId), isNotNull(trainingAssignments.versionId), inArray(trainingAssignments.employeeId, plan.restores.map((r) => r.id)), inArray(trainingAssignments.trainingId, courses.map((c) => c.id))));
      assignments += plan.restores.length * courses.length - Number(held[0]?.n ?? 0);
    }
    return { courses, assignments, emails: canSendEmail ? assignments : 0, canSendEmail };
  }

  /** Published mandatory courses (Paramètres → Formation): handed to everyone added or restored, by e-mail when a sender is configured. */
  async arrivalCourses(organizationId: string) {
    const [org] = await this.database.client.select({ settings: organizations.trainingSettings }).from(organizations).where(eq(organizations.id, organizationId));
    const { mandatoryCourseIds } = sanitizeTrainingSettings(org?.settings).settings;
    if (mandatoryCourseIds.length === 0) return { courses: [] as Array<{ id: string; title: string }>, canSendEmail: false };
    const [courses, email] = await Promise.all([this.courseLearning.assignableCourses(organizationId, mandatoryCourseIds), this.courseLearning.emailStatus(organizationId)]);
    return { courses, canSendEmail: email.canSend };
  }

  /** `access`: the importer's group scope — REQUIRED, never defaulted to the whole organisation (the partner API used to omit it, audit 2026-12-11). */
  async importCsv(organizationId: string, createdBy: string, csvText: string, actorEmail: string | undefined, options: { expectedInvitations?: number; access: ImportAccess }) {
    const parsed = this.parseImportOrThrow(csvText);
    // A second import started while one is running would race the first on the same addresses: wait for it.
    const [running] = await this.database.client
      .select({ id: importJobs.id })
      .from(importJobs)
      .where(and(eq(importJobs.organizationId, organizationId), eq(importJobs.type, 'EMPLOYEES_CSV'), eq(importJobs.status, 'PROCESSING'), sql`${importJobs.createdAt} > now() - interval '2 minutes'`))
      .limit(1);
    if (running) throw new ConflictException('Un import est déjà en cours pour votre organisation. Patientez quelques secondes puis relancez.');

    const [job] = await this.database.client
      .insert(importJobs)
      .values({ organizationId, type: 'EMPLOYEES_CSV', status: 'PROCESSING', totalCount: parsed.totalRows, createdBy })
      .returning();

    // Whatever happens below, the job is closed: a job left PROCESSING would spin forever in the UI.
    try {
      // Phase 1 — every row is classified from one read of the organisation's people. Nothing is written yet.
      const context = await this.loadImportContext(organizationId);
      const plan = classifyImport(parsed, context.existing, context.groups, await this.importScope(organizationId, options.access));

      // The person confirmed an import whose consequences they saw: if the invitations that would leave are not those any more
      // (a course made mandatory, someone added meanwhile), nothing is written and they look again.
      if (options.expectedInvitations !== undefined) {
        const forecast = await this.invitationForecast(organizationId, plan);
        if (forecast.assignments !== options.expectedInvitations) {
          throw new AppException('IMPORT_CHANGED', `Le contenu de l'import a changé depuis l'aperçu (${forecast.assignments} formation${forecast.assignments > 1 ? 's' : ''} à envoyer au lieu de ${options.expectedInvitations}). Relancez l'aperçu avant de confirmer.`, 409);
        }
      }

      // Seat cap: new and restored people become billable collaborators. The whole file is refused up front, with the exact shortfall and what to do,
      // rather than letting the database trigger abort Phase 2 with a generic error. (The trigger stays the last line of defence.)
      await this.seats.assertRoomFor(organizationId, plan.restores.length + plan.creates.length);

      // Phase 2 — every write in ONE transaction: the file is imported as a whole, or — if anything unexpected fails — not at all.
      // New people are inserted in batches (not one query per line); an address added elsewhere meanwhile is skipped, not a crash.
      const inserted = await this.database.client.transaction(async (tx) => {
        // One statement per target department (and per 1 000 people), not one per line: 2 000 department changes took 18 s in one request,
        // inside this transaction (audit of 2026-12-10). The same rows get the same values.
        const byDepartment = new Map<string, string[]>();
        for (const u of plan.updates) {
          if (!u.department) continue;
          const ids = byDepartment.get(u.department.to) ?? [];
          if (ids.length === 0) byDepartment.set(u.department.to, ids);
          ids.push(u.id);
        }
        for (const [department, ids] of byDepartment) {
          for (let i = 0; i < ids.length; i += 1000) await tx.update(employees).set({ department }).where(and(inArray(employees.id, ids.slice(i, i + 1000)), eq(employees.organizationId, organizationId)));
        }
        for (const r of plan.restores) {
          await tx
            .update(employees)
            // A name the file leaves empty keeps the one the person had, rather than being overwritten by the placeholder.
            .set({
              status: 'ACTIVE', deletedAt: null,
              ...(r.entry.firstName !== MISSING_NAME ? { firstName: r.entry.firstName } : {}),
              ...(r.entry.lastName !== MISSING_NAME ? { lastName: r.entry.lastName } : {}),
              ...(r.entry.department ? { department: r.entry.department } : {}),
            })
            .where(and(eq(employees.id, r.id), eq(employees.organizationId, organizationId)));
        }
        const rows: Array<{ id: string; email: string }> = [];
        for (let i = 0; i < plan.creates.length; i += 500) {
          const batch = plan.creates.slice(i, i + 500).map((e) => ({ organizationId, email: e.email, firstName: e.firstName, lastName: e.lastName, department: e.department }));
          rows.push(...(await tx.insert(employees).values(batch).onConflictDoNothing().returning({ id: employees.id, email: employees.email })));
        }
        // Groups named in the file (hand-managed ones that exist; the plan already warned about the others).
        const insertedByEmail = new Map(rows.map((r) => [r.email, r.id]));
        const memberships = [
          ...plan.updates.flatMap((u) => u.groupIds.map((groupId) => ({ employeeId: u.id, groupId }))),
          ...plan.restores.flatMap((r) => r.entry.groupIds.map((groupId) => ({ employeeId: r.id, groupId }))),
          ...plan.creates.flatMap((e) => (insertedByEmail.has(e.email) ? e.groupIds.map((groupId) => ({ employeeId: insertedByEmail.get(e.email)!, groupId })) : [])),
        ];
        for (let i = 0; i < memberships.length; i += 1000) await tx.insert(employeeGroups).values(memberships.slice(i, i + 1000)).onConflictDoNothing();
        return rows;
      });
      const insertedByEmail = new Map(inserted.map((r) => [r.email, r.id]));
      // An address added elsewhere between the read and the write: skipped, said so.
      const raced = plan.creates.filter((e) => !insertedByEmail.has(e.email));
      // The result lists lines, not people: what the file says about each person (names, department, groups) is not sent back.
      const rowReports = plan.rows.map(({ person: _person, ...r }) => (raced.some((e) => e.row === r.row) ? { ...r, action: 'skip' as const, code: 'ALREADY_PRESENT' as const, message: 'Déjà présent (ajouté entre-temps)' } : r));

      // Phase 3 — only once committed: course invitations (real e-mails), the people's history, the department groups.
      // A failure here never fails the import — the people are in.
      let assignments = 0;
      try {
        assignments = await this.assignMandatoryCourses(organizationId, [...plan.restores.map((r) => r.id), ...inserted.map((r) => r.id)]);
        await this.history.record([
          ...plan.updates.map((u): HistoryEntry => ({ organizationId, employeeId: u.id, action: 'UPDATED', source: 'IMPORT', actorEmail, changes: { fields: u.department ? diffFields({ department: u.department.from }, { department: u.department.to }) : {}, ...diffGroups([], u.groupIds, new Map(u.groupIds.map((id) => [id, [...context.groups.manual.values()].find((g) => g.id === id)?.name ?? 'Groupe']))) } })),
          ...plan.restores.map((r): HistoryEntry => ({ organizationId, employeeId: r.id, action: 'RESTORED', source: 'IMPORT', actorEmail, changes: { fields: { status: { from: 'INACTIVE', to: 'ACTIVE' }, ...(r.entry.department ? { department: { from: null, to: r.entry.department } } : {}) } } })),
          ...plan.creates.filter((e) => insertedByEmail.has(e.email)).map((e): HistoryEntry => ({ organizationId, employeeId: insertedByEmail.get(e.email)!, action: 'CREATED', source: 'IMPORT', actorEmail, changes: { fields: diffFields({}, { firstName: e.firstName, lastName: e.lastName, email: e.email, department: e.department }), ...diffGroups([], e.groupIds, new Map(e.groupIds.map((id) => [id, [...context.groups.manual.values()].find((g) => g.id === id)?.name ?? 'Groupe']))) } })),
        ]);
        await this.groups.refreshDepartmentGroups(organizationId);
        await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
      } catch (error) {
        this.logger.error(`CSV import ${job.id}: follow-up after commit failed`, error instanceof Error ? error.stack : String(error));
      }

      const counts = { create: inserted.length, restore: plan.restores.length, update: plan.updates.length, skip: rowReports.filter((r) => r.action === 'skip').length, invalid: rowReports.filter((r) => r.action === 'invalid').length };
      // "Skipped" (already here, duplicate in the file) is not a failure: only lines that could not be read count as failed.
      const successCount = counts.create + counts.restore + counts.update;
      const failureCount = counts.invalid;
      // FAILED only when not a single line could be read; lines understood but needing nothing (already here) count as understood.
      const status = failureCount === 0 ? 'COMPLETED' : successCount + counts.skip === 0 ? 'FAILED' : 'PARTIAL_FAILURE';
      const notable = rowReports.filter((r) => r.action === 'invalid' || r.action === 'skip');

      const [updatedJob] = await this.database.client
        .update(importJobs)
        .set({
          status, successCount, failureCount,
          errors: notable.slice(0, 200).map((r) => ({ row: r.row, message: r.message, kind: r.action === 'invalid' ? 'invalid' : 'skipped' })),
          completedAt: new Date(),
        })
        .where(eq(importJobs.id, job.id))
        .returning();

      // Breakdown for the audit log only (counts, no personal data).
      return Object.assign(updatedJob, {
        breakdown: { created: counts.create, restored: counts.restore, departmentUpdated: plan.updates.filter((u) => u.department).length, updated: counts.update, skipped: counts.skip, invalid: counts.invalid, courseAssignments: assignments },
        result: { counts, toComplete: plan.counts.toComplete, courseAssignments: assignments, rows: rowReports },
      });
    } catch (error) {
      // The transaction rolled back: nothing from this file was written, so it can simply be imported again.
      const message = error instanceof AppException ? error.message : isSeatLimitError(error) ? "Le nombre de collaborateurs dépasse celui de votre abonnement : aucune ligne n'a été importée." : "L'import a été interrompu par une erreur inattendue : aucune ligne n'a été importée, vous pouvez le relancer.";
      await this.database.client
        .update(importJobs)
        .set({ status: 'FAILED', successCount: 0, failureCount: parsed.totalRows, errors: [{ row: 0, message, kind: 'invalid' }], completedAt: new Date() })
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
