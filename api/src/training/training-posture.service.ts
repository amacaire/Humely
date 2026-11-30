import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import { DatabaseService } from '../db/database.service';
import { employeeGroups, employees, groups, trainingAssignments } from '../db/schema';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { SAMPLE_POLICY } from '../reports/reliability';
import { emptyWindow, postureRange, visibleGroups, type PostureGroupRow, type PosturePeriodKey, type PostureWindow } from './training-posture';

const NO_ONE = ['00000000-0000-0000-0000-000000000000'];

/**
 * The Academy figures the global report needs, over the SAME period and group as every other module of it. Read-only aggregates: nobody is named.
 * The organisation comes from the session; `scopedIds` is the reader's own groups when their membership is limited to some (null: everyone).
 * Only active, non-erased people count — an assignment of someone who left says nothing about today's posture.
 */
@Injectable()
export class TrainingPostureService {
  constructor(private readonly database: DatabaseService, private readonly privacy: PrivacySettingsService) {}

  private get db() { return this.database.client; }

  async getPosture(organizationId: string, period: PosturePeriodKey, groupId: string | undefined, scopedIds: string[] | null, now = new Date()) {
    const range = postureRange(period, now);
    const minGroupSize = await this.privacy.minGroupSize(organizationId);

    // The people in scope: everyone active, narrowed by the group filter and by the reader's own groups.
    const active = and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'));
    let memberIds: string[] | null = scopedIds;
    if (groupId) {
      const rows = await this.db
        .select({ id: employeeGroups.employeeId })
        .from(employeeGroups)
        .innerJoin(groups, and(eq(groups.id, employeeGroups.groupId), eq(groups.organizationId, organizationId)))
        .where(eq(employeeGroups.groupId, groupId));
      const inGroup = rows.map((r) => r.id);
      memberIds = memberIds === null ? inGroup : inGroup.filter((id) => new Set(memberIds).has(id));
    }
    const inScope = memberIds === null ? undefined : inArray(employees.id, memberIds.length > 0 ? memberIds : NO_ONE);

    const [{ population }] = await this.db.select({ population: sql<number>`count(*)::int` }).from(employees).where(and(active, inScope));

    const inWindow = (column: AnyPgColumn, from: Date, to: Date) => sql`${column} >= ${from.toISOString()} and ${column} < ${to.toISOString()}`;
    const windowOf = (from: Date, to: Date) => ({
      assigned: sql<number>`count(*) filter (where ${inWindow(trainingAssignments.createdAt, from, to)})::int`,
      cohortCompleted: sql<number>`count(*) filter (where ${inWindow(trainingAssignments.createdAt, from, to)} and ${trainingAssignments.status} = 'COMPLETED')::int`,
      completed: sql<number>`count(*) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, from, to)})::int`,
      trainedPeople: sql<number>`count(distinct ${trainingAssignments.employeeId}) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, from, to)})::int`,
      avgScore: sql<number | null>`round(avg(${trainingAssignments.score}) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, from, to)} and ${trainingAssignments.score} is not null))::int`,
      scored: sql<number>`count(*) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, from, to)} and ${trainingAssignments.score} is not null)::int`,
    });
    const cur = windowOf(range.from, range.to);
    const prev = windowOf(range.previousFrom, range.previousTo);
    const [row] = await this.db
      .select({
        cur_assigned: cur.assigned, cur_cohort: cur.cohortCompleted, cur_completed: cur.completed, cur_trained: cur.trainedPeople, cur_avg: cur.avgScore, cur_scored: cur.scored,
        prev_assigned: prev.assigned, prev_cohort: prev.cohortCompleted, prev_completed: prev.completed, prev_trained: prev.trainedPeople, prev_avg: prev.avgScore, prev_scored: prev.scored,
        open: sql<number>`count(*) filter (where ${trainingAssignments.status} <> 'COMPLETED')::int`,
        overdue: sql<number>`count(*) filter (where ${trainingAssignments.status} <> 'COMPLETED' and ${trainingAssignments.dueAt} is not null and ${trainingAssignments.dueAt} < ${now.toISOString()})::int`,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), active, inScope));

    const win = (prefix: 'cur' | 'prev'): PostureWindow => row ? ({
      assigned: row[`${prefix}_assigned`], cohortCompleted: row[`${prefix}_cohort`], completed: row[`${prefix}_completed`],
      trainedPeople: row[`${prefix}_trained`], avgScore: row[`${prefix}_avg`], scored: row[`${prefix}_scored`],
    }) : emptyWindow();

    // Per group (only when the report covers the whole organisation and the reader sees everyone): the same measures, listed above the threshold only.
    let groupRows: PostureGroupRow[] | null = null;
    if (!groupId && scopedIds === null) {
      const found = await this.db
        .select({
          groupId: groups.id, name: groups.name,
          people: sql<number>`count(distinct ${employees.id})::int`,
          trainedPeople: sql<number>`count(distinct ${trainingAssignments.employeeId}) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, range.from, range.to)})::int`,
          assigned: sql<number>`count(${trainingAssignments.id}) filter (where ${inWindow(trainingAssignments.createdAt, range.from, range.to)})::int`,
          completed: sql<number>`count(${trainingAssignments.id}) filter (where ${trainingAssignments.status} = 'COMPLETED' and ${inWindow(trainingAssignments.completedAt, range.from, range.to)})::int`,
        })
        .from(groups)
        .innerJoin(employeeGroups, eq(employeeGroups.groupId, groups.id))
        .innerJoin(employees, and(eq(employees.id, employeeGroups.employeeId), active))
        .leftJoin(trainingAssignments, and(eq(trainingAssignments.employeeId, employees.id), eq(trainingAssignments.organizationId, organizationId)))
        .where(eq(groups.organizationId, organizationId))
        .groupBy(groups.id, groups.name);
      groupRows = visibleGroups(found.map((g) => ({ ...g })), minGroupSize);
    }

    return {
      period: { key: period, days: range.days, from: range.from.toISOString(), to: range.to.toISOString(), previousFrom: range.previousFrom.toISOString(), previousTo: range.previousTo.toISOString() },
      scope: { groupId: groupId ?? null, restricted: scopedIds !== null },
      minGroupSize,
      /** The server's sample policy (reports/reliability.ts): what is too small to be compared. */
      samplePolicy: SAMPLE_POLICY,
      population: Number(population ?? 0),
      current: win('cur'),
      previous: win('prev'),
      open: Number(row?.open ?? 0),
      overdue: Number(row?.overdue ?? 0),
      groups: groupRows,
    };
  }
}
