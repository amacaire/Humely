// Pure scoring logic behind the "Quelle offre vous correspond ?" questionnaire on /tarification — kept
// separate from the component so the recommendation rule itself is unit-testable without rendering
// anything. Every question maps directly to a real difference between two plans already listed
// in pricing.ts's FEATURE_CATEGORIES (manual vs automatic assignment, Risques Humains, time spent on
// follow-up; then the governance functions only Entreprise has) — nothing here invents a criterion that
// doesn't correspond to an actual feature gap.

import type { PlanId } from './pricing';

export type AdvisorOption = { label: string; plan: PlanId };
export type AdvisorQuestion = { id: string; question: string; options: readonly [AdvisorOption, AdvisorOption] };
/** The question that is about governance, not about Essentiel versus Pro: a yes sends to Entreprise, a no leaves the decision to the other questions. */
export const GOVERNANCE_QUESTION_ID = 'governance';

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
  // The fourth question decides between Pro and Entreprise on what only Entreprise has today. It does not take part in the Essentiel / Pro majority.
  {
    id: 'governance',
    question: 'Avez-vous besoin de rôles sur mesure pour votre équipe d’administration, ou d’un journal d’audit exportable ?',
    options: [
      { label: 'Non : les rôles standards et la consultation du journal suffisent', plan: 'pro' },
      { label: 'Oui : un auditeur, un DPO ou notre politique interne l’exige', plan: 'entreprise' },
    ],
  },
] as const;

/** `answers[i]` is the plan chosen for `ADVISOR_QUESTIONS[i]`, or undefined while unanswered. Returns
 * null until every question has an answer. Entreprise when the governance question is answered yes;
 * otherwise Pro or Essentiel by the majority of the other (odd number of) questions — a strict majority
 * always exists, so no tie-breaking rule is implemented (it would be untested, dead code). */
export function recommendPlan(answers: readonly (PlanId | undefined)[]): PlanId | null {
  if (answers.length < ADVISOR_QUESTIONS.length) return null;
  const answered = answers.slice(0, ADVISOR_QUESTIONS.length);
  if (answered.some((a) => a === undefined)) return null;
  const governanceIndex = ADVISOR_QUESTIONS.findIndex((q) => q.id === GOVERNANCE_QUESTION_ID);
  if (answered[governanceIndex] === 'entreprise') return 'entreprise';
  const voting = answered.filter((_, i) => i !== governanceIndex);
  const proCount = voting.filter((a) => a === 'pro').length;
  return proCount > voting.length / 2 ? 'pro' : 'essentiel';
}
