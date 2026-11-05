import type { FlagField, FlagSeverity, FlagType, Locale, QuizAnswerKey, QuizQuestionPublic, RedFlag } from './types';

// Curated learning content of a library template (hand-written by Humely, versioned with the template).
// Pure data + pure functions — no framework/DB imports, same rule as the rest of the engine.

/** Red-flag vocabulary of the template library. Each code maps onto a display type of the learning experience. */
export const RED_FLAG_CODES = [
  'SENDER', 'SENDER_DOMAIN', 'DOMAIN', 'UNEXPECTED_LOGIN', 'UNEXPECTED_REQUEST', 'UNEXPECTED_DOCUMENT', 'URGENCY',
  'LINK', 'LINK_DESTINATION', 'CONTEXT', 'AUTHORITY', 'ATTACHMENT', 'LANGUAGE', 'TIMING', 'PROCESS',
] as const;
export type RedFlagCode = (typeof RED_FLAG_CODES)[number];

export const FLAG_TYPE_FOR_CODE: Record<RedFlagCode, FlagType> = {
  SENDER: 'SENDER',
  SENDER_DOMAIN: 'DOMAIN',
  DOMAIN: 'DOMAIN',
  UNEXPECTED_LOGIN: 'REQUEST',
  UNEXPECTED_REQUEST: 'REQUEST',
  UNEXPECTED_DOCUMENT: 'CONTEXT',
  URGENCY: 'URGENCY',
  LINK: 'LINK',
  LINK_DESTINATION: 'LINK',
  CONTEXT: 'CONTEXT',
  AUTHORITY: 'AUTHORITY',
  ATTACHMENT: 'ATTACHMENT',
  LANGUAGE: 'LANGUAGE',
  TIMING: 'CONTEXT',
  PROCESS: 'REQUEST',
};

export interface CuratedFlag {
  code: RedFlagCode;
  label: string;
  description: string;
  explanation: string;
  recommendedAction: string;
  severity: FlagSeverity;
  /** Exact element of the e-mail (or `none` for the simulated page). `text` must really appear there. */
  target: { field: FlagField; text?: string };
  /** Where the clue lives: in the e-mail, or on the simulated landing page. */
  where: 'email' | 'landing';
  /** Subtle clues are the ones a careful person finds only by verifying. */
  subtle?: boolean;
}

export interface CuratedQuestion {
  id: string;
  kind: 'single' | 'multiple';
  stem: string;
  options: string[];
  correct: number[];
  explanationCorrect: string;
  explanationIncorrect: string;
}

export interface CuratedContent {
  /** Upper-case alphanumeric key of the template (goes into the content version). */
  key: string;
  version: number;
  locale: Locale;
  title: string;
  intro: string;
  whatHappened: string;
  correctBehavior: string[];
  takeaways: string[];
  recommendation: string;
  learningObjectives: string[];
  redFlags: CuratedFlag[];
  quiz: CuratedQuestion[];
  attackerGoal?: { steps: string[]; note: string };
}

/** Turns curated clues into the red flags of the learning experience (stable ids, nothing computed). */
export function curatedRedFlags(content: CuratedContent): RedFlag[] {
  const counters = new Map<string, number>();
  return content.redFlags.map((flag) => {
    const base = flag.code.toLowerCase().replace(/_/g, '-');
    const n = (counters.get(base) ?? 0) + 1;
    counters.set(base, n);
    return {
      id: `${base}-${n}`,
      type: FLAG_TYPE_FOR_CODE[flag.code],
      label: flag.label,
      description: flag.description,
      explanation: flag.explanation,
      recommendedBehavior: flag.recommendedAction,
      severity: flag.severity,
      target: flag.where === 'landing' ? { field: 'none' as const } : flag.target,
      evidence: flag.where === 'email' ? flag.target.text : undefined,
      source: 'ANALYSIS' as const,
    };
  });
}

export function curatedQuiz(content: CuratedContent): { public: QuizQuestionPublic[]; keys: QuizAnswerKey[] } {
  return {
    public: content.quiz.map((q) => ({ id: q.id, kind: q.kind, stem: q.stem, options: q.options })),
    keys: content.quiz.map((q) => ({ questionId: q.id, correct: q.correct, explanationCorrect: q.explanationCorrect, explanationIncorrect: q.explanationIncorrect })),
  };
}
