import { BAND_LABELS, BEHAVIORS, BEHAVIOR_ACTIONS, BEHAVIOR_KEYS, bandOf, behaviorMastery, maturityOf, type BehaviorKey, type MasteryBand } from './engine/behaviors';
import { CURRENT_MODEL } from './engine/config';
import type { AggregateRiskResult, DataState, DimensionScores } from './engine/types';

/**
 * How the model's numbers are PRESENTED: the maturity headline, the four behaviours, the measure's coverage, an effect observed after interventions, the need of
 * support of a person. Pure and read-only — nothing here computes or changes a score. The confidentiality threshold is applied here too (never only in the interface):
 * a figure built on fewer people than the threshold leaves this module as null.
 */

export type Evolution = 'IMPROVING' | 'STEADY' | 'DECLINING' | 'INSUFFICIENT_DATA';

export const EVOLUTION_LABELS: Record<Evolution, string> = {
  IMPROVING: 'En progression',
  STEADY: 'Stable',
  DECLINING: 'En recul',
  INSUFFICIENT_DATA: 'Pas encore comparable',
};

/** A change in maturity points (positive = better). Compared only when both readings are reliable; a missing reading is never an improvement. */
export function evolutionOf(change: number | null, reliable: boolean, stableBand: number = CURRENT_MODEL.trend.stableBand): Evolution {
  if (change === null || !reliable) return 'INSUFFICIENT_DATA';
  if (change >= stableBand) return 'IMPROVING';
  if (change <= -stableBand) return 'DECLINING';
  return 'STEADY';
}

