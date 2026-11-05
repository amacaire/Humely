import { CURRENT_MODEL, decayFactor, levelForScore, type RiskModelConfig } from './config';
import { computeConfidence, dataStateFor } from './confidence';
import {
  buildExposures,
  buildTrainings,
  computeRecentFeatures,
  deriveRetests,
  exposureEvidenceWeight,
  failureSeverityMultiplier,
  daysBetween,
  type DerivedRetest,
  type Exposure,
  type TrainingRecord,
} from './features';
import {
  DIMENSION_KEYS,
  type BehavioralSignal,
  type CoreRiskResult,
  type DimensionKey,
  type DimensionScores,
  type PositiveSignal,
  type RiskFactor,
  type RiskSeverity,
} from './types';

const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));
const FACTOR_PERIOD_DAYS = 365;

interface WeightedItem {
  w: number;
  s: number;
}

/** Beta-smoothed weighted rate: (Σ w·s + α) / (Σ w + α + β). The prior pulls small samples toward
 * a neutral mean, so 1 failure out of 1 test is never read as "100 %". */
function smoothedRate(items: WeightedItem[], prior: { alpha: number; beta: number }): number {
  const numerator = items.reduce((sum, i) => sum + i.w * i.s, 0) + prior.alpha;
  const denominator = items.reduce((sum, i) => sum + i.w, 0) + prior.alpha + prior.beta;
  return numerator / denominator;
}

function repetitionBonus(failuresInWindow: number, config: RiskModelConfig): number {
  if (failuresInWindow < 2) return 0;
  return Math.min(config.repetition.maxBonus, config.repetition.perRepeat * (failuresInWindow - 1));
}

interface DimensionCalc {
  value: number;
  /** Value before the repetition bonus (used to attribute impact to the bonus separately). */
  base: number;
  evidenceCount: number;
}

type FailurePicker = (e: Exposure) => boolean;

/** Generic "failure rate on a class of exposures" dimension (phishing, credential, attachment, …). */
function failureDimension(exposures: Exposure[], fails: FailurePicker, config: RiskModelConfig): DimensionCalc | null {
  if (exposures.length === 0) return null;
  const items = exposures.map((e) => ({ w: exposureEvidenceWeight(e, config), s: fails(e) ? failureSeverityMultiplier(e, config) : 0 }));
  const rate = smoothedRate(items, config.prior);
  const base = 100 * rate;
  const recentFailures = exposures.filter((e) => fails(e) && e.ageDays <= config.repetition.windowDays).length;
  const value = clamp(base + repetitionBonus(recentFailures, config));
  return { value, base, evidenceCount: exposures.filter(fails).length };
}

function reportingDimension(exposures: Exposure[], config: RiskModelConfig): DimensionCalc | null {
  if (exposures.length === 0) return null;
  const items = exposures.map((e) => ({ w: exposureEvidenceWeight(e, config), s: e.reported ? 1 : 0 }));
  const goodRate = smoothedRate(items, config.reportingPrior);
  const value = clamp(100 * (1 - goodRate));
  return { value, base: value, evidenceCount: exposures.filter((e) => e.reported).length };
}

function trainingDimension(trainings: TrainingRecord[], asOf: Date, config: RiskModelConfig): DimensionCalc | null {
  const counted = trainings.filter((t) => t.completedAt || daysBetween(asOf, t.assignedAt) >= config.training.gracePeriodDays);
  if (counted.length === 0) return null;
  const items = counted.map((t) => ({ w: decayFactor(daysBetween(asOf, t.assignedAt), config), s: t.completedAt ? 1 : 0 }));
  const completionRate = smoothedRate(items, config.trainingPrior);
  const value = clamp(100 * (1 - completionRate));
  return { value, base: value, evidenceCount: counted.filter((t) => t.completedAt).length };
}

