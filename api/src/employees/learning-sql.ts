/**
 * The SQL side of employees/learning-summary.ts: the same predicates ("open", "started", "overdue", "invitation lost") written once for
 * the database, so the list's column, the segments, the sort and the group progress can never disagree with the profile.
 * Plain functions on Drizzle (no Nest): everything is scoped to one organisation and to studio-course assignments (version_id set),
 * exactly as the training reports are.
 */
import { and, eq, inArray, isNotNull, sql, type SQL } from 'drizzle-orm';
import type { DatabaseService } from '../db/database.service';
import { employeeGroups, employees, trainingAssignments } from '../db/schema';
import { summaryFromCounts, type LearningSummary } from './learning-summary';

export type SegmentId = 'overdue' | 'never_started' | 'invite_failed' | 'arrived' | 'no_group' | 'incomplete';
export const SEGMENT_IDS: readonly SegmentId[] = ['overdue', 'never_started', 'invite_failed', 'arrived', 'no_group', 'incomplete'];
/** Segments that read training data — they need `training.view` (and a training module that is on). */
export const TRAINING_SEGMENTS: readonly SegmentId[] = ['overdue', 'never_started', 'invite_failed'];
export const isSegmentId = (value: unknown): value is SegmentId => typeof value === 'string' && (SEGMENT_IDS as readonly string[]).includes(value);
export const ARRIVED_DAYS = 30;
/** What an import leaves for a name the file did not give (employees/import-plan.ts). */
const MISSING_NAME = '—';

const ta = trainingAssignments;
const base = (organizationId: string) => and(eq(ta.organizationId, organizationId), isNotNull(ta.versionId))!;
/** A timestamp WITHOUT time zone holds UTC wall-clock time in this schema; an ISO string with a Z cast to `timestamp` keeps exactly that. */
const at = (date: Date) => sql`${date.toISOString()}::timestamp`;
const open = sql`${ta.status} <> 'COMPLETED'`;
const started = sql`(${ta.status} <> 'ASSIGNED' or ${ta.startedAt} is not null)`;

/** The summaries of these people, in ONE grouped query (never one per person). People with no assignment are absent from the map. */
export async function loadLearningSummaries(database: DatabaseService, organizationId: string, employeeIds: string[], now: Date): Promise<Map<string, LearningSummary>> {
  const result = new Map<string, LearningSummary>();
  if (employeeIds.length === 0) return result;
  const rows = await database.client
    .select({
      employeeId: ta.employeeId,
      assigned: sql<number>`count(*)::int`,
      completed: sql<number>`(count(*) filter (where ${ta.status} = 'COMPLETED'))::int`,
      started: sql<number>`(count(*) filter (where ${started}))::int`,
      notStarted: sql<number>`(count(*) filter (where ${open} and not ${started}))::int`,
      overdue: sql<number>`(count(*) filter (where ${open} and ${ta.dueAt} < ${at(now)}))::int`,
      inviteFailed: sql<number>`(count(*) filter (where ${open} and ${ta.inviteStatus} = 'FAILED'))::int`,
      nextDueAt: sql<Date | null>`min(${ta.dueAt}) filter (where ${open} and ${ta.dueAt} >= ${at(now)})`,
      lastActivityAt: sql<Date | null>`greatest(max(${ta.startedAt}), max(${ta.completedAt}))`,
    })
    .from(ta)
    .where(and(base(organizationId), inArray(ta.employeeId, employeeIds)))
    .groupBy(ta.employeeId);
  for (const r of rows) {
    result.set(r.employeeId, summaryFromCounts({
      assigned: Number(r.assigned), completed: Number(r.completed), started: Number(r.started), notStarted: Number(r.notStarted),
      overdue: Number(r.overdue), inviteFailed: Number(r.inviteFailed),
      nextDueAt: r.nextDueAt ? toDate(r.nextDueAt) : null, lastActivityAt: r.lastActivityAt ? toDate(r.lastActivityAt) : null,
    }));
  }
  return result;
}

/** Raw `sql` aggregates come back as strings for timestamp-without-zone: read them as the UTC instants they are. */
function toDate(value: Date | string): Date {
  if (value instanceof Date) return value;
  return new Date(/[zZ]|[+-]\d{2}(:?\d{2})?$/.test(value) ? value : `${value.replace(' ', 'T')}Z`);
}

/** Employee condition for one segment. The caller adds "active, not archived": segments only ever describe active people. */
export function segmentCondition(database: DatabaseService, organizationId: string, segment: SegmentId, context: { now: Date; organizationUsesDepartments: boolean }): SQL {
  const db = database.client;
  switch (segment) {
    case 'overdue':
      return inArray(employees.id, db.select({ id: ta.employeeId }).from(ta).where(and(base(organizationId), open, isNotNull(ta.dueAt), sql`${ta.dueAt} < ${at(context.now)}`)));
    case 'invite_failed':
      return inArray(employees.id, db.select({ id: ta.employeeId }).from(ta).where(and(base(organizationId), open, eq(ta.inviteStatus, 'FAILED'))));
    case 'never_started':
      return inArray(employees.id, db.select({ id: ta.employeeId }).from(ta).where(base(organizationId)).groupBy(ta.employeeId).having(sql`count(*) filter (where ${started}) = 0`));
    case 'arrived':
      return sql`${employees.createdAt} >= ${at(new Date(context.now.getTime() - ARRIVED_DAYS * 86_400_000))}`;
    case 'no_group':
      return sql`not exists (select 1 from ${employeeGroups} eg where eg.employee_id = ${employees.id})`;
    case 'incomplete':
      return context.organizationUsesDepartments
        ? sql`(${employees.firstName} in (${MISSING_NAME}, '') or ${employees.lastName} in (${MISSING_NAME}, '') or ${employees.department} is null)`
        : sql`(${employees.firstName} in (${MISSING_NAME}, '') or ${employees.lastName} in (${MISSING_NAME}, ''))`;
  }
}

/** How many unfinished courses are overdue for a person, as a sort key ("most late first"). */
export function overdueSortKey(organizationId: string, now: Date): SQL {
  return sql`(select count(*) from ${ta} a where a.employee_id = ${employees.id} and a.organization_id = ${organizationId} and a.version_id is not null and a.status <> 'COMPLETED' and a.due_at < ${at(now)})`;
}
