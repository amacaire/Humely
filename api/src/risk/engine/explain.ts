import { BAND_LABELS, BEHAVIORS, BEHAVIOR_KEYS, MATURITY_THRESHOLDS, behaviorWeightPercents, behaviorsFromDimensions, bandOf, maturityOf } from './behaviors';
import { CURRENT_MODEL, type RiskModelConfig } from './config';
import type { AggregateRiskResult, DimensionKey, RiskDriverAggregate, RiskLevel } from './types';

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  VERY_LOW: 'Très faible',
  LOW: 'Faible',
  MODERATE: 'Modéré',
  HIGH: 'Élevé',
  VERY_HIGH: 'Très élevé',
};

/** The five measured dimensions, named after the behaviour they feed (the product shows four: « Se former et progresser » reads two of them). */
export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  phishing: 'Reconnaître les leurres',
  credential: 'Protéger ses identifiants',
  reporting: 'Signaler les menaces',
  trainingEngagement: 'Terminer les formations',
  improvement: 'Progresser après une interaction',
};

/** Human wording for every factor type the engine can emit (non-accusatory on purpose). */
export const FACTOR_LABELS: Record<string, string> = {
  PHISHING_LINK_INTERACTIONS: 'Interactions avec des liens de phishing simulés',
  PHISHING_VIGILANCE: 'Bonne vigilance face aux liens suspects',
  REPEATED_PHISHING_INTERACTIONS: 'Interactions répétées avec du phishing simulé',
  CREDENTIAL_INTERACTIONS: 'Interactions avec de fausses pages de connexion',
  CREDENTIAL_VIGILANCE: 'Bonne vigilance sur les pages de connexion',
  REPEATED_CREDENTIAL_INTERACTIONS: 'Interactions répétées avec de fausses pages de connexion',
  LOW_REPORTING_BEHAVIOR: 'Signalement encore peu fréquent',
  POSITIVE_REPORTING_BEHAVIOR: 'Signalements de simulations',
  TRAINING_NOT_COMPLETED: 'Formations non terminées',
  TRAINING_ENGAGEMENT: 'Formations terminées',
  TRAINING_COMPLETED_CREDIT: 'Formation suivie',
  WEAKEST_LINK_ADJUSTMENT: 'Un comportement particulièrement exposé pèse davantage',
  REGRESSION_OR_RETEST_FAILURE: 'Régression ou retest non réussi',
  IMPROVEMENT_AFTER_TRAINING: 'Progression après formation',
  REPORTED_SIMULATIONS: 'Simulations signalées',
  TRAINING_COMPLETED: 'Formations terminées',
  RETEST_SUCCESS: 'Retests réussis',
  IMPROVING_BEHAVIOR: 'Comportement en amélioration',
};

export const factorLabel = (type: string) => FACTOR_LABELS[type] ?? type;

const pointsWord = (n: number) => `${Math.abs(n)} point${Math.abs(n) > 1 ? 's' : ''}`;

/** The evolution quoted by the summary: SAME figure as the headline (maturity points over the period the reader chose, null when the two readings cannot be compared). */
export interface SummaryChange {
  /** Maturity points gained (+) or lost (−) — higher is better. */
  points: number;
  days: number;
}

export interface SummaryInput {
  current: AggregateRiskResult;
  change: SummaryChange | null;
  topRiskDrivers?: RiskDriverAggregate[];
  positiveDrivers?: RiskDriverAggregate[];
}

/** Template-based, built exclusively from the numbers we hold — nothing is invented. Reads the maturity (100 − risk index) and the four behaviours. */
export function buildExecutiveSummary({ current, change }: SummaryInput): string {
  const maturity = maturityOf(current.score);
  if (current.dataState === 'NO_DATA' || maturity === null) {
    return 'Pas encore assez de données pour estimer la maturité cyber humaine. Lancez une première simulation pour commencer la mesure.';
  }
  const parts: string[] = [];
  let head = `La maturité cyber humaine est « ${BAND_LABELS[bandOf(maturity)]} » (${maturity}/100)`;
  // Same metric and same window as the headline: never a second, differently-computed figure beside it.
  if (change !== null) {
    const window = change.days >= 365 ? '1 an' : `${change.days} jours`;
    head += Math.abs(change.points) >= 1 ? `, en ${change.points > 0 ? 'progression' : 'recul'} de ${pointsWord(change.points)} sur ${window}` : `, stable sur ${window}`;
  }
  parts.push(`${head}.`);

  const measured = behaviorsFromDimensions(current.dimensions).filter((b) => b.mastery !== null);
  if (measured.length > 1) {
    const sorted = [...measured].sort((a, b) => (b.mastery as number) - (a.mastery as number));
    const strongest = sorted[0];
    const weakest = sorted[sorted.length - 1];
    if (strongest.band === 'SOLID') parts.push(`Point fort : « ${strongest.label} ».`);
    if (weakest.band !== 'SOLID') parts.push(`À renforcer en priorité : « ${weakest.label} ».`);
  } else if (measured.length === 1 && measured[0].band !== 'SOLID') {
    parts.push(`À renforcer en priorité : « ${measured[0].label} ».`);
  }
  if (current.confidence < 40) parts.push('Attention : la fiabilité de cette mesure est encore faible, les données disponibles sont limitées.');
  return parts.join(' ');
}

