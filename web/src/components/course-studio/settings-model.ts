// What the course settings screen decides, as pure functions: how a duration is read, what the final-assessment rule means for THIS course right now, which threshold the
// organisation imposes, and a few measurable remarks about objectives. No React here. Nothing is computed twice: the duration estimate is `estimateMinutes`, the
// publication rule is the blocking rule of `validateForPublish` (course-content.ts) said for the course being edited.

import type { CourseDocument } from '../../lib/course-content';
import { flattenCourseItems } from '../../lib/course-content';
import type { TrainingDifficulty } from '../../lib/training';

export const MIN_DURATION = 1;
export const MAX_DURATION = 480;
export const MAX_OBJECTIVES = 12;
export const MAX_OBJECTIVE_LENGTH = 300;

export const LEVELS: Array<{ value: TrainingDifficulty; label: string; who: string }> = [
  { value: 'BEGINNER', label: 'Débutant', who: 'Pour découvrir le sujet : aucune connaissance préalable n’est nécessaire.' },
  { value: 'INTERMEDIATE', label: 'Intermédiaire', who: 'Pour les collaborateurs qui connaissent déjà les bases.' },
  { value: 'ADVANCED', label: 'Avancé', who: 'Pour approfondir : les bases sont acquises, place aux cas concrets.' },
];

/** What typed digits mean as a duration. Only digits are kept (three at most); a duration outside 1–480 minutes is invalid and is never sent. */
export function readDuration(raw: string): { digits: string; minutes: number | null; valid: boolean } {
  const digits = raw.replace(/[^0-9]/g, '').slice(0, 3);
  if (digits === '') return { digits, minutes: null, valid: true };
  const minutes = Number(digits);
  return { digits, minutes, valid: minutes >= MIN_DURATION && minutes <= MAX_DURATION };
}

export type QuestionStats = { total: number; required: number };
export const questionStats = (doc: CourseDocument): QuestionStats => {
  const questions = flattenCourseItems(doc).map((f) => f.item).filter((i) => i.type === 'QUESTION');
  return { total: questions.length, required: questions.filter((q) => q.type === 'QUESTION' && q.required !== false).length };
};

/**
 * What « Évaluation finale obligatoire » means right now. It is a rule of the PUBLICATION (the course must contain a question the learner has to answer), nothing the player
 * does by itself — so the message talks about publishing, and says exactly what is missing.
 */
export function finalAssessment(stats: QuestionStats): { ready: boolean; message: string } {
  if (stats.total === 0) return { ready: false, message: 'La formation ne contient aucune question : la publication sera bloquée. Ajoutez une question obligatoire.' };
  if (stats.required === 0) return { ready: false, message: `Toutes les questions (${stats.total}) sont facultatives : la publication sera bloquée. Rendez-en au moins une obligatoire.` };
  return { ready: true, message: stats.required === 1 ? '1 question obligatoire : la formation pourra être publiée.' : `${stats.required} questions obligatoires : la formation pourra être publiée.` };
}

/** The organisation's own bar, said as what it is. It only applies when the organisation turned it on; otherwise nothing is required. `null` = not known (not loaded, or not allowed to read it). */
export function inheritedThreshold(org: { minPassingScoreEnabled: boolean; minPassingScore: number } | null | undefined): { known: boolean; text: string } {
  if (!org) return { known: false, text: 'Le seuil défini dans les paramètres de l’organisation s’applique.' };
  return org.minPassingScoreEnabled ? { known: true, text: `Seuil de votre organisation : ${org.minPassingScore} %.` } : { known: true, text: 'Votre organisation n’impose aucun seuil : la formation est validée dès qu’elle est terminée.' };
}

const WEAK_START = /^\s*(comprendre|connaître|connaitre|savoir|découvrir|decouvrir|apprendre|être sensibilisé|etre sensibilise|sensibiliser)\b/i;
/** A remark on one objective, when its text can be seen to be vague: it starts by a verb that cannot be observed. Never an opinion on meaning. */
export function objectiveTip(text: string): string | null {
  return WEAK_START.test(text) ? 'Préférez un verbe d’action qu’on peut observer : « Identifier… », « Signaler… », « Vérifier… ».' : null;
}

export function move<T>(list: readonly T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (index < 0 || index >= list.length || target < 0 || target >= list.length) return [...list];
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}

/** Examples offered to someone facing an empty list: each one is a sentence they may add and then edit. */
export const OBJECTIVE_EXAMPLES = ['Identifier les signes d’un e-mail de phishing.', 'Signaler un message suspect.', 'Vérifier l’adresse d’un expéditeur avant de cliquer.'];