function improvementDimension(exposures: Exposure[], retests: DerivedRetest[], asOf: Date, config: RiskModelConfig): DimensionCalc | null {
  const { recentDays, priorDays, sensitivity } = config.improvement;
  const recent = exposures.filter((e) => e.ageDays <= recentDays);
  const previous = exposures.filter((e) => e.ageDays > recentDays && e.ageDays <= recentDays + priorDays);
  const failureRate = (list: Exposure[]) => {
    const totalWeight = list.reduce((sum, e) => sum + exposureEvidenceWeight(e, { ...config, decay: [{ maxDays: Infinity, factor: 1 }] }), 0);
    const failWeight = list.filter((e) => e.failed).reduce((sum, e) => sum + exposureEvidenceWeight(e, { ...config, decay: [{ maxDays: Infinity, factor: 1 }] }), 0);
    return totalWeight === 0 ? 0 : failWeight / totalWeight;
  };

  const hasTrend = recent.length > 0 && previous.length > 0;
  if (!hasTrend && retests.length === 0) return null;

  const trendAdjustment = hasTrend ? sensitivity * (failureRate(recent) - failureRate(previous)) : 0;
  const rawRetest = retests.reduce((sum, r) => {
    const w = r.success ? config.retest.successWeight : config.retest.failureWeight;
    return sum + w * decayFactor(daysBetween(asOf, r.at), config);
  }, 0);
  const retestAdjustment = Math.max(-config.retest.maxAdjustment, Math.min(config.retest.maxAdjustment, rawRetest));

  const value = clamp(50 + trendAdjustment + retestAdjustment);
  // "No change" is not information about risk: only report this dimension when something moved.
  if (Math.abs(value - 50) < 1) return null;
  return { value, base: value, evidenceCount: retests.length + (hasTrend ? recent.length : 0) };
}

/**
 * `credential` is correctly left `null` for display whenever no simulation this employee received
 * ever included a fake login page (`email.filter(e => e.hasLandingPage)` is empty) — there is
 * genuinely nothing to measure, and the dedicated test for that must keep passing unchanged.
 * But renormalising the overall weighted average over only the *other* measured dimensions hands
 * credential's weight (45, the heaviest dimension) entirely to whichever remain — in practice almost
 * always `reporting`, whose prior is already pessimistic (elevated baseline for "not yet reported").
 * Two people with the exact same click behaviour then score ~15-20 points apart purely because one of
 * their campaigns happened to include a landing page and the other didn't — confirmed by direct
 * execution of this engine (see docs/audits/risque-humain-audit.md §11.4), nothing to do with what
 * either of them actually did.
 *
 * Fix, scoped deliberately to `credential` only: whenever there IS email exposure (`phishing` is
 * measured) but `credential` specifically is not, keep its weight in the scoring basis at the neutral
 * prior (zero evidence ⇒ the same "nothing observed yet" baseline a freshly-exposed dimension gets)
 * instead of letting that weight bleed into unrelated dimensions. Every other dimension's nullity
 * (attachment/socialEngineering: that channel was never used at all; trainingEngagement/improvement:
 * no training/retest data yet) reflects a risk vector nobody has ever been tested on, not a
 * per-campaign flag that varies between otherwise identical exposures — so those are correct to keep
 * dropping out of the basis entirely.
 */
export function creditsCredentialAtPrior(dimensions: DimensionScores): boolean {
  return dimensions.credential === null && dimensions.phishing !== null;
}

function priorFor(key: DimensionKey, config: RiskModelConfig): number {
  switch (key) {
    case 'reporting':
      return 100 * (1 - config.reportingPrior.alpha / (config.reportingPrior.alpha + config.reportingPrior.beta));
    case 'trainingEngagement':
      return 100 * (1 - config.trainingPrior.alpha / (config.trainingPrior.alpha + config.trainingPrior.beta));
    case 'improvement':
      return 50;
    default:
      return (100 * config.prior.alpha) / (config.prior.alpha + config.prior.beta);
  }
}

function severityForImpact(impact: number): RiskSeverity {
  const magnitude = Math.abs(impact);
  if (magnitude >= 12) return 'CRITICAL';
  if (magnitude >= 8) return 'HIGH';
  if (magnitude >= 4) return 'MEDIUM';
  return 'LOW';
}

interface FactorSpec {
  increasing: string;
  reducing: string;
  category: RiskFactor['category'];
}

