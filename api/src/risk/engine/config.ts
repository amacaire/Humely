import type { DimensionKey, RiskLevel, RiskSeverity, SignalCategory, SignalType } from './types';

export interface SignalWeight {
  /** Signed. Positive raises risk, negative lowers it. Relative magnitudes drive dimension weights. */
  baseWeight: number;
  category: SignalCategory;
  defaultSeverity: RiskSeverity;
  enabled: boolean;
}

export interface RiskModelConfig {
  /** Stored on every snapshot. Never edit a released version in place — publish HRM_V2. */
  version: string;
  weights: Record<SignalType, SignalWeight>;
  /** Step decay: first band whose maxDays >= age wins. Must end with Infinity. */
  decay: Array<{ maxDays: number; factor: number }>;
  /** Signals older than this are never loaded (their weight is already negligible). */
  loadDays: number;
  /** Beta(α, β) prior for rates. Mean = α/(α+β), strength = α+β pseudo-exposures. */
  prior: { alpha: number; beta: number };
  /** Reporting is scored as a *rate of a good behaviour*; separate prior. */
  reportingPrior: { alpha: number; beta: number };
  trainingPrior: { alpha: number; beta: number };
  repetition: { windowDays: number; perRepeat: number; maxBonus: number };
  difficulty: {
    mapping: Record<string, number>;
    unknown: number;
    /** Weight of an exposure as evidence: base + perLevel × difficulty. */
    evidenceBase: number;
    evidencePerLevel: number;
    /** Multiplier on a failure's severity: base − perLevel × difficulty (hard failures count less). */
    failureBase: number;
    failurePerLevel: number;
  };
  /** Relative importance of each dimension; renormalised over the dimensions actually measured. */
  dimensionWeights: Record<DimensionKey, number>;
  /** Ascending upper bounds (inclusive). */
  levels: Array<{ max: number; level: RiskLevel }>;
  /** A very weak core behaviour must not be averaged away by good scores elsewhere. */
  weakestLink: { dimensions: DimensionKey[]; factor: number };
  confidence: {
    volumeScale: number;
    diversityTarget: number;
    spanTargetDays: number;
    recencyFullDays: number;
    recencyZeroDays: number;
    weights: { volume: number; diversity: number; span: number; recency: number };
    lowBelow: number;
    highFrom: number;
  };
  trend: { lookbackDays: number; shortLookbacksDays: number[]; stableBand: number; minConfidence: number };
  momentum: { offsetsDays: number[]; volatilityThreshold: number; consistentStep: number; rapidTotal: number };
  retest: { windowDays: number; successWeight: number; failureWeight: number; maxAdjustment: number };
  training: { gracePeriodDays: number; completionCreditPerCompletion: number; completionCreditCap: number };
  improvement: { recentDays: number; priorDays: number; sensitivity: number };
  aggregation: { tailThreshold: number; tailFactor: number; tailMax: number; minMeasuredForReliable: number; minGroupSizeForDisplay: number };
  priority: { repetitionMax: number; recencyMax: number; interventionCreditMax: number; confidenceFloor: number };
  intervention: { measurementWindowDays: number; minConfidence: number };
  recommendation: {
    highDimension: number;
    lowReportingDimension: number;
    highClickRate: number;
    lowCoverage: number;
    staleDataDays: number;
    goodProgressMaxScore: number;
    goodProgressMinConfidence: number;
  };
}

const W = (baseWeight: number, category: SignalCategory, defaultSeverity: RiskSeverity, enabled = true): SignalWeight => ({ baseWeight, category, defaultSeverity, enabled });

