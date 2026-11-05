// Pure scoring for Studio courses (no Nest/DB/sanitizer import, so Jest can test it directly). The score is ALWAYS computed here,
// on the server, from the options a person picked and the pinned course version — the client never sends (or sees) a result.

import type { CourseDocument, CourseItem, CourseSection, QuestionItem } from './course-content';

export type PlayerQuestion = Omit<QuestionItem, 'correctOptionIds' | 'explanationCorrect' | 'explanationIncorrect'>;
export type PlayerItem = Exclude<CourseItem, QuestionItem> | PlayerQuestion;
export type PlayerDocument = { version: 1; objectives: string[]; sections: Array<Omit<CourseSection, 'items'> & { items: PlayerItem[] }> };

export function questionsOf(doc: CourseDocument): QuestionItem[] {
  return doc.sections.flatMap((s) => s.items).filter((item): item is QuestionItem => item.type === 'QUESTION');
}

/** What a learner may receive BEFORE answering: the course without any correct answer or explanation. Those are only revealed
 * one question at a time, after the answer has been recorded (see `correctionFor`). */
export function toPlayerDocument(doc: CourseDocument): PlayerDocument {
  return {
    version: 1,
    objectives: doc.objectives,
    sections: doc.sections.map((section) => ({
      ...section,
      items: section.items.map((item): PlayerItem => {
        if (item.type !== 'QUESTION') return item;
        const { correctOptionIds: _c, explanationCorrect: _ec, explanationIncorrect: _ei, ...rest } = item;
        void _c; void _ec; void _ei;
        return rest;
      }),
    })),
  };
}

/** True only when the picked options are exactly the correct ones (no missing, no extra, no unknown id). */
export function isCorrect(question: QuestionItem, pickedOptionIds: string[]): boolean {
  const picked = new Set(pickedOptionIds);
  const known = new Set(question.options.map((o) => o.id));
  if (picked.size === 0 || [...picked].some((id) => !known.has(id))) return false;
  const correct = new Set(question.correctOptionIds);
  return picked.size === correct.size && [...picked].every((id) => correct.has(id));
}

export function correctionFor(question: QuestionItem, correct: boolean) {
  return { correct, correctOptionIds: question.correctOptionIds, explanation: correct ? question.explanationCorrect : question.explanationIncorrect };
}

/** 0-100, rounded; null when the course has no question at all (nothing to score). Unanswered questions count as wrong. */
export function computeScore(correctCount: number, questionCount: number): number | null {
  if (questionCount <= 0) return null;
  return Math.round((100 * Math.max(0, Math.min(correctCount, questionCount))) / questionCount);
}

/** A person's course score is their BEST attempt — a retake can only ever improve it, never erase a good result. */
export function bestScore(scores: Array<number | null>): number | null {
  const real = scores.filter((s): s is number => s !== null);
  return real.length > 0 ? Math.max(...real) : null;
}
