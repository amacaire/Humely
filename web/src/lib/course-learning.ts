import type { PublicBranding } from '../components/brand/OrgBrand';
import type { Reward } from './gamification-types';
import type { TrainingDifficulty } from './training';
import { getAccessToken, bearerHeaders } from './api';

export type CategoryStat = { category: string; assigned: number; completed: number; completionRate: number; avgScore: number | null };
export type TrendPoint = { period: string; completed: number; avgScore: number | null };
export type OverviewReport = {
  /** `scored`: assignments carrying a score — the denominator of `avgScore`. */
  totals: { assigned: number; completed: number; completionRate: number; avgScore: number | null; scored: number };
  participation: Participation;
  byCategory: CategoryStat[];
  trend: TrendPoint[];
  completedScores: number[];
};

/** GET /training-reports/impact — for everyone who already clicked/submitted in one completed
 * campaign and was then sent a later one, whether training in between changed the outcome. Rates
 * are null (never 0) when a bucket has no observation yet — see api/src/training/training-impact.ts. */
export type TrainingImpactSummary = {
  pendingRetestCount: number;
  trainedCount: number;
  trainedSafeCount: number;
  untrainedCount: number;
  untrainedSafeCount: number;
  trainedSafeRate: number | null;
  untrainedSafeRate: number | null;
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
  /** Unfinished assignments past their deadline (0 when no deadline was set on them). */
  overdueCount: number;
};

export type InviteStatus = 'NOT_SENT' | 'PENDING' | 'SENT' | 'FAILED';

export type AttemptResult = { attemptNumber: number; score: number | null; correctCount: number | null; questionCount: number; startedAt: string; completedAt: string | null };
export type AssignmentDetail = {
  assignmentId: string;
  employeeId: string;
  employeeName: string;
  trainingId: string;
  trainingTitle: string;
  trainingCategory: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  bestScore: number | null;
  attemptCount: number;
  inviteStatus?: InviteStatus;
  inviteSentAt?: string | null;
  inviteError?: string | null;
  attempts: AttemptResult[];
};
export type UserDetail = { employeeId: string; name: string; email: string; summary: ReportLine; courses: AssignmentDetail[] };
export type CourseDetail = { trainingId: string; title: string; summary: ReportLine; people: AssignmentDetail[] };

export type QuestionStat = { questionId: string; prompt: string; kind: string; answered: number; correct: number; correctPercent: number };
export type CourseQuestionStats = { trainingId: string; questions: QuestionStat[] };

export type StaleAssignment = {
  assignmentId: string; employeeId: string; employeeName: string; trainingId: string; trainingTitle: string;
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'RETAKE_REQUIRED'; createdAt: string; daysSinceAssigned: number; inviteStatus?: InviteStatus;
};

export const ASSIGNMENT_STATUS_LABEL: Record<AssignmentDetail['status'], string> = { ASSIGNED: 'Non débuté', IN_PROGRESS: 'En cours', COMPLETED: 'Terminé', RETAKE_REQUIRED: 'À recommencer' };

/** "6 Minutes", "Un Jour", "2 Mois" — the wording of the reference report (same rules as the API's CSV/report module). */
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

export const formatPercent = (value: number | null) => (value === null ? '—' : `${value}%`);

export type SortKey = keyof Pick<ReportLine, 'name' | 'assigned' | 'startedCount' | 'completedCount' | 'completedPercent' | 'avgScore' | 'lastActivityAt' | 'overdueCount'>;

/** Where a line stands, for the status filter: nothing assigned, assigned but untouched, partly done, everything done. */
export type LineStatus = 'NONE' | 'NOT_STARTED' | 'IN_PROGRESS' | 'DONE';
export function lineStatus(line: Pick<ReportLine, 'assigned' | 'startedCount' | 'completedCount'>): LineStatus {
  if (line.assigned === 0) return 'NONE';
  if (line.completedCount === line.assigned) return 'DONE';
  return line.startedCount === 0 ? 'NOT_STARTED' : 'IN_PROGRESS';
}

/** Sorts a copy; a missing value (null) always goes last whatever the direction. */
export function sortLines(lines: ReportLine[], key: SortKey, direction: 'asc' | 'desc'): ReportLine[] {
  const sign = direction === 'asc' ? 1 : -1;
  return [...lines].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return (typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y, 'fr') : Number(x) - Number(y)) * sign;
  });
}

