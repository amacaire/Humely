import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, inArray, isNotNull, isNull, ne, or, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { employeeGroups, employees, groups } from '../db/schema';
import { leaderboardCachePrefix } from '../gamification/gamification.service';
import { departmentKey, normalizeDepartment, planDepartmentMemberships, summarizeDepartments } from './department-rules';
import { EmployeeHistoryService, type HistoryEntry } from '../employees/history/employee-history.service';

/** A unique index refused the write: a group with this name (or automatic group for this department) was created meanwhile —
 * the check before the write can't close that window, the index does. Turned into the same 409 the check gives. */
function conflictFromUniqueIndex(error: unknown): ConflictException | null {
  const e = error as { code?: string; constraint?: string; cause?: { code?: string; constraint?: string } };
  const code = e?.code ?? e?.cause?.code;
  if (code !== '23505') return null;
  const constraint = e?.constraint ?? e?.cause?.constraint ?? '';
  return new ConflictException(constraint.includes('department') ? 'Un groupe automatique existe déjà pour ce département.' : 'Un groupe porte déjà ce nom.');
}

/** Runs a write, turning a unique-index refusal into a 409. */
async function uniquely<T>(write: () => Promise<T>): Promise<T> {
  try {
    return await write();
  } catch (error) {
    throw conflictFromUniqueIndex(error) ?? error;
  }
}

@Injectable()
export class GroupsService {
  constructor(private readonly database: DatabaseService, private readonly cache: CacheService, private readonly history: EmployeeHistoryService) {}

  async list(organizationId: string) {
    const rows = await this.database.client
      .select({
        id: groups.id,
        name: groups.name,
        departmentRule: groups.departmentRule,
        createdAt: groups.createdAt,
        memberCount: count(employeeGroups.employeeId),
      })
      .from(groups)
      .leftJoin(employeeGroups, eq(employeeGroups.groupId, groups.id))
      .where(eq(groups.organizationId, organizationId))
      .groupBy(groups.id)
      .orderBy(groups.name);

    return rows.map((row) => ({ ...row, memberCount: Number(row.memberCount) }));
  }