export type Reliability = { level: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE'; label: string };

export function reliabilityOf(confidence: number, dataState: DataState): Reliability {
  if (dataState === 'NO_DATA') return { level: 'NONE', label: 'Aucune mesure' };
  if (confidence >= CURRENT_MODEL.confidence.highFrom) return { level: 'HIGH', label: 'Fiabilité élevée' };
  if (confidence >= CURRENT_MODEL.confidence.lowBelow) return { level: 'MEDIUM', label: 'Fiabilité moyenne' };
  return { level: 'LOW', label: 'Fiabilité faible' };
}

export interface MaturityBlock {
  /** 0–100, higher is better (100 − risk index). */
  value: number;
  band: MasteryBand;
  bandLabel: string;
  /** Points of maturity gained (+) or lost (−) over the chosen period; null when the two readings cannot be compared. */
  change: number | null;
  evolution: Evolution;
  evolutionLabel: string;
  reliability: Reliability;
}

export function buildMaturityBlock(input: { riskIndex: number | null; previousRiskIndex: number | null; confidence: number; previousConfidence: number | null; dataState: DataState }): MaturityBlock | null {
  const value = maturityOf(input.riskIndex);
  if (value === null) return null;
  const previous = maturityOf(input.previousRiskIndex);
  const reliable = input.confidence >= CURRENT_MODEL.trend.minConfidence && input.previousConfidence !== null && input.previousConfidence >= CURRENT_MODEL.trend.minConfidence;
  const change = previous === null ? null : value - previous;
  const evolution = evolutionOf(change, reliable);
  return { value, band: bandOf(value), bandLabel: BAND_LABELS[bandOf(value)], change: evolution === 'INSUFFICIENT_DATA' ? null : change, evolution, evolutionLabel: EVOLUTION_LABELS[evolution], reliability: reliabilityOf(input.confidence, input.dataState) };
}

// ---------------------------------------------------------------------------------------------
// The four behaviours
// ---------------------------------------------------------------------------------------------

export type BehaviorCard = {
  key: BehaviorKey;
  label: string;
  definition: string;
  /** 0–100, higher is better; null = not measured, or too few people measured to show it. */
  mastery: number | null;
  band: MasteryBand;
  bandLabel: string;
  evolution: Evolution;
  evolutionLabel: string;
  coverage: { measured: number | null; total: number; percent: number | null; belowThreshold: boolean };
  /** One factual sentence, built from the aggregate rates. */
  finding: string;
  /** What to do about it, through an existing screen; null when the behaviour is solid. */
  action: { label: string; href: string } | null;
};

const pct = (value: number | null) => (value === null ? null : `${Math.round(value * 100)} %`);

function findingFor(key: BehaviorKey, rates: AggregateRiskResult['rates'], band: MasteryBand, belowThreshold: boolean, minSize: number): string {
  if (belowThreshold) return `Moins de ${minSize} personnes mesurées : non affiché pour protéger les personnes.`;
  if (band === 'NOT_MEASURED') {
    return key === 'credentials'
      ? 'Aucune simulation avec fausse page de connexion n’a encore été reçue : rien à mesurer.'
      : key === 'learn'
        ? 'Aucune formation assignée ou terminée sur la période : rien à mesurer.'
        : 'Pas encore mesuré.';
  }
  switch (key) {
    case 'recognize': return rates.clickRate90 === null ? 'Pas encore de taux mesuré.' : `${pct(rates.clickRate90)} des simulations reçues ont conduit à un clic (90 jours).`;
    case 'credentials': return rates.credentialRate90 === null ? 'Pas encore de taux mesuré.' : `${pct(rates.credentialRate90)} des simulations reçues ont conduit à une saisie d’identifiants (90 jours).`;
    case 'report': return rates.reportRate90 === null ? 'Pas encore de taux mesuré.' : `${pct(rates.reportRate90)} des simulations reçues ont été signalées (90 jours).`;
    case 'learn': return rates.trainingCompletionRate === null ? 'Pas encore de taux mesuré.' : `${pct(rates.trainingCompletionRate)} des formations assignées sont terminées.`;
  }
}

function actionFor(key: BehaviorKey, band: MasteryBand): BehaviorCard['action'] {
  if (band === 'SOLID') return null;
  if (band === 'NOT_MEASURED') {
    return key === 'learn' ? { label: 'Assigner une formation', href: '/formations' } : { label: 'Lancer une simulation', href: '/campaigns?create=1' };
  }
  return BEHAVIOR_ACTIONS[key];
}

export function buildBehaviorCards(input: {
  dimensions: DimensionScores;
  previousDimensions: DimensionScores | null;
  previousReliable: boolean;
  currentReliable: boolean;
  rates: AggregateRiskResult['rates'];
  total: number;
  /** People measured on each behaviour (at least one of its dimensions). */
  measuredBy: Record<BehaviorKey, number>;
  minGroupSize: number;
}): BehaviorCard[] {
  return BEHAVIOR_KEYS.map((key) => {
    const measured = input.measuredBy[key] ?? 0;
    const belowThreshold = measured > 0 && measured < input.minGroupSize;
    const raw = belowThreshold ? null : behaviorMastery(key, input.dimensions);
    const previous = input.previousDimensions && !belowThreshold ? behaviorMastery(key, input.previousDimensions) : null;
    const change = raw !== null && previous !== null ? raw - previous : null;
    const evolution = evolutionOf(change, input.currentReliable && input.previousReliable);
    const band = bandOf(raw);
    return {
      key,
      label: BEHAVIORS[key].label,
      definition: BEHAVIORS[key].definition,
      mastery: raw,
      band,
      bandLabel: BAND_LABELS[band],
      evolution,
      evolutionLabel: EVOLUTION_LABELS[evolution],
      coverage: {
        measured: belowThreshold ? null : measured,
        total: input.total,
        percent: belowThreshold || input.total === 0 ? null : Math.round((measured / input.total) * 100),
        belowThreshold,
      },
      finding: findingFor(key, input.rates, band, belowThreshold, input.minGroupSize),
      action: belowThreshold ? null : actionFor(key, band),
    };
  });
}

// ---------------------------------------------------------------------------------------------
// Data quality
// ---------------------------------------------------------------------------------------------

export type CoverageBlock = {
  total: number;
  /** null = below the threshold: said as such, never as a number that points at a few people. */
  measured: number | null;
  percent: number | null;
  belowThreshold: boolean;
  behaviors: Array<{ key: BehaviorKey; label: string; measured: number | null }>;
  /** Limits of the measure, in words, built only from what is known. */
  limits: string[];
};

export function buildCoverageBlock(input: {
  total: number;
  measured: number;
  measuredBy: Record<BehaviorKey, number>;
  minGroupSize: number;
  confidence: number;
  daysSinceLastExposure: number | null;
}): CoverageBlock {
  const belowThreshold = input.measured > 0 && input.measured < input.minGroupSize;
  const limits: string[] = ['La mesure repose sur des simulations et des formations : elle ne rend pas compte d’incidents réels.'];
  if (input.total > 0 && input.measured / input.total < CURRENT_MODEL.recommendation.lowCoverage) limits.push(`Moins de ${Math.round(CURRENT_MODEL.recommendation.lowCoverage * 100)} % des collaborateurs ont été testés : la mesure n’est pas encore représentative.`);
  if (input.confidence < CURRENT_MODEL.confidence.lowBelow) limits.push('La fiabilité est encore faible : peu de simulations par personne.');
  if (input.measuredBy.credentials === 0) limits.push('« Protéger ses identifiants » n’est mesuré que par les campagnes qui comportent une fausse page de connexion.');
  if (input.daysSinceLastExposure !== null && input.daysSinceLastExposure > CURRENT_MODEL.recommendation.staleDataDays) limits.push(`La dernière simulation date de ${input.daysSinceLastExposure} jours.`);
  return {
    total: input.total,
    measured: belowThreshold ? null : input.measured,
    percent: belowThreshold || input.total === 0 ? null : Math.round((input.measured / input.total) * 100),
    belowThreshold,
    behaviors: BEHAVIOR_KEYS.map((key) => {
      const n = input.measuredBy[key] ?? 0;
      return { key, label: BEHAVIORS[key].label, measured: n > 0 && n < input.minGroupSize ? null : n };
    }),
    limits,
  };
}

// ---------------------------------------------------------------------------------------------
// Effects observed after interventions (never a projection)
// ---------------------------------------------------------------------------------------------

export type EffectsBlock = {
  /** false = not enough cases to show without pointing at individuals (or none at all). */
  visible: boolean;
  cases: number;
  periodDays: number;
  /** Average change of maturity over the measured cases, in points (positive = better). */
  averageChange: number | null;
  improved: number | null;
  method: string;
  limits: string;
};

export function buildEffectsBlock(input: { measured: number; improved: number; averageReduction: number | null; periodDays: number; minGroupSize: number }): EffectsBlock {
  const visible = input.measured >= input.minGroupSize && input.averageReduction !== null;
  return {
    visible,
    cases: input.measured,
    periodDays: input.periodDays,
    averageChange: visible ? input.averageReduction : null,
    improved: visible ? input.improved : null,
    method: 'Pour chaque personne qui a terminé une formation, on compare son indice de risque avant et après, dans la fenêtre de mesure du modèle. Seuls les cas dont la différence est significative sont comptés. La moyenne est exprimée en points de maturité.',
    limits: 'C’est une évolution observée, pas une preuve que la formation en est la cause : d’autres événements ont pu jouer. Elle ne dit rien de ce qui arrivera aux personnes qui n’ont pas encore suivi l’intervention, et n’est affichée qu’à partir de ' + input.minGroupSize + ' cas mesurés.',
  };
}

// ---------------------------------------------------------------------------------------------
// Need of support (the vocabulary of accompaniment, never of fault)
// ---------------------------------------------------------------------------------------------

export type SupportNeed = 'PRIORITY' | 'ADVISED' | 'FOLLOW' | 'ON_TRACK' | 'NOT_MEASURED';

export const SUPPORT_LABELS: Record<SupportNeed, string> = {
  PRIORITY: 'Accompagnement prioritaire',
  ADVISED: 'Accompagnement conseillé',
  FOLLOW: 'À suivre',
  ON_TRACK: 'Sur la bonne voie',
  NOT_MEASURED: 'Pas encore mesuré',
};

/** The model's own intervention priority (0–100, « where should I act first ») read with the same three cut-offs as the action centre (60, 40, 22). */
export function supportNeedOf(priority: number, score: number | null): SupportNeed {
  if (score === null) return 'NOT_MEASURED';
  if (priority >= 60) return 'PRIORITY';
  if (priority >= 40) return 'ADVISED';
  if (priority >= 22) return 'FOLLOW';
  return 'ON_TRACK';
}