export const HRM_V1: RiskModelConfig = {
  version: 'HRM_V1',
  weights: {
    EXPOSED: W(0, 'PHISHING', 'LOW'),
    OPENED: W(0, 'PHISHING', 'LOW'),
    CLICKED: W(25, 'PHISHING', 'MEDIUM'),
    LANDING_VISITED: W(25, 'PHISHING', 'MEDIUM'),
    CREDENTIAL_INTERACTION: W(45, 'CREDENTIAL', 'CRITICAL'),
    ATTACHMENT_INTERACTION: W(35, 'ATTACHMENT', 'HIGH', false),
    QR_INTERACTION: W(30, 'QR', 'HIGH', false),
    SMISHING_INTERACTION: W(30, 'SMISHING', 'HIGH', false),
    VISHING_INTERACTION: W(30, 'VISHING', 'HIGH', false),
    REPORTED: W(-20, 'REPORTING', 'LOW'),
    TRAINING_ASSIGNED: W(0, 'TRAINING', 'LOW'),
    TRAINING_COMPLETED: W(-5, 'TRAINING', 'LOW'),
    QUIZ_COMPLETED: W(0, 'TRAINING', 'LOW'),
    RETEST_SUCCESS: W(-20, 'RETEST', 'LOW'),
    RETEST_FAILURE: W(20, 'RETEST', 'HIGH'),
  },
  decay: [
    { maxDays: 30, factor: 1 },
    { maxDays: 90, factor: 0.75 },
    { maxDays: 180, factor: 0.5 },
    { maxDays: 365, factor: 0.25 },
    { maxDays: Infinity, factor: 0.05 },
  ],
  loadDays: 540,
  prior: { alpha: 1, beta: 3 },
  reportingPrior: { alpha: 1, beta: 2 },
  trainingPrior: { alpha: 1, beta: 1 },
  repetition: { windowDays: 90, perRepeat: 6, maxBonus: 15 },
  difficulty: {
    mapping: { EASY: 2, MEDIUM: 3, HARD: 4 },
    unknown: 3,
    evidenceBase: 0.7,
    evidencePerLevel: 0.1,
    failureBase: 1.375,
    failurePerLevel: 0.125,
  },
  // Proportional to the base weight of each dimension's main failure event (credential 45 > phishing 25 …).
  dimensionWeights: { phishing: 25, credential: 45, reporting: 20, attachment: 35, socialEngineering: 30, trainingEngagement: 10, improvement: 20 },
  levels: [
    { max: 19, level: 'VERY_LOW' },
    { max: 39, level: 'LOW' },
    { max: 59, level: 'MODERATE' },
    { max: 79, level: 'HIGH' },
    { max: 100, level: 'VERY_HIGH' },
  ],
  weakestLink: { dimensions: ['phishing', 'credential', 'attachment', 'socialEngineering'], factor: 0.4 },
  confidence: {
    volumeScale: 5,
    diversityTarget: 4,
    spanTargetDays: 180,
    recencyFullDays: 30,
    recencyZeroDays: 365,
    weights: { volume: 0.4, diversity: 0.2, span: 0.2, recency: 0.2 },
    lowBelow: 40,
    highFrom: 75,
  },
  // A brand-new employee's whole history can be younger than lookbackDays — that used to mean
  // "not measurable" for their entire first month, even with several confidently-measured exposures
  // already on record. shortLookbacksDays gives the trend a fair, still-honest fallback: shorter
  // windows tried in descending order, each held to the exact same minConfidence bar as the full 30
  // days. 7 is the floor — anything shorter risks reading day-to-day noise as a "trend".
  trend: { lookbackDays: 30, shortLookbacksDays: [21, 14, 7], stableBand: 5, minConfidence: 30 },
  momentum: { offsetsDays: [90, 60, 30, 0], volatilityThreshold: 8, consistentStep: 1.5, rapidTotal: 12 },
  retest: { windowDays: 120, successWeight: -20, failureWeight: 20, maxAdjustment: 30 },
  training: { gracePeriodDays: 7, completionCreditPerCompletion: 5, completionCreditCap: 10 },
  improvement: { recentDays: 90, priorDays: 180, sensitivity: 60 },
  aggregation: { tailThreshold: 60, tailFactor: 0.25, tailMax: 10, minMeasuredForReliable: 5, minGroupSizeForDisplay: 5 },
  priority: { repetitionMax: 10, recencyMax: 10, interventionCreditMax: 20, confidenceFloor: 0.35 },
  intervention: { measurementWindowDays: 30, minConfidence: 40 },
  recommendation: {
    highDimension: 60,
    lowReportingDimension: 70,
    highClickRate: 0.25,
    lowCoverage: 0.6,
    staleDataDays: 90,
    goodProgressMaxScore: 59,
    goodProgressMinConfidence: 60,
  },
};

export const MODELS: Record<string, RiskModelConfig> = { [HRM_V1.version]: HRM_V1 };
export const CURRENT_MODEL: RiskModelConfig = HRM_V1;

export function levelForScore(score: number, config: RiskModelConfig): RiskLevel {
  for (const band of config.levels) if (score <= band.max) return band.level;
  return config.levels[config.levels.length - 1].level;
}

export function decayFactor(ageDays: number, config: RiskModelConfig): number {
  const age = Math.max(0, ageDays);
  for (const band of config.decay) if (age <= band.maxDays) return band.factor;
  return config.decay[config.decay.length - 1].factor;
}