export async function downloadCsv(path: string, filename: string) {
  const token = getAccessToken();
  const base = process.env.NEXT_PUBLIC_API_URL ?? `${window.location.protocol}//${window.location.hostname}:3001/api/v1`;
  const res = await fetch(`${base}${path}`, { headers: bearerHeaders(token) });
  if (!res.ok) throw new Error('Le fichier n’a pas pu être généré.');
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const downloadReportCsv = (tab: 'users' | 'courses') => downloadCsv(`/training-reports/export.csv?tab=${tab}`, `rapport-formation-${tab === 'users' ? 'utilisateurs' : 'cours'}.csv`);

export type AssignResult = { created: Array<{ assignmentId: string; employeeId: string; name: string; email: string; path: string; invite: 'PENDING' | 'NOT_SENT' }>; alreadyAssigned: number };
export type EmailStatus = { canSend: boolean; mode: 'org-smtp' | 'smtp' | 'none'; fromEmail: string | null; fromName: string | null };

// --- the public course player (learner side): a course arrives WITHOUT any correct answer or explanation ---------------------

import type { CourseItem, CourseSettings, QuestionItem } from './course-content';

export type PlayerQuestion = Omit<QuestionItem, 'correctOptionIds' | 'explanationCorrect' | 'explanationIncorrect' | 'optionFeedback'>;
export type PlayerItem = Exclude<CourseItem, QuestionItem> | PlayerQuestion;
export type PlayerDocument = { version: 1; objectives: string[]; sections: Array<{ id: string; title: string; items: PlayerItem[] }>; settings?: CourseSettings };
/** What the server answers to a submission. `final: true` = the question is settled (right, or its last try used): the right answers and
 * the explanation come with it. `final: false` = wrong with tries left: nothing about the right answer, only the comment on what was picked. */
export type Correction =
  | { correct: boolean; final: true; correctOptionIds: string[]; explanation: string; optionFeedback?: Record<string, string>; tries?: number }
  | { correct: false; final: false; attemptsLeft: number; optionFeedback?: Record<string, string>; hint?: string };
export type AnsweredQuestion = Correction & { optionIds: string[] };
export type PublicCourse = {
  /** The organisation's name and logo, shown in the player's header. */
  branding?: PublicBranding;
  title: string;
  description: string;
  category: string;
  thumbnailUrl: string | null;
  durationMinutes: number | null;
  difficulty: TrainingDifficulty | null;
  status: AssignmentDetail['status'];
  bestScore: number | null;
  attemptCount: number;
  questionCount: number;
  course: PlayerDocument;
  /** Ids of the written commitments (ENGAGEMENT contents) this person has already confirmed. */
  acknowledged: string[];
  attempt: { attemptNumber: number; answered: Record<string, AnsweredQuestion> } | null;
  lastResult: { score: number | null; correctCount: number | null; questionCount: number } | null;
  /** The organization's minimum passing score, or null when that setting is off — null means every score passes. */
  requiredScore: number | null;
};
export type CompletionResult = { score: number | null; correctCount: number; questionCount: number; attemptNumber: number; bestScore: number | null; reward?: Reward | null; status: 'COMPLETED' | 'RETAKE_REQUIRED'; requiredScore: number | null };


// --- detail pages: charts + table ------------------------------------------------------------------------------------------

/** Ten score bands, labelled like the reference (0-10, 11-20 … 91-100). A score of 0 belongs to the first band, 100 to the last. */
export const SCORE_BAND_LABELS = ['0-10', '11-20', '21-30', '31-40', '41-50', '51-60', '61-70', '71-80', '81-90', '91-100'] as const;
export function scoreBuckets(scores: number[]): Array<{ label: string; count: number }> {
  const counts = new Array<number>(10).fill(0);
  for (const score of scores) counts[Math.min(9, Math.max(0, Math.ceil(score / 10) - 1))] += 1;
  return SCORE_BAND_LABELS.map((label, i) => ({ label, count: counts[i] }));
}

/** Whole-number y ticks from 0 to a rounded-up max, never more than ~6 of them (counts are integers: no "2.5 courses"). */
export function niceTicks(max: number): number[] {
  const top = Math.max(max, 1);
  const rawStep = top / 5;
  const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
  const step = Math.max(1, [1, 2, 5, 10].map((m) => m * magnitude).find((candidate) => candidate >= rawStep)!);
  const ticks: number[] = [];
  for (let v = 0; ; v += step) { ticks.push(v); if (v >= top) break; }
  return ticks;
}

export type Participation = { done: number; inProgress: number; notStarted: number; total: number; donePercent: number };
export function participation(rows: Array<Pick<AssignmentDetail, 'status'>>): Participation {
  const done = rows.filter((r) => r.status === 'COMPLETED').length;
  const inProgress = rows.filter((r) => r.status === 'IN_PROGRESS' || r.status === 'RETAKE_REQUIRED').length;
  const notStarted = rows.filter((r) => r.status === 'ASSIGNED').length;
  const total = rows.length;
  return { done, inProgress, notStarted, total, donePercent: total === 0 ? 0 : Math.round((100 * done) / total) };
}

const ms = (iso: string | null) => (iso ? new Date(iso).getTime() : null);
export const retriesOf = (row: Pick<AssignmentDetail, 'attemptCount'>) => (row.attemptCount === 0 ? null : row.attemptCount - 1);
export const msFromStart = (row: Pick<AssignmentDetail, 'startedAt' | 'completedAt'>) => (ms(row.startedAt) !== null && ms(row.completedAt) !== null ? ms(row.completedAt)! - ms(row.startedAt)! : null);
export const msFromAssignment = (row: Pick<AssignmentDetail, 'createdAt' | 'completedAt'>) => (ms(row.completedAt) !== null ? ms(row.completedAt)! - ms(row.createdAt)! : null);

export type RowSortKey = 'label' | 'category' | 'status' | 'bestScore' | 'retries' | 'createdAt' | 'startedAt' | 'completedAt' | 'fromStart' | 'fromAssignment';
const STATUS_ORDER = { ASSIGNED: 0, IN_PROGRESS: 1, RETAKE_REQUIRED: 2, COMPLETED: 3 } as const;

/** Sorts a copy of the rows; a missing value always goes last, whatever the direction. */
export function sortRows<T extends AssignmentDetail>(rows: T[], key: RowSortKey, direction: 'asc' | 'desc', label: (row: T) => string): T[] {
  const value = (r: T): string | number | null => {
    switch (key) {
      case 'label': return label(r);
      case 'category': return r.trainingCategory;
      case 'status': return STATUS_ORDER[r.status];
      case 'bestScore': return r.bestScore;
      case 'retries': return retriesOf(r);
      case 'createdAt': return ms(r.createdAt);
      case 'startedAt': return ms(r.startedAt);
      case 'completedAt': return ms(r.completedAt);
      case 'fromStart': return msFromStart(r);
      case 'fromAssignment': return msFromAssignment(r);
    }
  };
  const sign = direction === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null && y === null) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    return (typeof x === 'string' && typeof y === 'string' ? x.localeCompare(y, 'fr') : Number(x) - Number(y)) * sign;
  });
}