/** Payload of the “How is this score calculated?” modal — generated from the live config so it can never drift. */
export function explainModel(config: RiskModelConfig = CURRENT_MODEL) {
  const weights = behaviorWeightPercents(config);
  return {
    version: config.version,
    scale: {
      min: 0,
      max: 100,
      meaning: 'La maturité va de 0 à 100 : plus elle est élevée, mieux c’est. Elle se calcule à partir de l’indice de risque du modèle (0 = aucun comportement à risque observé, 100 = risque élevé) : maturité = 100 − indice.',
    },
    maturity: {
      formula: 'maturité = 100 − indice de risque',
      bands: [
        { band: 'SOLID', label: BAND_LABELS.SOLID, from: MATURITY_THRESHOLDS.solid, to: 100 },
        { band: 'PRACTICE', label: BAND_LABELS.PRACTICE, from: MATURITY_THRESHOLDS.practice, to: MATURITY_THRESHOLDS.solid - 1 },
        { band: 'REINFORCE', label: BAND_LABELS.REINFORCE, from: 0, to: MATURITY_THRESHOLDS.practice - 1 },
      ],
      note: 'Les mêmes seuils s’appliquent à l’organisation, à chaque comportement et à chaque personne. L’indice de risque et ses cinq niveaux restent disponibles dans le détail individuel.',
    },
    levels: config.levels.map((band, i) => ({ level: band.level, label: RISK_LEVEL_LABELS[band.level], from: i === 0 ? 0 : config.levels[i - 1].max + 1, to: band.max })),
    behaviors: BEHAVIOR_KEYS.map((key) => ({ key, label: BEHAVIORS[key].label, definition: BEHAVIORS[key].definition, weightPercent: weights[key] })),
    recency: config.decay.map((band) => ({ upToDays: Number.isFinite(band.maxDays) ? band.maxDays : null, influencePercent: Math.round(band.factor * 100) })),
    principles: [
      { key: 'behavior', title: 'Comportement', text: 'Seuls les comportements observés dans les simulations et formations autorisées de l’organisation sont pris en compte.' },
      { key: 'recency', title: 'Récence', text: 'Un comportement récent pèse davantage qu’un comportement ancien (décroissance progressive).' },
      { key: 'repetition', title: 'Répétition', text: `Des interactions répétées sur ${config.repetition.windowDays} jours ajoutent un bonus plafonné à ${config.repetition.maxBonus} points.` },
      { key: 'weakest', title: 'Point le plus faible', text: 'Un comportement très exposé (ex. clics systématiques) n’est pas dilué par de bons résultats ailleurs : il remonte le score.' },
      { key: 'severity', title: 'Gravité', text: 'Saisir des informations sur une fausse page de connexion pèse plus qu’un simple clic ; ouvrir un e-mail ne compte pas.' },
      { key: 'difficulty', title: 'Difficulté', text: 'Échouer sur une simulation très sophistiquée pèse moins qu’échouer sur une simulation basique.' },
      { key: 'positive', title: 'Comportements positifs', text: 'Signaler une simulation, terminer une formation et réussir un retest réduisent le risque observé.' },
      { key: 'training', title: 'Impact des formations', text: 'Terminer une formation ne suffit pas à faire baisser fortement le score : c’est le comportement observé ensuite (retest) qui compte.' },
      { key: 'confidence', title: 'Confiance', text: 'Un score s’appuyant sur peu de simulations est lissé vers une valeur neutre et affiché avec une confiance faible.' },
      { key: 'privacy', title: 'Confidentialité', text: `En dessous de ${config.aggregation.minGroupSizeForDisplay} personnes mesurées, ni l’organisation ni un groupe n’est affiché — un chiffre calculé sur trop peu de monde identifierait les personnes plutôt que de les protéger.` },
      { key: 'unmeasured', title: 'Comportement « Pas encore mesuré »', text: 'Cela signifie la plupart du temps que personne n’a été testé sur ce point. Pour « Protéger ses identifiants », cela peut aussi vouloir dire qu’aucune simulation reçue n’incluait de fausse page de connexion — une question de configuration de campagne. Un comportement non mesuré n’est jamais compté comme un mauvais résultat.' },
    ],
    disclaimer: 'Le score estime un risque comportemental observé ; ce n’est pas un jugement permanent sur une personne.',
  };
}
