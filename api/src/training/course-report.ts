// Pure aggregation of Studio-course results for the "Rapport de formation" page (users tab, courses tab, CSV). Kept free of any
// DB/Nest import so the exact definitions of every column are unit-tested.

export type AssignmentRow = {
  assignmentId: string;
  employeeId: string;
  employeeName: string;
  trainingId: string;
  trainingTitle: string;
  trainingCategory: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
  createdAt: Date;
  startedAt: Date | null;
  completedAt: Date | null;
  bestScore: number | null;
  attemptCount: number;
  inviteStatus?: 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED';
  inviteSentAt?: Date | null;
  inviteError?: string | null;
  /** The deadline set when the course was assigned (null: none). A COMPLETED assignment is never late. */
  dueAt?: Date | null;
  // Latest sign of life on this assignment (last attempt start/finish, start or completion); null while nothing happened.
  lastActivityAt: Date | null;
};

export type ReportLine = {
  id: string;
  name: string;
  assigned: number;
  startedCount: number;
  completedCount: number;
  startedPercent: number;
  completedPercent: number;
  avgMsFromStart: number | null;
  avgMsFromAssignment: number | null;
  totalRetries: number;
  avgRetries: number;
  avgScore: number | null;
  lastActivityAt: string | null;
  /** Assignments past their deadline and not completed yet (0 when no deadline was set). */
  overdueCount: number;
};

const avg = (values: number[]) => (values.length === 0 ? null : values.reduce((a, b) => a + b, 0) / values.length);
const pct = (part: number, total: number) => (total === 0 ? 0 : Math.round((100 * part) / total));

export function aggregate(id: string, name: string, rows: AssignmentRow[], now: Date = new Date()): ReportLine {
  const started = rows.filter((r) => r.attemptCount > 0 || r.status !== 'ASSIGNED');
  const completed = rows.filter((r) => r.status === 'COMPLETED');
  // A "new attempt" is any attempt after the first one.
  const totalRetries = rows.reduce((sum, r) => sum + Math.max(r.attemptCount - 1, 0), 0);
  const scored = rows.map((r) => r.bestScore).filter((s): s is number => s !== null);
  const fromStart = completed.filter((r) => r.startedAt && r.completedAt).map((r) => r.completedAt!.getTime() - r.startedAt!.getTime());
  const fromAssignment = completed.filter((r) => r.completedAt).map((r) => r.completedAt!.getTime() - r.createdAt.getTime());
  const avgScore = avg(scored);
  return {
    id,
    name,
    assigned: rows.length,
    startedCount: started.length,
    completedCount: completed.length,
    startedPercent: pct(started.length, rows.length),
    completedPercent: pct(completed.length, rows.length),
    avgMsFromStart: avg(fromStart),
    avgMsFromAssignment: avg(fromAssignment),
    totalRetries,
    avgRetries: started.length === 0 ? 0 : Math.round((10 * totalRetries) / started.length) / 10,
    avgScore: avgScore === null ? null : Math.round(avgScore),
    lastActivityAt: lastActivity(rows),
    overdueCount: rows.filter((r) => isOverdue(r, now)).length,
  };
}

/** Past its deadline and not finished: the only lateness the report states (no deadline, no lateness). */
export function isOverdue(row: Pick<AssignmentRow, 'status' | 'dueAt'>, now: Date = new Date()): boolean {
  return row.status !== 'COMPLETED' && !!row.dueAt && row.dueAt.getTime() < now.getTime();
}

function lastActivity(rows: AssignmentRow[]): string | null {
  const times = rows.map((r) => r.lastActivityAt?.getTime()).filter((t): t is number => t !== undefined);
  return times.length === 0 ? null : new Date(Math.max(...times)).toISOString();
}

/** One line per KEY, including keys with no assignment at all (a person nobody assigned anything to, a published course nobody has
 * been given yet) — the report is a follow-up list, so an empty line ("0 assigned") is information, not noise. */
