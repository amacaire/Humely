import { CURRENT_MODEL, type RiskModelConfig } from './config';
import type { AggregateRiskResult, DimensionKey, RiskDriverAggregate, RiskLevel } from './types';

export const RISK_LEVEL_LABELS: Record<RiskLevel, string> = {
  VERY_LOW: 'Très faible',
  LOW: 'Faible',
  MODERATE: 'Modéré',
  HIGH: 'Élevé',
  VERY_HIGH: 'Très élevé',
};

export const DIMENSION_LABELS: Record<DimensionKey, string> = {
  phishing: 'Résilience au phishing',
  credential: 'Résilience aux identifiants',
  reporting: 'Comportement de signalement',
  attachment: 'Pièces jointes',
  socialEngineering: 'Ingénierie sociale (QR, SMS, appels)',
  trainingEngagement: 'Engagement en formation',
  improvement: 'Progression / apprentissage',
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
  ATTACHMENT_INTERACTIONS: 'Interactions avec des pièces jointes simulées',
  ATTACHMENT_VIGILANCE: 'Bonne vigilance sur les pièces jointes',
  SOCIAL_ENGINEERING_INTERACTIONS: 'Interactions avec des tentatives d’ingénierie sociale',
  SOCIAL_ENGINEERING_VIGILANCE: 'Bonne vigilance face à l’ingénierie sociale',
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

export interface SummaryInput {
  current: AggregateRiskResult;
  change30: number | null;
  topRiskDrivers?: RiskDriverAggregate[];
  positiveDrivers?: RiskDriverAggregate[];
}

/** Template-based, built exclusively from the numbers we hold — nothing is invented. */
export function buildExecutiveSummary({ current, change30, topRiskDrivers = current.topRiskDrivers, positiveDrivers = current.positiveDrivers }: SummaryInput): string {
  if (current.dataState === 'NO_DATA' || current.score === null || current.riskLevel === null) {
    return 'Pas encore assez de données pour estimer le risque humain. Lancez une première simulation pour commencer la mesure.';
  }
  const parts: string[] = [];
  const level = RISK_LEVEL_LABELS[current.riskLevel].toLowerCase();
  let head = `Le risque humain observé est ${level} (${current.score}/100)`;
  if (change30 !== null && Math.abs(change30) >= 1) head += `, en ${change30 < 0 ? 'baisse' : 'hausse'} de ${pointsWord(change30)} sur 30 jours`;
  else if (change30 !== null) head += ', stable sur 30 jours';
  parts.push(`${head}.`);

  const positive = positiveDrivers[0];
  if (positive) parts.push(`Point positif : ${factorLabel(positive.type).toLowerCase()}.`);
  const risk = topRiskDrivers[0];
  if (risk) parts.push(`Principal axe à renforcer : ${factorLabel(risk.type).toLowerCase()}.`);
  if (current.confidence < 40) parts.push('Attention : la confiance dans ce score est encore faible, les données disponibles sont limitées.');
  return parts.join(' ');
}

/** Payload of the “How is this score calculated?” modal — generated from the live config so it can never drift. */
export function explainModel(config: RiskModelConfig = CURRENT_MODEL) {
  const totalWeight = Object.values(config.dimensionWeights).reduce((a, b) => a + b, 0);
  return {
    version: config.version,
    scale: { min: 0, max: 100, meaning: '0 = aucun comportement à risque observé, 100 = risque comportemental observé élevé.' },
    levels: config.levels.map((band, i) => ({ level: band.level, label: RISK_LEVEL_LABELS[band.level], from: i === 0 ? 0 : config.levels[i - 1].max + 1, to: band.max })),
    dimensions: (Object.keys(config.dimensionWeights) as DimensionKey[]).map((key) => ({
      key,
      label: DIMENSION_LABELS[key],
      weightPercent: Math.round((config.dimensionWeights[key] / totalWeight) * 100),
    })),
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
      { key: 'privacy', title: 'Confidentialité', text: `En dessous de ${config.aggregation.minGroupSizeForDisplay} personnes mesurées, le détail d’un groupe n’est pas affiché — un chiffre calculé sur trop peu de monde identifierait les personnes plutôt que de les protéger.` },
      { key: 'unmeasured', title: 'Dimension « Non mesurée »', text: 'Cela signifie la plupart du temps que personne n’a été testé sur ce point. Pour la dimension « identifiants », cela peut aussi vouloir dire qu’aucune simulation reçue n’incluait de fausse page de connexion — une question de configuration de campagne, pas un manque de données sur une personne.' },
    ],
    disclaimer: 'Le score estime un risque comportemental observé ; ce n’est pas un jugement permanent sur une personne.',
  };
}
