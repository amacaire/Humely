import type { LearningEventType, LearningState, QuizAnswerKey } from './types';

export const MAX_FLAGS_REQUIRED = 2;

export function requiredFlagsToExplore(totalFlags: number): number {
  return Math.min(MAX_FLAGS_REQUIRED, totalFlags);
}

/**
 * "Page loaded" is NOT "learning completed". Completion needs: reveal seen + enough red flags explored + every quiz question answered.
 */
export function isLearningComplete(state: LearningState, totalFlags: number, quizQuestionIds: string[]): boolean {
  if (!state.revealViewed) return false;
  if (new Set(state.flagsExplored).size < requiredFlagsToExplore(totalFlags)) return false;
  return quizQuestionIds.every((id) => state.answers[id] !== undefined);
}

/** No column stores an expiry: it is derived from when the campaign started. */
export function isTokenExpired(startedAt: Date | null | undefined, now: Date, ttlDays: number): boolean {
  if (!startedAt || ttlDays <= 0) return false;
  return now.getTime() - startedAt.getTime() > ttlDays * 86_400_000;
}

const SAFE_STRING = /^[A-Za-z0-9_:.-]{1,60}$/;

type Spec = 'string' | 'boolean' | 'int';
const WHITELIST: Record<LearningEventType, Record<string, Spec>> = {
  TEACHABLE_MOMENT_VIEWED: { path: 'string', contentVersion: 'string' },
  TEACHABLE_MOMENT_STARTED: {},
  RED_FLAG_VIEWED: { flagId: 'string' },
  RED_FLAG_EXPLORED: { flagId: 'string' },
  SPOT_COMPLETED: { found: 'int', total: 'int' },
  QUIZ_STARTED: {},
  QUIZ_ANSWERED: { questionId: 'string', correct: 'boolean' },
  QUIZ_COMPLETED: { correctCount: 'int', total: 'int' },
  LEARNING_COMPLETED: { seconds: 'int', contentVersion: 'string' },
};

/**
 * Learning events can only carry ids, booleans and small integers: no free text, no nested objects — so a password
 * (or anything else typed) can never end up in an event, whatever a client sends.
 */
export function sanitizeEventMetadata(type: LearningEventType, raw: unknown): Record<string, string | number | boolean> {
  const spec = WHITELIST[type];
  const out: Record<string, string | number | boolean> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, kind] of Object.entries(spec)) {
    const value = (raw as Record<string, unknown>)[key];
    if (kind === 'string' && typeof value === 'string' && SAFE_STRING.test(value)) out[key] = value;
    else if (kind === 'boolean' && typeof value === 'boolean') out[key] = value;
    else if (kind === 'int' && typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 100_000) out[key] = value;
  }
  return out;
}

/** Exact-set grading, decided server-side (the correct answers never leave the API before the person answers). */
export function gradeAnswer(key: QuizAnswerKey, answers: number[], optionCount: number): { valid: boolean; correct: boolean } {
  if (!Array.isArray(answers) || answers.length === 0 || answers.length > optionCount) return { valid: false, correct: false };
  const unique = [...new Set(answers)];
  if (unique.length !== answers.length || unique.some((a) => !Number.isInteger(a) || a < 0 || a >= optionCount)) return { valid: false, correct: false };
  const correct = unique.length === key.correct.length && key.correct.every((c) => unique.includes(c));
  return { valid: true, correct };
}