function groupBy(rows: AssignmentRow[], key: (r: AssignmentRow) => string, label: (r: AssignmentRow) => string, known: Array<{ id: string; name: string }>): ReportLine[] {
  const groups = new Map<string, AssignmentRow[]>();
  for (const row of rows) groups.set(key(row), [...(groups.get(key(row)) ?? []), row]);
  const lines = [...groups.entries()].map(([id, group]) => aggregate(id, label(group[0]), group));
  for (const item of known) if (!groups.has(item.id)) lines.push(aggregate(item.id, item.name, []));
  return lines.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

export const usersReport = (rows: AssignmentRow[], people: Array<{ id: string; name: string }> = []) => groupBy(rows, (r) => r.employeeId, (r) => r.employeeName, people);
export const coursesReport = (rows: AssignmentRow[], courses: Array<{ id: string; name: string }> = []) => groupBy(rows, (r) => r.trainingId, (r) => r.trainingTitle, courses);

/** RFC 4180 CSV, with the formula-injection guard used elsewhere for spreadsheet exports (a cell may never start with = + - @). */
export function toCsv(header: string[], lines: Array<Array<string | number | null>>): string {
  const cell = (v: string | number | null) => {
    let text = v === null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
    return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `﻿${[header, ...lines].map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

export type QuestionStat = { questionId: string; prompt: string; kind: string; answered: number; correct: number; correctPercent: number };

/** Per-question success rate across every completed attempt of a course — the one thing the assignment-level reports above can
 * never show: WHICH content is actually confusing people, not just who has/hasn't finished. Scoped to the questions passed in
 * (the caller resolves those from the course's current published version): a question later removed from the content simply
 * produces no line here rather than a stale "0%" for something nobody can even see anymore. Hardest first (lowest % correct),
 * so the thing most worth fixing is what the reader sees first; ties broken by the most-answered (more data, more confidence). */
export function questionStats(
  questions: Array<{ id: string; prompt: string; kind: string }>,
  answerSets: Array<Record<string, { correct: boolean } | undefined>>,
): QuestionStat[] {
  return questions
    .map((q) => {
      const answers = answerSets.map((set) => set[q.id]).filter((a): a is { correct: boolean } => a !== undefined);
      const correct = answers.filter((a) => a.correct).length;
      return { questionId: q.id, prompt: q.prompt, kind: q.kind, answered: answers.length, correct, correctPercent: answers.length === 0 ? 0 : Math.round((100 * correct) / answers.length) };
    })
    .filter((s) => s.answered > 0)
    .sort((a, b) => a.correctPercent - b.correctPercent || b.answered - a.answered);
}

export type DropOff = {
  started: number; completed: number; abandoned: number; completionPercent: number; avgScore: number | null; avgDurationMinutes: number | null;
  /** The unfinished attempts, grouped by the last content opened, the most frequent first. `percent` is of all unfinished attempts. */
  stoppedAt: Array<{ itemId: string; title: string; type: string; count: number; percent: number }>;
  /** Unfinished attempts that never opened any content (or whose last content no longer exists). */
  noProgress: number;
};

/** Where people stop. Pure: attempts in, figures out. An attempt is "abandoned" while it is not completed; the content it stopped at is the last one it
 * opened. No per-person line: only counts, so it can be shown without exposing anyone. */
export function dropOff(
  attempts: Array<{ lastItemId: string | null; completed: boolean; score: number | null; startedAt: Date; completedAt: Date | null }>,
  titles: Map<string, { title: string; type: string }>,
): DropOff {
  const done = attempts.filter((a) => a.completed);
  const open = attempts.filter((a) => !a.completed);
  const counts = new Map<string, number>();
  let noProgress = 0;
  for (const a of open) {
    if (a.lastItemId && titles.has(a.lastItemId)) counts.set(a.lastItemId, (counts.get(a.lastItemId) ?? 0) + 1);
    else noProgress += 1;
  }
  const scored = done.filter((a) => a.score !== null);
  const durations = done.filter((a) => a.completedAt).map((a) => (a.completedAt as Date).getTime() - a.startedAt.getTime());
  return {
    started: attempts.length,
    completed: done.length,
    abandoned: open.length,
    completionPercent: attempts.length === 0 ? 0 : Math.round((100 * done.length) / attempts.length),
    avgScore: scored.length === 0 ? null : Math.round(scored.reduce((sum, a) => sum + (a.score as number), 0) / scored.length),
    avgDurationMinutes: durations.length === 0 ? null : Math.round(durations.reduce((s, d) => s + d, 0) / durations.length / 60_000),
    stoppedAt: [...counts.entries()].map(([itemId, count]) => ({ itemId, title: titles.get(itemId)!.title, type: titles.get(itemId)!.type, count, percent: Math.round((100 * count) / open.length) })).sort((x, y) => y.count - x.count || x.itemId.localeCompare(y.itemId)),
    noProgress,
  };
}

export type StaleAssignment = {
  assignmentId: string; employeeId: string; employeeName: string; trainingId: string; trainingTitle: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'RETAKE_REQUIRED'; createdAt: string; daysSinceAssigned: number; inviteStatus?: AssignmentRow['inviteStatus'];
};

/** Unfinished assignments sitting untouched for at least `thresholdDays` since being handed out — turns the report from "what
 * happened" into "who to nudge next". COMPLETED rows are never stale by definition. Oldest (most overdue) first. */
export function staleAssignments(rows: AssignmentRow[], now: Date, thresholdDays: number): StaleAssignment[] {
  const msThreshold = thresholdDays * 86_400_000;
  return rows
    .filter((r): r is AssignmentRow & { status: 'ASSIGNED' | 'IN_PROGRESS' | 'RETAKE_REQUIRED' } => r.status !== 'COMPLETED' && now.getTime() - r.createdAt.getTime() >= msThreshold)
    .map((r) => ({
      assignmentId: r.assignmentId, employeeId: r.employeeId, employeeName: r.employeeName, trainingId: r.trainingId, trainingTitle: r.trainingTitle,
      status: r.status, createdAt: r.createdAt.toISOString(), daysSinceAssigned: Math.floor((now.getTime() - r.createdAt.getTime()) / 86_400_000), inviteStatus: r.inviteStatus,
    }))
    .sort((a, b) => b.daysSinceAssigned - a.daysSinceAssigned);
}

export type CategoryStat = { category: string; assigned: number; completed: number; completionRate: number; avgScore: number | null };
export type TrendPoint = { period: string; completed: number; avgScore: number | null };
export type ParticipationStat = { done: number; inProgress: number; notStarted: number; total: number; donePercent: number };
export type OverviewReport = {
  /** `scored`: how many assignments carry a score — the denominator of `avgScore` (a completed course with no question has none). */
  totals: { assigned: number; completed: number; completionRate: number; avgScore: number | null; scored: number };
  participation: ParticipationStat;
  byCategory: CategoryStat[];
  trend: TrendPoint[];
  completedScores: number[];
};

const roundAvg = (values: number[]) => { const a = avg(values); return a === null ? null : Math.round(a); };
const groupScores = (group: AssignmentRow[]) => group.map((r) => r.bestScore).filter((s): s is number => s !== null);

/** Org-wide aggregate behind the Rapport de formation page's charts — distinct from `usersReport`/`coursesReport`,
 * which each answer "how is THIS person/course doing"; this answers "is training working, where, and is it
 * improving" across every assignment at once. `participation` is the exact shape the web's own `Participation` type
 * and `ParticipationDonut` already expect (same three statuses, same `donePercent`) — the org-wide view reuses that
 * component unchanged rather than inventing a second status breakdown. `trend` buckets by the MONTH an assignment
 * was actually completed (not assigned), one point per month that has at least one completion, oldest first — a
 * rate per bucket would need an assignment-count denominator that doesn't mean much split by completion month, so
 * average score plus volume is the honest pair. `completedScores` is the flat list of every completed assignment's
 * best score: shipped raw so the UI can reuse the exact same `scoreBuckets` histogram already built (and tested)
 * for the per-user/per-course drill-downs, rather than a second bucketing implementation that could silently drift
 * from it. */
export function overviewReport(rows: AssignmentRow[]): OverviewReport {
  const completed = rows.filter((r) => r.status === 'COMPLETED');
  const totals = {
    assigned: rows.length,
    completed: completed.length,
    completionRate: rows.length === 0 ? 0 : completed.length / rows.length,
    avgScore: roundAvg(groupScores(rows)),
    scored: groupScores(rows).length,
  };
  const participation: ParticipationStat = {
    done: completed.length,
    // RETAKE_REQUIRED counts as "in progress": the person has engaged with the course, just not yet above the
    // organization's bar — grouped here rather than adding a 4th bucket, since ParticipationDonut expects exactly these three.
    inProgress: rows.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'RETAKE_REQUIRED').length,
    notStarted: rows.filter((r) => r.status === 'ASSIGNED').length,
    total: rows.length,
    donePercent: rows.length === 0 ? 0 : Math.round((100 * completed.length) / rows.length),
  };

  const categoryGroups = new Map<string, AssignmentRow[]>();
  for (const r of rows) categoryGroups.set(r.trainingCategory, [...(categoryGroups.get(r.trainingCategory) ?? []), r]);
  const byCategory = [...categoryGroups.entries()]
    .map(([category, group]): CategoryStat => {
      const groupCompleted = group.filter((r) => r.status === 'COMPLETED');
      return { category, assigned: group.length, completed: groupCompleted.length, completionRate: group.length === 0 ? 0 : groupCompleted.length / group.length, avgScore: roundAvg(groupScores(group)) };
    })
    .sort((a, b) => a.category.localeCompare(b.category, 'fr'));

  const monthGroups = new Map<string, AssignmentRow[]>();
  for (const r of completed) {
    if (!r.completedAt) continue;
    const key = `${r.completedAt.getUTCFullYear()}-${String(r.completedAt.getUTCMonth() + 1).padStart(2, '0')}`;
    monthGroups.set(key, [...(monthGroups.get(key) ?? []), r]);
  }
  const trend = [...monthGroups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, group]): TrendPoint => ({ period, completed: group.length, avgScore: roundAvg(groupScores(group)) }));

  return { totals, participation, byCategory, trend, completedScores: groupScores(completed) };
}

/** "6 Minutes", "Un Jour", "2 Mois" — same wording as the reference report; null renders as an em dash in the UI. */
export function formatDurationFr(ms: number | null): string {
  if (ms === null) return '—';
  const minutes = Math.round(ms / 60_000);
  if (minutes < 1) return 'Moins d’une minute';
  if (minutes < 60) return `${minutes} ${minutes === 1 ? 'Minute' : 'Minutes'}`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} ${hours === 1 ? 'Heure' : 'Heures'}`;
  const days = Math.round(hours / 24);
  if (days < 30) return days === 1 ? 'Un Jour' : `${days} Jours`;
  const months = Math.round(days / 30);
  return months === 1 ? 'Un Mois' : `${months} Mois`;
}
