import type { CategoryStat, InviteStatus, ReportLine, StaleAssignment, TrainingImpactSummary } from './course-learning';

// The reading rules of the training report, as pure functions: what a figure is made of, which ones are too small to lean on, how a follow-up is described.
// Nothing here recomputes what the API already aggregates (completion, scores, the impact comparison): it only decides how those figures are laid out.

export const STALE_THRESHOLDS = [7, 14, 30] as const;
export type StaleThreshold = (typeof STALE_THRESHOLDS)[number];
/** The threshold the follow-up list opens on, and the one the overview's "à relancer" figure uses (the API's own default). */
export const DEFAULT_STALE_DAYS: StaleThreshold = 14;

/** Below this many observations a rate is shown as indicative (hatched bar, caution line). Same bar as the impact panel always used. */
export const MIN_RELIABLE_SAMPLE = 5;
export const isSmallSample = (count: number): boolean => count > 0 && count < MIN_RELIABLE_SAMPLE;

/** What the system actually knows about the e-mail of an assignment: whether one was sent — never whether the person has an address. */
export function inviteLabel(status: InviteStatus | undefined): { label: string; tone: 'none' | 'sent' | 'pending' | 'failed' } {
  switch (status) {
    case 'SENT': return { label: 'E-mail envoyé', tone: 'sent' };
    case 'PENDING': return { label: 'Envoi en cours', tone: 'pending' };
    case 'FAILED': return { label: 'Échec de l’envoi', tone: 'failed' };
    default: return { label: 'Aucun e-mail envoyé', tone: 'none' };
  }
}

/** How late an assignment is, from the thresholds the report offers: past 30 days is the most urgent, past 14 urgent, anything shown is at least on the list. */
export function lateness(days: number): 'high' | 'medium' | 'low' {
  return days >= 30 ? 'high' : days >= 14 ? 'medium' : 'low';
}

/** How many follow-ups concern each person (`employeeId`) or each course (`trainingId`). */
export function staleCounts(rows: ReadonlyArray<Pick<StaleAssignment, 'employeeId' | 'trainingId'>>, key: 'employeeId' | 'trainingId'): Map<string, number> {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(row[key], (counts.get(row[key]) ?? 0) + 1);
  return counts;
}

/** A line's progress as three parts that add up to what was assigned: finished, started but not finished, not started. */
export function progressParts(line: Pick<ReportLine, 'assigned' | 'startedCount' | 'completedCount'>): { done: number; inProgress: number; notStarted: number } {
  const done = Math.min(line.completedCount, line.assigned);
  const started = Math.min(Math.max(line.startedCount, done), line.assigned);
  return { done, inProgress: started - done, notStarted: line.assigned - started };
}

/** The themes that have something assigned, the least advanced first: that is where the follow-up is needed. Ties by name. */
export function themeRows(byCategory: CategoryStat[]): CategoryStat[] {
  return byCategory.filter((c) => c.assigned > 0).sort((a, b) => a.completionRate - b.completionRate || a.category.localeCompare(b.category, 'fr'));
}

export type ImpactReading = {
  trained: { rate: number | null; count: number };
  untrained: { rate: number | null; count: number };
  /** Whole points between the two rates (trained minus untrained); null while either side has no observation. */
  gapPoints: number | null;
  /** Who is ahead on the observed rate, or null when there is nothing to compare. */
  ahead: 'trained' | 'untrained' | 'equal' | null;
  smallSample: boolean;
  hasData: boolean;
};

/** The comparison as it may be read: the two rates, their sizes, the observed gap, and whether any side is too small to lean on. */
export function readImpact(s: TrainingImpactSummary): ImpactReading {
  const hasData = s.trainedCount > 0 || s.untrainedCount > 0;
  const comparable = s.trainedSafeRate !== null && s.untrainedSafeRate !== null;
  const gap = comparable ? Math.round(s.trainedSafeRate! * 100) - Math.round(s.untrainedSafeRate! * 100) : null;
  return {
    trained: { rate: s.trainedSafeRate, count: s.trainedCount },
    untrained: { rate: s.untrainedSafeRate, count: s.untrainedCount },
    gapPoints: gap === null ? null : Math.abs(gap),
    ahead: gap === null ? null : gap > 0 ? 'trained' : gap < 0 ? 'untrained' : 'equal',
    smallSample: isSmallSample(s.trainedCount) || isSmallSample(s.untrainedCount),
    hasData,
  };
}

/** Follow-ups as the manager counts them: people (one person may owe several courses) and assignments (one person × one course). Never one in place of the other. */
export function followUpSummary(rows: ReadonlyArray<Pick<StaleAssignment, 'employeeId'>>): { people: number; assignments: number } {
  return { people: new Set(rows.map((r) => r.employeeId)).size, assignments: rows.length };
}

export type TrendBar = { period: string; label: string; completed: number; avgScore: number | null; share: number };

/** The completion trend as it may be read: one bar per month that has completions, scaled to the busiest month, with its average score beside it. The month is the one
 * the assignment was COMPLETED in (what the API buckets by), so a month with nothing is simply absent rather than drawn as zero. */
export function trendBars(points: ReadonlyArray<{ period: string; completed: number; avgScore: number | null }>): TrendBar[] {
  const max = Math.max(1, ...points.map((p) => p.completed));
  const label = (period: string) => {
    const [y, m] = period.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  };
  return points.map((p) => ({ period: p.period, label: label(p.period), completed: p.completed, avgScore: p.avgScore, share: p.completed / max }));
}

/** Whether the trend can carry a reading: at least three months with completions, and a handful of completions overall. Below that it is a sketch, and the panel says so. */
export function trendIsReliable(points: ReadonlyArray<{ completed: number }>): boolean {
  const total = points.reduce((sum, p) => sum + p.completed, 0);
  return points.length >= 3 && total >= MIN_RELIABLE_SAMPLE * 2;
}

/** How a score reads at a glance: green from 80, amber from 50, rose below. A reading aid for the report, not the organisation's pass mark (that one stays in the settings). */
export type ScoreTone = 'good' | 'fair' | 'low';
export function scoreTone(score: number): ScoreTone {
  return score >= 80 ? 'good' : score >= 50 ? 'fair' : 'low';
}
/** The text colour of a score, light and dark. Always used with the number itself, never alone. */
export const SCORE_TEXT: Record<ScoreTone, string> = {
  good: 'text-emerald-700 dark:text-emerald-400',
  fair: 'text-amber-700 dark:text-amber-400',
  low: 'text-rose-700 dark:text-rose-400',
};