const FACTOR_SPECS: Record<DimensionKey, FactorSpec> = {
  phishing: { increasing: 'PHISHING_LINK_INTERACTIONS', reducing: 'PHISHING_VIGILANCE', category: 'PHISHING' },
  credential: { increasing: 'CREDENTIAL_INTERACTIONS', reducing: 'CREDENTIAL_VIGILANCE', category: 'CREDENTIAL' },
  reporting: { increasing: 'LOW_REPORTING_BEHAVIOR', reducing: 'POSITIVE_REPORTING_BEHAVIOR', category: 'REPORTING' },
  attachment: { increasing: 'ATTACHMENT_INTERACTIONS', reducing: 'ATTACHMENT_VIGILANCE', category: 'ATTACHMENT' },
  socialEngineering: { increasing: 'SOCIAL_ENGINEERING_INTERACTIONS', reducing: 'SOCIAL_ENGINEERING_VIGILANCE', category: 'SMISHING' },
  trainingEngagement: { increasing: 'TRAINING_NOT_COMPLETED', reducing: 'TRAINING_ENGAGEMENT', category: 'TRAINING' },
  improvement: { increasing: 'REGRESSION_OR_RETEST_FAILURE', reducing: 'IMPROVEMENT_AFTER_TRAINING', category: 'RETEST' },
};

const REPEAT_TYPES: Partial<Record<DimensionKey, string>> = {
  phishing: 'REPEATED_PHISHING_INTERACTIONS',
  credential: 'REPEATED_CREDENTIAL_INTERACTIONS',
};

/**
 * The whole model, as a pure function of (signals, asOf, config). Trend, momentum, backfill and
 * intervention outcomes all call this at different `asOf` dates — nothing is stored to replay it.
 */