  /** Names are unique per organisation, compared without regard to case ("Finance" = "finance"). */
  private async assertNameFree(organizationId: string, name: string, exceptId?: string) {
    const [existing] = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.organizationId, organizationId), sql`lower(${groups.name}) = lower(${name})`, exceptId ? ne(groups.id, exceptId) : undefined));
    if (existing) throw new ConflictException('Un groupe porte déjà ce nom.');
  }

  /** One automatic group per department (compared without regard to case). */
  private async assertDepartmentFree(organizationId: string, department: string) {
    const [existing] = await this.database.client
      .select({ name: groups.name })
      .from(groups)
      .where(and(eq(groups.organizationId, organizationId), sql`lower(${groups.departmentRule}) = lower(${department})`));
    if (existing) throw new ConflictException(`Le groupe automatique « ${existing.name} » existe déjà pour ce département.`);
  }

  /** Creates the group and, when `employeeIds` is given, its first members in the same request. Foreign / erased ids are ignored.
   * With `departmentRule`, it is an automatic group instead: its members are everyone of that department, now and later. */
  /** `scopedIds` (null = unrestricted): the people a member limited to some groups may act on. Anybody else named in `employeeIds` is left out, exactly
   * like an id of another organisation (audit of 2026-12-10: they used to be added, with an entry in their history). */
  async create(organizationId: string, name: string, employeeIds: string[] = [], departmentRule?: string | null, actorEmail?: string, scopedIds: string[] | null = null) {
    await this.assertNameFree(organizationId, name);
    const rule = normalizeDepartment(departmentRule);
    if (departmentRule !== undefined && departmentRule !== null && !rule) throw new BadRequestException('Indiquez le département du groupe automatique.');
    if (rule) {
      await this.assertDepartmentFree(organizationId, rule);
      const [created] = await uniquely(() => this.database.client.insert(groups).values({ organizationId, name, departmentRule: rule }).returning());
      await this.refreshDepartmentGroups(organizationId);
      const [{ total }] = await this.database.client.select({ total: count() }).from(employeeGroups).where(eq(employeeGroups.groupId, created.id));
      return { ...created, memberCount: Number(total) };
    }
    const [created] = await uniquely(() => this.database.client.insert(groups).values({ organizationId, name }).returning());

    let memberCount = 0;
    const allowed = scopedIds === null ? null : new Set(scopedIds);
    const named = [...new Set(employeeIds)].filter((id) => allowed === null || allowed.has(id));
    if (named.length > 0) {
      const valid = await this.database.client
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), inArray(employees.id, named)));
      if (valid.length > 0) {
        await this.database.client.insert(employeeGroups).values(valid.map((e) => ({ employeeId: e.id, groupId: created.id }))).onConflictDoNothing();
        await this.history.record(valid.map((e) => ({ organizationId, employeeId: e.id, action: 'GROUPS_CHANGED' as const, source: 'USER' as const, actorEmail, changes: { groupsAdded: [{ id: created.id, name: created.name }] } })));
      }
      memberCount = valid.length;
    }
    // Team rankings count members: drop them so the new team shows up at once.
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { ...created, memberCount };
  }

  async rename(organizationId: string, id: string, name: string) {
    const [existing] = await this.database.client.select({ id: groups.id }).from(groups).where(and(eq(groups.id, id), eq(groups.organizationId, organizationId)));
    if (!existing) throw new NotFoundException('Groupe introuvable.');
    await this.assertNameFree(organizationId, name, id);
    const [updated] = await uniquely(() => this.database.client.update(groups).set({ name }).where(eq(groups.id, id)).returning());
    return updated;
  }

  async delete(organizationId: string, id: string, actorEmail?: string) {
    const [existing] = await this.database.client
      .select({ id: groups.id, name: groups.name })
      .from(groups)
      .where(and(eq(groups.id, id), eq(groups.organizationId, organizationId)));

    if (!existing) {
      throw new NotFoundException('Groupe introuvable.');
    }

    // Its members lose it: say so in each one's history (the group itself no longer exists to tell).
    const members = await this.database.client.select({ employeeId: employeeGroups.employeeId }).from(employeeGroups).where(eq(employeeGroups.groupId, id));
    await this.database.client.delete(groups).where(eq(groups.id, id));
    await this.history.record(members.map((m) => ({ organizationId, employeeId: m.employeeId, action: 'GROUPS_CHANGED' as const, source: 'USER' as const, actorEmail, changes: { groupsRemoved: [{ id, name: existing.name }], reason: 'GROUP_DELETED' } })));
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    return { id, deleted: true };
  }

  /** One automatic group per department given, named after it. A department that already has its group, or whose name is
   * taken by another group, is reported rather than failing the whole request. */
  async createFromDepartments(organizationId: string, departments: string[], actorEmail?: string) {
    const created: Array<{ id: string; name: string; memberCount: number }> = [];
    const skipped: Array<{ department: string; reason: string }> = [];
    const seen = new Set<string>();
    for (const raw of departments) {
      const department = normalizeDepartment(raw);
      const key = departmentKey(department);
      if (!department || !key || seen.has(key)) continue;
      seen.add(key);
      try {
        const group = await this.create(organizationId, department.slice(0, 120), [], department, actorEmail);
        created.push({ id: group.id, name: group.name, memberCount: group.memberCount });
      } catch (error) {
        skipped.push({ department, reason: error instanceof Error ? error.message : 'Création impossible' });
      }
    }
    return { created, skipped };
  }

  /** The departments of the organisation's people, how many people each, and its automatic group when there is one. */
  async departments(organizationId: string) {
    const [people, ruleGroups] = await Promise.all([
      this.database.client.select({ department: employees.department }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), isNotNull(employees.department))),
      this.database.client.select({ id: groups.id, name: groups.name, departmentRule: groups.departmentRule }).from(groups).where(and(eq(groups.organizationId, organizationId), isNotNull(groups.departmentRule))),
    ]);
    const groupByKey = new Map(ruleGroups.map((g) => [departmentKey(g.departmentRule), { id: g.id, name: g.name }]));
    return summarizeDepartments(people.map((p) => p.department)).map((d) => ({ ...d, group: groupByKey.get(departmentKey(d.department)) ?? null }));
  }

  /**
   * Brings every automatic group of the organisation in line with the people's departments (see planDepartmentMemberships).
   * Called after anything that can change a department or create such a group: employee create/update/import, directory sync.
   * Cheap and idempotent; hand-managed groups are never touched.
   */
  async refreshDepartmentGroups(organizationId: string): Promise<{ added: number; removed: number }> {
    const ruleGroups = await this.database.client
      .select({ id: groups.id, name: groups.name, departmentRule: groups.departmentRule })
      .from(groups)
      .where(and(eq(groups.organizationId, organizationId), isNotNull(groups.departmentRule)));
    if (ruleGroups.length === 0) return { added: 0, removed: 0 };
    const ruleIds = ruleGroups.map((g) => g.id);
    const [people, current] = await Promise.all([
      this.database.client.select({ id: employees.id, department: employees.department }).from(employees).where(and(eq(employees.organizationId, organizationId), isNotNull(employees.department))),
      this.database.client.select({ employeeId: employeeGroups.employeeId, groupId: employeeGroups.groupId }).from(employeeGroups).where(inArray(employeeGroups.groupId, ruleIds)),
    ]);
    const plan = planDepartmentMemberships(people, ruleGroups as Array<{ id: string; departmentRule: string }>, current);
    if (plan.remove.length > 0) {
      await this.database.client.delete(employeeGroups).where(or(...plan.remove.map((m) => and(eq(employeeGroups.employeeId, m.employeeId), eq(employeeGroups.groupId, m.groupId))))!);
    }
    if (plan.add.length > 0) {
      for (let i = 0; i < plan.add.length; i += 1000) {
        await this.database.client.insert(employeeGroups).values(plan.add.slice(i, i + 1000)).onConflictDoNothing();
      }
    }
    if (plan.add.length + plan.remove.length > 0) {
      // One history line per person, saying which department group they joined or left — and that the rule did it.
      const nameOf = new Map(ruleGroups.map((g) => [g.id, g.name]));
      const byEmployee = new Map<string, HistoryEntry>();
      const entryFor = (employeeId: string) => {
        let entry = byEmployee.get(employeeId);
        if (!entry) { entry = { organizationId, employeeId, action: 'GROUPS_CHANGED', source: 'AUTOMATIC', changes: { groupsAdded: [], groupsRemoved: [], reason: 'DEPARTMENT_RULE' } }; byEmployee.set(employeeId, entry); }
        return entry;
      };
      for (const m of plan.add) entryFor(m.employeeId).changes!.groupsAdded!.push({ id: m.groupId, name: nameOf.get(m.groupId) ?? 'Groupe' });
      for (const m of plan.remove) entryFor(m.employeeId).changes!.groupsRemoved!.push({ id: m.groupId, name: nameOf.get(m.groupId) ?? 'Groupe' });
      await this.history.record([...byEmployee.values()]);
      await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    }
    return { added: plan.add.length, removed: plan.remove.length };
  }

  /** Ids of the organisation's automatic groups among `groupIds`. */
  async automaticGroupIds(organizationId: string, groupIds: string[]): Promise<Set<string>> {
    if (groupIds.length === 0) return new Set();
    const rows = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(and(eq(groups.organizationId, organizationId), inArray(groups.id, groupIds), isNotNull(groups.departmentRule)));
    return new Set(rows.map((r) => r.id));
  }

  /** Members of an automatic group follow the department: adding or removing someone by hand is refused, with the way to do it. */
  async assertManualGroups(organizationId: string, groupIds: string[]) {
    if ((await this.automaticGroupIds(organizationId, groupIds)).size > 0) {
      throw new BadRequestException('Les membres d’un groupe automatique suivent leur département : modifiez le département de la personne (ou dans l’annuaire) plutôt que le groupe.');
    }
  }

  /** Validates that the given group ids belong to the organization; throws otherwise. */
  async assertOwnership(organizationId: string, groupIds: string[]) {
    if (groupIds.length === 0) return;
    const rows = await this.database.client
      .select({ id: groups.id })
      .from(groups)
      .where(eq(groups.organizationId, organizationId));
    const validIds = new Set(rows.map((row) => row.id));
    const invalid = groupIds.filter((id) => !validIds.has(id));
    if (invalid.length > 0) {
      throw new NotFoundException('Un ou plusieurs groupes sont introuvables.');
    }
  }
}
