import { bandOf, maturityOf } from './behaviors';
import { CURRENT_MODEL, type RiskModelConfig } from './config';
import { generateRecommendations, contextFromEmployee } from './recommendations';
import type { EmployeeRiskResult } from './types';

/**
 * "Mon Cyber Health": what the model says, rewritten for the PERSON it is about. Deliberately poorer than the admin view:
 *  - no score, no risk level, no dimension, no factor list, no comparison with anyone — a stage in words, a trajectory, strengths, next steps;
 *  - never a negative trend (a rising risk is not announced to the person as such: it becomes a next step);
 *  - nothing that reveals what the organisation measures beyond what the person did (no thresholds, no simulation counts of failures).
 * Pure: the same result always gives the same page.
 */
export type HealthStage = 'NOT_ENOUGH_DATA' | 'EARLY' | 'CONSOLIDATE' | 'PROGRESSING' | 'SOLID';

export const HEALTH_STAGES: Record<HealthStage, { label: string; text: string; step: number }> = {
  NOT_ENOUGH_DATA: { label: 'Votre bilan arrive', text: 'Vous n’avez pas encore reçu de simulation : il n’y a rien à faire pour le moment.', step: 0 },
  EARLY: { label: 'Premiers résultats', text: 'Vos premiers résultats se construisent. Un bilan plus complet apparaîtra avec quelques simulations de plus.', step: 1 },
  CONSOLIDATE: { label: 'À consolider ensemble', text: 'Quelques réflexes méritent d’être renforcés : les prochaines étapes ci-dessous vous y aident.', step: 1 },
  PROGRESSING: { label: 'Réflexes en progression', text: 'Vos réflexes se construisent. Continuez sur cette voie.', step: 2 },
  SOLID: { label: 'Réflexes solides', text: 'Vous avez de bons réflexes face aux messages suspects. Gardez-les, et aidez vos collègues à les adopter.', step: 3 },
};

export interface CyberHealth {
  stage: HealthStage;
  label: string;
  text: string;
  /** 0..3 — the position on the four-step track (never a score). */
  step: number;
  /** Only ever "improving" or "steady"; a worsening is not shown as such. */
  trajectory: 'IMPROVING' | 'STEADY' | null;
  strengths: string[];
  nextSteps: Array<{ code: string; text: string }>;
  pendingTrainings: number;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** What to do, per finding, said to the person — a habit to adopt, never a fault. */
const NEXT_STEPS: Record<string, { code: string; text: string }> = {
  LOW_REPORTING_RATE: { code: 'REPORT', text: 'Signalez un message qui vous paraît suspect avec le bouton « Signaler » : c’est le meilleur réflexe.' },
  REPEATED_PHISHING_FAILURE: { code: 'CHECK_LINKS', text: 'Avant de cliquer, survolez le lien et vérifiez l’adresse de l’expéditeur.' },
  HIGH_CREDENTIAL_RISK: { code: 'CHECK_LOGIN', text: 'Avant de saisir un mot de passe, vérifiez l’adresse de la page : passez par vos favoris plutôt que par un lien reçu.' },
};
const KEEP_GOING = 'Gardez le réflexe : en cas de doute, ne cliquez pas et signalez.';

/**
 * `courses`: what the person can see on their own page right now. The model counts every assignment and learning signal over its
 * window, which is right for a score and wrong to quote: a sentence shown next to the course list must match that list.
 */
export function buildCyberHealth(result: EmployeeRiskResult | null, config: RiskModelConfig = CURRENT_MODEL, courses?: { completed: number; pending: number }): CyberHealth {
  if (!result || result.score === null || result.riskLevel === null) return { stage: 'NOT_ENOUGH_DATA', ...pick('NOT_ENOUGH_DATA'), trajectory: null, strengths: [], nextSteps: [{ code: 'KEEP_GOING', text: KEEP_GOING }], pendingTrainings: result?.features.pendingTrainings ?? 0 };

  // The stage reads the SAME maturity bands as the organisation's dashboard (behaviors.ts): Solide → réflexes solides, À pratiquer → en progression, À renforcer → à consolider.
  const band = bandOf(maturityOf(result.score));
  const stage: HealthStage = result.confidence < config.confidence.lowBelow ? 'EARLY' : band === 'SOLID' ? 'SOLID' : band === 'PRACTICE' ? 'PROGRESSING' : 'CONSOLIDATE';

  const strengths: string[] = [];
  for (const s of result.positiveSignals) {
    if (s.type === 'REPORTED_SIMULATIONS') strengths.push(`Vous avez signalé ${plural(s.count, 'simulation', 'simulations')}.`);
    else if (s.type === 'TRAINING_COMPLETED') {
      const completed = courses?.completed ?? s.count;
      if (completed > 0) strengths.push(`Vous avez terminé ${plural(completed, 'formation', 'formations')}.`);
    }
    else if (s.type === 'RETEST_SUCCESS') strengths.push(`Vous avez réussi ${plural(s.count, 'test', 'tests')} après une formation.`);
    else if (s.type === 'IMPROVING_BEHAVIOR') strengths.push('Vos réflexes s’améliorent.');
  }

  const steps: Array<{ code: string; text: string }> = [];
  const pending = courses?.pending ?? result.features.pendingTrainings;
  if (pending > 0) steps.push({ code: 'TRAINING', text: `Terminez ${plural(pending, 'formation en attente', 'formations en attente')}.` });
  for (const rec of generateRecommendations(contextFromEmployee(result), config)) {
    const step = NEXT_STEPS[rec.ruleCode];
    // Public codes only: an internal rule name would tell the person what the organisation monitors.
    if (step && !steps.some((s) => s.code === step.code)) steps.push(step);
  }
  if (steps.length === 0) steps.push({ code: 'KEEP_GOING', text: KEEP_GOING });

  return {
    stage,
    ...pick(stage),
    trajectory: result.trend === 'IMPROVING' ? 'IMPROVING' : result.trend === 'STABLE' ? 'STEADY' : null,
    strengths: strengths.slice(0, 4),
    nextSteps: steps.slice(0, 3),
    pendingTrainings: pending,
  };
}

function pick(stage: HealthStage) {
  const { label, text, step } = HEALTH_STAGES[stage];
  return { label, text, step };
}
