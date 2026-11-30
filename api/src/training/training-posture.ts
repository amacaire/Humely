// Pure rules of the Academy block of the global « posture » report (GET /training-reports/posture). No framework import: Jest-testable.
import { rollingPeriod } from '../reports/report-period';

/** Same period keys as the Human Risk module (risk/engine), so one global period drives every module of the report. */
export const POSTURE_PERIODS = { '30d': 30, '90d': 90, '180d': 180, '1y': 365 } as const;
export type PosturePeriodKey = keyof typeof POSTURE_PERIODS;

export const parsePosturePeriod = (value?: string): PosturePeriodKey => (value !== undefined && Object.prototype.hasOwnProperty.call(POSTURE_PERIODS, value) ? (value as PosturePeriodKey) : '90d');

/** The window and the equally long window just before it (the comparison period). */
export function postureRange(period: PosturePeriodKey, now = new Date()) {
  const days = POSTURE_PERIODS[period];
  const { from, to, comparisonFrom, comparisonTo } = rollingPeriod(days, now);
  return { days, from, to, previousFrom: comparisonFrom, previousTo: comparisonTo };
}

export type PostureWindow = {
  /** Assignments CREATED in the window. */
  assigned: number;
  /** Of those, the ones completed since (a cohort rate: recent assignments have had little time). */
  cohortCompleted: number;
  /** Assignments COMPLETED in the window, whenever they were handed out (activity). */
  completed: number;
  /** Distinct active people who completed at least one course in the window (awareness coverage's numerator). */
  trainedPeople: number;
  /** Average best score of the courses completed in the window that were scored; null when none was. */
  avgScore: number | null;
  scored: number;
};

export type PostureGroupRow = { groupId: string; name: string; people: number; trainedPeople: number; assigned: number; completed: number };

/** Confidentiality: a group smaller than the organisation's threshold is never listed (same rule as the Human Risk groups). */
export function visibleGroups(rows: PostureGroupRow[], minGroupSize: number): PostureGroupRow[] {
  return rows.filter((g) => g.people >= minGroupSize).sort((a, b) => a.name.localeCompare(b.name));
}

export const emptyWindow = (): PostureWindow => ({ assigned: 0, cohortCompleted: 0, completed: 0, trainedPeople: 0, avgScore: null, scored: 0 });
