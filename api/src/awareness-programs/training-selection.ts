/** A course is retaken only after a failed quiz: below this share of correct answers (best attempt). */
export const MASTERY_THRESHOLD = 50;
/** Product guard on the retake loop: a course that still fails after this many completed attempts is left alone. */
export const MAX_ATTEMPTS_PER_COURSE = 3;

export type TrainingSelectionStrategy = 'FIXED' | 'ROTATION' | 'RANDOM';

export type PoolCourse = { trainingId: string };

export type HistoryEntry = {
  trainingId: string;
  // RETAKE_REQUIRED (the organization's own minimum-passing-score gate) is treated exactly like IN_PROGRESS
  // below: the person has an assignment for this course they haven't cleared yet, so the program must not
  // hand them a second one — they finish the existing one (possibly several more tries) before a new cycle.
  status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED';
  score: number | null;
  completedAt: Date | null;
};

export type EligibilityBlock = 'IN_PROGRESS' | 'MASTERED' | 'COOLDOWN' | 'MAX_ATTEMPTS';

export type TrainingDecision =
  | { trainingId: string; reasonCode: 'RETRY_AFTER_FAILURE' | 'NEW_COURSE' | 'ROTATION_NEXT' | 'RANDOM_PICK' }
  | { trainingId: null; reasonCode: 'WEEKLY_CAP_REACHED' | 'NO_ELIGIBLE_COURSE' };

export type DecisionInput = {
  pool: PoolCourse[];
  history: HistoryEntry[];
  strategy: TrainingSelectionStrategy;
  cooldownDays: number;
  weeklyCap: number;
  assignmentsInLast7Days: number;
  /** The course this program handed this person most recently — ROTATION moves on from it, RANDOM avoids repeating it. */
  lastProgramTrainingId: string | null;
  now: Date;
  /** Returns an integer in [0, n). Injected so the random strategy is deterministic under test. */
  pickIndex: (n: number) => number;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whether one course can be offered to one person right now, and if not, the reason — never a silent skip. */
export function eligibilityOf(trainingId: string, history: HistoryEntry[], now: Date, cooldownDays: number): { eligible: true; retry: boolean } | { eligible: false; block: EligibilityBlock } {
  const entries = history.filter((h) => h.trainingId === trainingId);
  if (entries.some((h) => h.status !== 'COMPLETED')) return { eligible: false, block: 'IN_PROGRESS' };

  const completed = entries.filter((h) => h.completedAt !== null);
  if (completed.length === 0) return { eligible: true, retry: false };

  // A course without a scored quiz cannot be failed, so a finished one counts as mastered.
  const scores = completed.map((h) => h.score).filter((s): s is number => s !== null);
  if (scores.length === 0 || Math.max(...scores) >= MASTERY_THRESHOLD) return { eligible: false, block: 'MASTERED' };

  if (completed.length >= MAX_ATTEMPTS_PER_COURSE) return { eligible: false, block: 'MAX_ATTEMPTS' };
  const lastCompletion = Math.max(...completed.map((h) => h.completedAt!.getTime()));
  if (now.getTime() - lastCompletion < cooldownDays * DAY_MS) return { eligible: false, block: 'COOLDOWN' };
  return { eligible: true, retry: true };
}

/**
 * Chooses at most one course for one person in one cycle. Order of priority, applied to every strategy:
 *   1. a course the person failed (below MASTERY_THRESHOLD) and may retake — remediation first;
 *   2. then new courses, chosen by the program's strategy.
 * FIXED only ever offers the pool's first course; ROTATION moves round the pool from the last one handed out;
 * RANDOM draws uniformly among new courses, avoiding the one handed out last when there is any other choice.
 */
export function decideTraining(input: DecisionInput): TrainingDecision {
  if (input.assignmentsInLast7Days >= input.weeklyCap) return { trainingId: null, reasonCode: 'WEEKLY_CAP_REACHED' };

  const verdicts = input.pool.map((course) => ({ trainingId: course.trainingId, verdict: eligibilityOf(course.trainingId, input.history, input.now, input.cooldownDays) }));
  const eligible = verdicts.filter((v): v is { trainingId: string; verdict: { eligible: true; retry: boolean } } => v.verdict.eligible);

  const retry = eligible.find((v) => v.verdict.retry);
  if (retry) return { trainingId: retry.trainingId, reasonCode: 'RETRY_AFTER_FAILURE' };

  const fresh = eligible.filter((v) => !v.verdict.retry);
  if (fresh.length === 0) return { trainingId: null, reasonCode: 'NO_ELIGIBLE_COURSE' };

  if (input.strategy === 'FIXED') {
    const first = input.pool[0];
    const candidate = fresh.find((v) => v.trainingId === first.trainingId);
    return candidate ? { trainingId: candidate.trainingId, reasonCode: 'NEW_COURSE' } : { trainingId: null, reasonCode: 'NO_ELIGIBLE_COURSE' };
  }

  if (input.strategy === 'ROTATION') {
    const start = input.lastProgramTrainingId ? input.pool.findIndex((c) => c.trainingId === input.lastProgramTrainingId) + 1 : 0;
    for (let offset = 0; offset < input.pool.length; offset += 1) {
      const course = input.pool[(start + offset) % input.pool.length];
      if (fresh.some((v) => v.trainingId === course.trainingId)) return { trainingId: course.trainingId, reasonCode: 'ROTATION_NEXT' };
    }
    return { trainingId: null, reasonCode: 'NO_ELIGIBLE_COURSE' };
  }

  const others = fresh.filter((v) => v.trainingId !== input.lastProgramTrainingId);
  const pool = others.length > 0 ? others : fresh;
  return { trainingId: pool[input.pickIndex(pool.length)].trainingId, reasonCode: 'RANDOM_PICK' };
}

/** Whether a person planned for a course earlier (a proposal waiting for approval) may still receive it now: the same rules as decideTraining,
 * re-applied at the moment of approval to what has happened since — a course finished or started meanwhile, or the weekly ceiling reached. */
export function stillEligible(input: { trainingId: string; history: HistoryEntry[]; now: Date; cooldownDays: number; weeklyCap: number; assignmentsInLast7Days: number }): boolean {
  if (input.assignmentsInLast7Days >= input.weeklyCap) return false;
  return eligibilityOf(input.trainingId, input.history, input.now, input.cooldownDays).eligible;
}