export function evaluateAt(signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig = CURRENT_MODEL): CoreRiskResult {
  const exposures = buildExposures(signals, asOf, config);
  const trainings = buildTrainings(signals, asOf, config);
  const retests = deriveRetests(exposures, trainings, config);
  const features = computeRecentFeatures(exposures, trainings, retests, asOf);
  const confidence = computeConfidence(exposures, config);
  const dataState = dataStateFor(exposures.length, confidence.confidence, config);

  const email = exposures.filter((e) => e.channel === 'EMAIL');
  const calcs: Record<DimensionKey, DimensionCalc | null> = {
    phishing: failureDimension(email, (e) => e.clicked, config),
    credential: failureDimension(
      email.filter((e) => e.hasLandingPage),
      (e) => e.credential,
      config,
    ),
    reporting: reportingDimension(exposures, config),
    attachment: failureDimension(
      exposures.filter((e) => e.channel === 'ATTACHMENT'),
      (e) => e.attachment,
      config,
    ),
    socialEngineering: failureDimension(
      exposures.filter((e) => e.channel === 'QR' || e.channel === 'SMISHING' || e.channel === 'VISHING'),
      (e) => e.social,
      config,
    ),
    trainingEngagement: trainingDimension(trainings, asOf, config),
    improvement: improvementDimension(exposures, retests, asOf, config),
  };

  const dimensions = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, calcs[k] ? Math.round(calcs[k]!.value) : null])) as DimensionScores;

  const positiveSignals: PositiveSignal[] = [];
  const reportedCount = exposures.filter((e) => e.reported).length;
  if (reportedCount > 0) positiveSignals.push({ type: 'REPORTED_SIMULATIONS', count: reportedCount, periodDays: FACTOR_PERIOD_DAYS });
  if (features.trainingCompleted > 0) positiveSignals.push({ type: 'TRAINING_COMPLETED', count: features.trainingCompleted, periodDays: FACTOR_PERIOD_DAYS });
  if (features.retestSuccess > 0) positiveSignals.push({ type: 'RETEST_SUCCESS', count: features.retestSuccess, periodDays: config.retest.windowDays });
  if (calcs.improvement && calcs.improvement.value < 45) positiveSignals.push({ type: 'IMPROVING_BEHAVIOR', count: calcs.improvement.evidenceCount, periodDays: config.improvement.recentDays });

  const base = {
    asOf,
    version: config.version,
    dataState,
    dataQuality: confidence.dataQuality,
    confidence: confidence.confidence,
    dimensions,
    positiveSignals,
    exposureCount: exposures.length,
    lastExposureAt: exposures.length ? exposures[exposures.length - 1].at : null,
    features,
  };

  // No simulation received ⇒ nothing behavioural to measure: null, never a reassuring 0.
  if (exposures.length === 0) return { ...base, score: null, riskLevel: null, factors: [] };

  const measured = DIMENSION_KEYS.filter((k) => calcs[k] !== null);
  const scoringKeys: DimensionKey[] = creditsCredentialAtPrior(dimensions) ? [...measured, 'credential'] : measured;
  const totalWeight = scoringKeys.reduce((sum, k) => sum + config.dimensionWeights[k], 0);
  const weight = (k: DimensionKey) => config.dimensionWeights[k] / totalWeight;
  const scoringValue = (k: DimensionKey) => (calcs[k] ? calcs[k]!.value : priorFor(k, config));

  const trainingCredit = Math.min(
    config.training.completionCreditCap,
    trainings.filter((t) => t.completedAt).reduce((sum, t) => sum + config.training.completionCreditPerCompletion * decayFactor(daysBetween(asOf, t.completedAt!), config), 0),
  );

  const weighted = scoringKeys.reduce((sum, k) => sum + weight(k) * scoringValue(k), 0);
  const coreValues = config.weakestLink.dimensions.filter((k) => scoringKeys.includes(k)).map((k) => scoringValue(k));
  const weakest = coreValues.length ? Math.max(...coreValues) : 0;
  const weakestLinkUplift = Math.max(0, config.weakestLink.factor * (weakest - weighted));
  const score = Math.round(clamp(weighted + weakestLinkUplift - trainingCredit));

  const factors: RiskFactor[] = [];
  for (const key of measured) {
    const calc = calcs[key]!;
    const spec = FACTOR_SPECS[key];
    const impact = weight(key) * (calc.base - priorFor(key, config));
    factors.push({
      type: impact >= 0 ? spec.increasing : spec.reducing,
      category: spec.category,
      impact,
      direction: impact >= 0 ? 'RISK_INCREASING' : 'RISK_REDUCING',
      severity: severityForImpact(impact),
      evidenceCount: calc.evidenceCount,
      periodDays: FACTOR_PERIOD_DAYS,
    });
    const bonusImpact = weight(key) * (calc.value - calc.base);
    if (REPEAT_TYPES[key] && bonusImpact > 0.05) {
      factors.push({
        type: REPEAT_TYPES[key]!,
        category: spec.category,
        impact: bonusImpact,
        direction: 'RISK_INCREASING',
        severity: severityForImpact(bonusImpact),
        evidenceCount: exposures.filter((e) => (key === 'credential' ? e.credential : e.clicked) && e.ageDays <= config.repetition.windowDays).length,
        periodDays: config.repetition.windowDays,
      });
    }
  }
  if (weakestLinkUplift >= 0.5) {
    factors.push({
      type: 'WEAKEST_LINK_ADJUSTMENT',
      category: 'MODEL',
      impact: weakestLinkUplift,
      direction: 'RISK_INCREASING',
      severity: severityForImpact(weakestLinkUplift),
      evidenceCount: 0,
      periodDays: FACTOR_PERIOD_DAYS,
    });
  }
  if (trainingCredit > 0) {
    factors.push({
      type: 'TRAINING_COMPLETED_CREDIT',
      category: 'TRAINING',
      impact: -trainingCredit,
      direction: 'RISK_REDUCING',
      severity: severityForImpact(trainingCredit),
      evidenceCount: features.trainingCompleted,
      periodDays: FACTOR_PERIOD_DAYS,
    });
  }

  const significant = factors.filter((f) => Math.abs(f.impact) >= 0.5).sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  return { ...base, score, riskLevel: levelForScore(score, config), factors: significant };
}

/** Neutral score a person with the same measured dimensions would get from the prior alone. Must use
 * the same scoring basis as evaluateAt (including the credential-at-prior credit, see
 * creditsCredentialAtPrior) for the factors' impact-sum-reconciles-with-the-score invariant to hold. */
export function priorOverall(result: CoreRiskResult, config: RiskModelConfig = CURRENT_MODEL): number {
  const measured = DIMENSION_KEYS.filter((k) => result.dimensions[k] !== null);
  const scoringKeys: DimensionKey[] = creditsCredentialAtPrior(result.dimensions) ? [...measured, 'credential'] : measured;
  const total = scoringKeys.reduce((sum, k) => sum + config.dimensionWeights[k], 0);
  return scoringKeys.reduce((sum, k) => sum + (config.dimensionWeights[k] / total) * priorFor(k, config), 0);
}
