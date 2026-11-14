/**
 * The training situation of one person, from their course assignments — pure rules (no Nest, no database), shared by the Employees list,
 * the profile band, the segments and the export so that one definition decides "overdue", "never started" and "up to date" everywhere.
 *
 *   open        — not COMPLETED (an assignment to retake counts as open)
 *   started     — status is not ASSIGNED, or a start date is set (a completed course was started)
 *   overdue     — open AND a due date that is in the past (no due date → never overdue: nobody can be late for a deadline nobody set)
 *   invite lost — open AND the e-mail could not be delivered
 *
 * The SQL of employees/learning-sql.ts expresses the very same predicates; this file is what the tests pin down.
 */

import { zonedWallClockToUtc } from '../common/zoned-time';

export type AssignmentStatus = 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
export type InviteStatus = 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED';

export type AssignmentFact = {
  status: AssignmentStatus;
  startedAt: Date | null;
  completedAt: Date | null;
  dueAt: Date | null;
  inviteStatus: InviteStatus;
};

export type LearningState = 'NONE' | 'UP_TO_DATE' | 'IN_PROGRESS' | 'NEVER_STARTED' | 'OVERDUE' | 'INVITE_FAILED';

export type LearningCounts = {
  assigned: number;
  completed: number;
  started: number;
  notStarted: number;
  overdue: number;
  inviteFailed: number;
  nextDueAt: Date | null;
  lastActivityAt: Date | null;
};

export type LearningSummary = {
  state: LearningState;
  assigned: number;
  completed: number;
  notStarted: number;
  overdue: number;
  inviteFailed: number;
  nextDueAt: string | null;
  lastActivityAt: string | null;
};

export const isOpen = (a: Pick<AssignmentFact, 'status'>) => a.status !== 'COMPLETED';
export const hasStarted = (a: Pick<AssignmentFact, 'status' | 'startedAt'>) => a.status !== 'ASSIGNED' || a.startedAt !== null;
export const isOverdue = (a: Pick<AssignmentFact, 'status' | 'dueAt'>, now: Date) => isOpen(a) && a.dueAt !== null && a.dueAt.getTime() < now.getTime();

/** Overdue first (the thing to act on), then a lost invitation (nothing can happen until it is fixed), then the progress. */
export function learningState(c: Pick<LearningCounts, 'assigned' | 'completed' | 'started' | 'overdue' | 'inviteFailed'>): LearningState {
  if (c.assigned === 0) return 'NONE';
  if (c.overdue > 0) return 'OVERDUE';
  if (c.inviteFailed > 0) return 'INVITE_FAILED';
  if (c.completed >= c.assigned) return 'UP_TO_DATE';
  if (c.started === 0) return 'NEVER_STARTED';
  return 'IN_PROGRESS';
}

export function summaryFromCounts(c: LearningCounts): LearningSummary {
  return {
    state: learningState(c),
    assigned: c.assigned, completed: c.completed, notStarted: c.notStarted, overdue: c.overdue, inviteFailed: c.inviteFailed,
    nextDueAt: c.nextDueAt ? c.nextDueAt.toISOString() : null,
    lastActivityAt: c.lastActivityAt ? c.lastActivityAt.toISOString() : null,
  };
}

export const EMPTY_LEARNING: LearningSummary = summaryFromCounts({ assigned: 0, completed: 0, started: 0, notStarted: 0, overdue: 0, inviteFailed: 0, nextDueAt: null, lastActivityAt: null });

/** The reference implementation, on the assignments themselves. */
export function summarizeAssignments(facts: AssignmentFact[], now: Date): LearningSummary {
  let nextDue: Date | null = null;
  let lastActivity: Date | null = null;
  const later = (a: Date | null, b: Date | null) => (a && b ? (a.getTime() >= b.getTime() ? a : b) : a ?? b);
  const counts: LearningCounts = { assigned: facts.length, completed: 0, started: 0, notStarted: 0, overdue: 0, inviteFailed: 0, nextDueAt: null, lastActivityAt: null };
  for (const a of facts) {
    if (a.status === 'COMPLETED') counts.completed += 1;
    if (hasStarted(a)) counts.started += 1;
    if (isOpen(a) && !hasStarted(a)) counts.notStarted += 1;
    if (isOverdue(a, now)) counts.overdue += 1;
    if (isOpen(a) && a.inviteStatus === 'FAILED') counts.inviteFailed += 1;
    if (isOpen(a) && a.dueAt && a.dueAt.getTime() >= now.getTime() && (!nextDue || a.dueAt.getTime() < nextDue.getTime())) nextDue = a.dueAt;
    lastActivity = later(lastActivity, later(a.startedAt, a.completedAt));
  }
  return summaryFromCounts({ ...counts, nextDueAt: nextDue, lastActivityAt: lastActivity });
}

/**
 * A deadline entered as a calendar day ("2026-12-15") ends with that day in the organisation's time zone: 23:59:59 local time, which is the first
 * instant of the next local day minus one second — right on the days the clocks change as well. `null` when the text is not a real date.
 */
export function endOfDueDate(dueDate: string, timeZone: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dueDate);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) return null;
  return new Date(zonedWallClockToUtc(year, month, day + 1, 0, 0, timeZone).getTime() - 1000);
}

export type OriginKind = 'PROGRAM' | 'CAMPAIGN' | 'MANUAL';
/** Where an assignment comes from, only as far as the data says so: a program, a simulation that triggered it, or a manual assignment (which also covers courses handed out at arrival — nothing records that). */
export function assignmentOrigin(row: { programId: string | null; campaignId: string | null }): OriginKind {
  if (row.programId) return 'PROGRAM';
  if (row.campaignId) return 'CAMPAIGN';
  return 'MANUAL';
}

/** The state of one assignment, for the profile's Formations tab. */
export type AssignmentLine = 'COMPLETED' | 'OVERDUE' | 'INVITE_FAILED' | 'NOT_STARTED' | 'IN_PROGRESS' | 'RETAKE_REQUIRED';
export function assignmentLine(a: AssignmentFact, now: Date): AssignmentLine {
  if (a.status === 'COMPLETED') return 'COMPLETED';
  if (isOverdue(a, now)) return 'OVERDUE';
  if (a.inviteStatus === 'FAILED') return 'INVITE_FAILED';
  if (a.status === 'RETAKE_REQUIRED') return 'RETAKE_REQUIRED';
  return hasStarted(a) ? 'IN_PROGRESS' : 'NOT_STARTED';
}
