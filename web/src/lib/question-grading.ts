// Client mirror of the question rules in api/src/training/course-scoring.ts (kept in sync by hand, like the rest of the content model).
// The learner's real course is graded by the SERVER; this exists so the studio's PREVIEW behaves exactly like it — several tries, hints,
// per-option comments, points — without sending anything anywhere. The server is the only authority on a real result.

import type { QuestionItem } from './course-content';
import type { Correction } from './course-learning';

export type StoredAnswer = { optionIds: string[]; correct: boolean; tries?: number; final?: boolean };

export const attemptsAllowed = (q: QuestionItem): number => q.maxAttempts ?? 1;
export const pointsOf = (q: QuestionItem): number => q.points ?? 1;

export function isCorrect(q: Pick<QuestionItem, 'options' | 'correctOptionIds'> & { kind?: QuestionItem['kind'] }, picked: string[]): boolean {
  if (q.kind === 'ORDERING') {
    const known = new Set(q.options.map((o) => o.id));
    return picked.length === q.correctOptionIds.length && new Set(picked).size === picked.length && picked.every((id, i) => known.has(id) && id === q.correctOptionIds[i]);
  }
  const set = new Set(picked);
  const known = new Set(q.options.map((o) => o.id));
  if (set.size === 0 || [...set].some((id) => !known.has(id))) return false;
  const correct = new Set(q.correctOptionIds);
  return set.size === correct.size && [...set].every((id) => correct.has(id));
}

function feedbackFor(q: QuestionItem, ids: string[]): Record<string, string> | undefined {
  const all = q.optionFeedback;
  if (!all) return undefined;
  const picked = Object.fromEntries(ids.filter((id) => all[id]).map((id) => [id, all[id]]));
  return Object.keys(picked).length > 0 ? picked : undefined;
}

export function correctionFor(q: QuestionItem, correct: boolean, picked: string[] = [], tries?: number): Correction {
  const optionFeedback = feedbackFor(q, [...new Set([...picked, ...q.correctOptionIds])]);
  return { correct, final: true, correctOptionIds: q.correctOptionIds, explanation: correct ? q.explanationCorrect : q.explanationIncorrect, ...(optionFeedback ? { optionFeedback } : {}), ...(tries !== undefined && tries > 1 ? { tries } : {}) };
}

export function retryNotice(q: QuestionItem, picked: string[], attemptsLeft: number): Correction {
  const optionFeedback = feedbackFor(q, picked);
  return { correct: false, final: false, attemptsLeft, ...(optionFeedback ? { optionFeedback } : {}), ...(q.hint ? { hint: q.hint } : {}) };
}

export function gradeAnswer(q: QuestionItem, previous: StoredAnswer | undefined, picked: string[]): { entry: StoredAnswer; settled: boolean; attemptsLeft: number } {
  const tries = (previous?.tries ?? 0) + 1;
  const correct = isCorrect(q, picked);
  const settled = correct || tries >= attemptsAllowed(q);
  return { entry: { optionIds: [...new Set(picked)], correct, tries, final: settled }, settled, attemptsLeft: settled ? 0 : attemptsAllowed(q) - tries };
}

/** What the preview shows for one more submission, remembering the tries used so far in `previous`. */
export function previewAnswer(q: QuestionItem, previous: StoredAnswer | undefined, picked: string[]): { entry: StoredAnswer; correction: Correction } {
  const graded = gradeAnswer(q, previous, picked);
  return { entry: graded.entry, correction: graded.settled ? correctionFor(q, graded.entry.correct, graded.entry.optionIds, graded.entry.tries) : retryNotice(q, graded.entry.optionIds, graded.attemptsLeft) };
}
