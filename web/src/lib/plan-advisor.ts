// Pure scoring logic behind the "Quelle offre vous correspond ?" questionnaire on /tarification — kept
// separate from the component so the recommendation rule itself is unit-testable without rendering
// anything. Every question maps directly to a real difference between Essentiel and Pro already listed
// in pricing.ts's FEATURE_CATEGORIES (manual vs automatic assignment, Risques Humains, time spent on
// follow-up) — nothing here invents a criterion that doesn't correspond to an actual feature gap.

import type { PlanId } from './pricing';

export type AdvisorOption = { label: string; plan: PlanId };
export type AdvisorQuestion = { id: string; question: string; options: readonly [AdvisorOption, AdvisorOption] };

export const ADVISOR_QUESTIONS: readonly AdvisorQuestion[] = [
  {
    id: 'assignment',
    question: 'Comment voulez-vous assigner les formations après une simulation de phishing ?',
    options: [
      { label: 'Manuellement : je choisis qui reçoit quoi, campagne par campagne', plan: 'essentiel' },
      { label: 'Automatiquement : le bon module est assigné dès qu’un clic le justifie', plan: 'pro' },
    ],
  },
  {
    id: 'time',
    question: 'Combien de temps pouvez-vous consacrer chaque semaine aux relances et au suivi ?',
    options: [
      { label: 'Un peu : je peux gérer les rappels moi-même', plan: 'essentiel' },
      { label: 'Idéalement zéro : je veux que ce soit automatique', plan: 'pro' },
    ],
  },
  {
    id: 'oversight',
    question: 'Avez-vous besoin d’une vue d’ensemble du risque humain, par thème et par priorité ?',
    options: [
      { label: 'Pas pour l’instant : un rapport de campagne me suffit', plan: 'essentiel' },
      { label: 'Oui : savoir où agir en priorité est important pour nous', plan: 'pro' },
    ],
  },
] as const;

/** `answers[i]` is the plan chosen for `ADVISOR_QUESTIONS[i]`, or undefined while unanswered. Returns
 * null until every question has an answer. With an odd number of questions a strict majority always
 * exists — no tie-breaking rule needed, so none is implemented (would be untested, dead code). */
export function recommendPlan(answers: readonly (PlanId | undefined)[]): PlanId | null {
  if (answers.length < ADVISOR_QUESTIONS.length) return null;
  const answered = answers.slice(0, ADVISOR_QUESTIONS.length);
  if (answered.some((a) => a === undefined)) return null;
  const proCount = answered.filter((a) => a === 'pro').length;
  return proCount > answered.length / 2 ? 'pro' : 'essentiel';
}
