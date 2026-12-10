// Pure scoring for Studio courses (no Nest/DB/sanitizer import, so Jest can test it directly). The score is ALWAYS computed here,
// on the server, from the options a person picked and the pinned course version — the client never sends (or sees) a result.

import type { CourseDocument, CourseItem, CourseSection, CourseSettings, QuestionItem } from './course-content';

// `optionFeedback` is withheld too: a comment on an option would tell which ones are right. It comes back with the correction.
export type PlayerQuestion = Omit<QuestionItem, 'correctOptionIds' | 'explanationCorrect' | 'explanationIncorrect' | 'optionFeedback'>;
export type PlayerItem = Exclude<CourseItem, QuestionItem> | PlayerQuestion;
export type PlayerDocument = { version: 1; objectives: string[]; sections: Array<Omit<CourseSection, 'items'> & { items: PlayerItem[] }>; settings?: CourseSettings };

/** The options of an ordering question as the learner first sees them: shuffled by a fixed seed (the same for everyone and at every reload, so
 * nothing changes under their cursor) and never in the right order — which is what the stored order is. */
export function orderingStart<T extends { id: string }>(options: readonly T[], seed: string): T[] {
  const out = [...options];
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) { h = Math.imul(h ^ seed.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let state = h >>> 0;
  const next = () => { state = (state + 0x6d2b79f5) >>> 0; let t = state; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(next() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  if (out.length > 1 && out.every((o, i) => o.id === options[i].id)) out.push(out.shift() as T); // landed on the right order: rotate
  return out;
}

export function questionsOf(doc: CourseDocument): QuestionItem[] {
  return doc.sections.flatMap((s) => s.items).filter((item): item is QuestionItem => item.type === 'QUESTION');
}

/** What a learner may receive BEFORE answering: the course without any correct answer or explanation. Those are only revealed
 * one question at a time, after the answer has been recorded (see `correctionFor`). */
export function toPlayerDocument(doc: CourseDocument): PlayerDocument {
  return {
    version: 1,
    objectives: doc.objectives,
    // Not secret: how the learner moves through the course (navigation, going back), which the player has to apply.
    ...(doc.settings ? { settings: doc.settings } : {}),
    sections: doc.sections.map((section) => ({
      ...section,
      items: section.items.map((item): PlayerItem => {
        if (item.type !== 'QUESTION') return item;
        const { correctOptionIds: _c, explanationCorrect: _ec, explanationIncorrect: _ei, optionFeedback: _of, ...rest } = item;
        void _c; void _ec; void _ei; void _of;
        // The options of an ordering question are stored in the right order: they are never sent that way.
        return item.kind === 'ORDERING' ? { ...rest, options: orderingStart(item.options, item.id) } : rest;
      }),
    })),
  };
}

/** True only when the picked options are exactly the correct ones (no missing, no extra, no unknown id) — and, for an ordering question, in
 * exactly the right order. */
export function isCorrect(question: QuestionItem, pickedOptionIds: string[]): boolean {
  if (question.kind === 'ORDERING') {
    const known = new Set(question.options.map((o) => o.id));
    return pickedOptionIds.length === question.correctOptionIds.length && new Set(pickedOptionIds).size === pickedOptionIds.length && pickedOptionIds.every((id, i) => known.has(id) && id === question.correctOptionIds[i]);
  }
  const picked = new Set(pickedOptionIds);
  const known = new Set(question.options.map((o) => o.id));
  if (picked.size === 0 || [...picked].some((id) => !known.has(id))) return false;
  const correct = new Set(question.correctOptionIds);
  return picked.size === correct.size && [...picked].every((id) => correct.has(id));
}

// --- answers, attempts and points ---------------------------------------------------------------------------------------------

/** What the attempt row stores per question. `tries`/`final` exist only from the moment a question allows several tries; an entry written
 * before that (no `final`) is final, exactly as it always was: the first answer counted. */
export type StoredAnswer = { optionIds: string[]; correct: boolean; tries?: number; final?: boolean };

export const attemptsAllowed = (question: QuestionItem): number => question.maxAttempts ?? 1;
export const pointsOf = (question: QuestionItem): number => question.points ?? 1;
export const isFinalAnswer = (stored: StoredAnswer): boolean => stored.final !== false;

export type Correction =
  | { correct: boolean; final: true; correctOptionIds: string[]; explanation: string; optionFeedback?: Record<string, string>; tries?: number }
  /** A wrong answer with tries left: nothing about the right answer is revealed, only the comments on what was picked and the hint. */
  | { correct: false; final: false; attemptsLeft: number; optionFeedback?: Record<string, string>; hint?: string };

function feedbackFor(question: QuestionItem, optionIds: string[]): Record<string, string> | undefined {
  const all = question.optionFeedback;
  if (!all) return undefined;
  const picked = Object.fromEntries(optionIds.filter((id) => all[id]).map((id) => [id, all[id]]));
  return Object.keys(picked).length > 0 ? picked : undefined;
}

/** The correction once a question is settled: the right answers, the explanation, and the comments on the options picked AND the right ones. */
export function correctionFor(question: QuestionItem, correct: boolean, picked: string[] = [], tries?: number): Correction {
  const optionFeedback = feedbackFor(question, [...new Set([...picked, ...question.correctOptionIds])]);
  return {
    correct,
    final: true,
    correctOptionIds: question.correctOptionIds,
    explanation: correct ? question.explanationCorrect : question.explanationIncorrect,
    ...(optionFeedback ? { optionFeedback } : {}),
    ...(tries !== undefined && tries > 1 ? { tries } : {}),
  };
}

/** A wrong answer that still allows another try. */
export function retryNotice(question: QuestionItem, picked: string[], attemptsLeft: number): Correction {
  const optionFeedback = feedbackFor(question, picked);
  return { correct: false, final: false, attemptsLeft, ...(optionFeedback ? { optionFeedback } : {}), ...(question.hint ? { hint: question.hint } : {}) };
}

/** Grades one submission against what was already recorded for the question (nothing, or an earlier wrong try that left tries). The
 * question is settled when it is right or when its last try is used. Pure: the caller persists `entry` and decides what to show. */
export function gradeAnswer(question: QuestionItem, previous: StoredAnswer | undefined, picked: string[]): { entry: StoredAnswer; settled: boolean; attemptsLeft: number } {
  const tries = (previous?.tries ?? 0) + 1;
  const correct = isCorrect(question, picked);
  const settled = correct || tries >= attemptsAllowed(question);
  return { entry: { optionIds: [...new Set(picked)], correct, tries, final: settled }, settled, attemptsLeft: settled ? 0 : attemptsAllowed(question) - tries };
}

/** 0-100, rounded; null when the course has no question at all (nothing to score). Unanswered questions count as wrong. */
export function computeScore(correctCount: number, questionCount: number): number | null {
  if (questionCount <= 0) return null;
  return Math.round((100 * Math.max(0, Math.min(correctCount, questionCount))) / questionCount);
}

export const totalPoints = (questions: QuestionItem[]): number => questions.reduce((sum, q) => sum + pointsOf(q), 0);

/** Points earned: a question is all or nothing (a multiple-choice answer is right only if the set of options is exactly the right one). A
 * question left unanswered, or answered wrongly, earns 0. */
export function earnedPoints(questions: QuestionItem[], answers: Record<string, { correct: boolean } | undefined>): number {
  return questions.reduce((sum, q) => sum + (answers[q.id]?.correct === true ? pointsOf(q) : 0), 0);
}

/** The score of an attempt: points earned over points available, 0-100, rounded. With every question worth 1 point (the default) this is
 * exactly `computeScore(correctCount, questionCount)`. Null when there is nothing to score. */
export function computePointScore(earned: number, total: number): number | null {
  if (total <= 0) return null;
  return Math.round((100 * Math.max(0, Math.min(earned, total))) / total);
}

/** The required questions (every question unless its author marked it optional) that have no settled answer yet. Finishing an attempt
 * requires this to be empty — the rule the player applies before "Terminer", enforced again by the server so that a crafted request cannot
 * complete a course without answering it. An optional question may stay unanswered: it then counts as wrong. */
export function unansweredRequired(questions: QuestionItem[], answers: Record<string, StoredAnswer | undefined>): string[] {
  return questions.filter((q) => q.required !== false && !(answers[q.id] && isFinalAnswer(answers[q.id]!))).map((q) => q.id);
}

export type AssignmentProgress = { status: 'ASSIGNED' | 'IN_PROGRESS' | 'COMPLETED' | 'RETAKE_REQUIRED'; completedAt: Date | null };

/** What finishing an attempt does to the assignment. A course already completed stays completed, with its first completion date, whatever a
 * later voluntary retake scores (a retake can only improve the result). Otherwise it is completed — dated now — only when the attempt passed;
 * a failed attempt leaves it to retake WITHOUT a completion date (a date there used to become the certificate's date once passed). */
export function completionTransition(previous: AssignmentProgress, passed: boolean, now: Date): { status: 'COMPLETED' | 'RETAKE_REQUIRED'; completedAt: Date | null } {
  if (previous.status === 'COMPLETED') return { status: 'COMPLETED', completedAt: previous.completedAt ?? now };
  return passed ? { status: 'COMPLETED', completedAt: now } : { status: 'RETAKE_REQUIRED', completedAt: null };
}

/** A person's course score is their BEST attempt — a retake can only ever improve it, never erase a good result. */
export function bestScore(scores: Array<number | null>): number | null {
  const real = scores.filter((s): s is number => s !== null);
  return real.length > 0 ? Math.max(...real) : null;
}
