import { Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { awarenessPrograms, campaigns, employeeGroups, employees, groups, trainingAssignments, trainingModules } from '../db/schema';
import { loadLearningSummaries } from './learning-sql';
import { assignmentLine, assignmentOrigin, isOverdue, summarizeAssignments, type AssignmentFact, type LearningSummary } from './learning-summary';

/**
 * What the Employees pages know about training, per person and per group: read-only, every query scoped to one organisation, and built
 * on the same definitions as the segments (learning-summary.ts / learning-sql.ts). Callers check `training.view` and the group scope first.
 */
@Injectable()
export class EmployeeLearningService {
  constructor(private readonly database: DatabaseService) {}

  summaries(organizationId: string, employeeIds: string[], now = new Date()) {
    return loadLearningSummaries(this.database, organizationId, employeeIds, now);
  }

  /**
   * The Formations tab of one person: each Studio course with its dates, deadline, origin and invitation state, and the summary that
   * goes with them. `legacy` holds the older, pre-Studio assignments (no deadline, no invitation) so nothing of the history is lost.
   * Origin is only what the data records: a program, a simulation, or "manual" (which also covers courses handed out at arrival).
   */
  async trainingsOf(organizationId: string, employeeId: string, now = new Date()) {
    const rows = await this.database.client
      .select({
        assignmentId: trainingAssignments.id, trainingId: trainingAssignments.trainingId, title: trainingModules.title,
        status: trainingAssignments.status, score: trainingAssignments.score, versionId: trainingAssignments.versionId,
        assignedAt: trainingAssignments.createdAt, startedAt: trainingAssignments.startedAt, completedAt: trainingAssignments.completedAt, dueAt: trainingAssignments.dueAt,
        inviteStatus: trainingAssignments.inviteStatus, inviteSentAt: trainingAssignments.inviteSentAt, inviteError: trainingAssignments.inviteError, reminderSentAt: trainingAssignments.reminderSentAt,
        programId: trainingAssignments.programId, campaignId: trainingAssignments.campaignId,
        programName: awarenessPrograms.name, campaignName: campaigns.name,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .leftJoin(awarenessPrograms, and(eq(awarenessPrograms.id, trainingAssignments.programId), eq(awarenessPrograms.organizationId, organizationId)))
      .leftJoin(campaigns, and(eq(campaigns.id, trainingAssignments.campaignId), eq(campaigns.organizationId, organizationId)))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId)))
      .orderBy(desc(trainingAssignments.createdAt));

    const iso = (d: Date | null) => (d ? d.toISOString() : null);
    const studio = rows.filter((r) => r.versionId !== null);
    const items = studio.map((r) => {
      const fact: AssignmentFact = { status: r.status, startedAt: r.startedAt, completedAt: r.completedAt, dueAt: r.dueAt, inviteStatus: r.inviteStatus };
      const kind = assignmentOrigin(r);
      const last = [r.startedAt, r.completedAt].filter((d): d is Date => d !== null).sort((a, b) => b.getTime() - a.getTime())[0] ?? null;
      return {
        assignmentId: r.assignmentId, trainingId: r.trainingId, title: r.title,
        status: assignmentLine(fact, now), score: r.score,
        assignedAt: r.assignedAt.toISOString(), dueAt: iso(r.dueAt), startedAt: iso(r.startedAt), completedAt: iso(r.completedAt), lastActivityAt: iso(last),
        overdueDays: isOverdue(fact, now) ? Math.max(1, Math.floor((now.getTime() - r.dueAt!.getTime()) / 86_400_000)) : 0,
        origin: { kind, name: kind === 'PROGRAM' ? r.programName : kind === 'CAMPAIGN' ? r.campaignName : null },
        invite: { status: r.inviteStatus, sentAt: iso(r.inviteSentAt), error: r.inviteStatus === 'FAILED' ? r.inviteError : null },
        reminderSentAt: iso(r.reminderSentAt),
      };
    });
    const summary = summarizeAssignments(studio.map((r) => ({ status: r.status, startedAt: r.startedAt, completedAt: r.completedAt, dueAt: r.dueAt, inviteStatus: r.inviteStatus })), now);
    const legacy = rows.filter((r) => r.versionId === null).map((r) => ({ trainingId: r.trainingId, title: r.title, status: r.status, score: r.score, assignedAt: r.assignedAt.toISOString(), completedAt: iso(r.completedAt) }));
    return { summary, items, legacy };
  }

  /**
   * How a group stands: its ACTIVE members (a person on pause or gone is not "behind"), each told apart by their situation, and the
   * share of assigned courses completed. `scopedIds` narrows the members for a member limited to some groups.
   */
  async groupProgress(organizationId: string, groupId: string, scopedIds: string[] | null, now = new Date()) {
    const [group] = await this.database.client.select({ id: groups.id }).from(groups).where(and(eq(groups.id, groupId), eq(groups.organizationId, organizationId)));
    if (!group) throw new NotFoundException('Groupe introuvable.');
    const members = await this.database.client
      .select({ id: employees.id })
      .from(employeeGroups)
      .innerJoin(employees, eq(employees.id, employeeGroups.employeeId))
      .where(and(eq(employeeGroups.groupId, groupId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), scopedIds === null ? undefined : inArray(employees.id, scopedIds.length > 0 ? scopedIds : ['00000000-0000-0000-0000-000000000000'])));
    const ids = members.map((m) => m.id);
    const byPerson = await this.summaries(organizationId, ids, now);
    const people = { total: ids.length, upToDate: 0, inProgress: 0, neverStarted: 0, overdue: 0, inviteFailed: 0, none: 0 };
    let assigned = 0;
    let completed = 0;
    for (const id of ids) {
      const s: LearningSummary | undefined = byPerson.get(id);
      if (!s || s.state === 'NONE') { people.none += 1; continue; }
      assigned += s.assigned;
      completed += s.completed;
      if (s.state === 'UP_TO_DATE') people.upToDate += 1;
      else if (s.state === 'IN_PROGRESS') people.inProgress += 1;
      else if (s.state === 'NEVER_STARTED') people.neverStarted += 1;
      else if (s.state === 'OVERDUE') people.overdue += 1;
      else people.inviteFailed += 1;
    }
    return { groupId, people, assigned, completed, completionRate: assigned > 0 ? Math.round((completed / assigned) * 100) : null };
  }
}
