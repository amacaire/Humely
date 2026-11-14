import { CURRENT_MODEL, levelForScore, type RiskModelConfig } from './config';
import { dataStateFor } from './confidence';
import {
  DIMENSION_KEYS,
  type AggregateRiskResult,
  type DimensionScores,
  type EmployeeRiskResult,
  type RiskDistribution,
  type RiskDriverAggregate,
  type RiskLevel,
} from './types';

const LEVELS: RiskLevel[] = ['VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH'];
const clamp = (value: number, min = 0, max = 100) => Math.min(max, Math.max(min, value));

const emptyDistribution = (): RiskDistribution => ({ VERY_LOW: 0, LOW: 0, MODERATE: 0, HIGH: 0, VERY_HIGH: 0, unmeasured: 0 });
const emptyDimensions = (): DimensionScores => Object.fromEntries(DIMENSION_KEYS.map((k) => [k, null])) as DimensionScores;
const ratio = (numerator: number, denominator: number) => (denominator > 0 ? numerator / denominator : null);

function collectDrivers(measured: EmployeeRiskResult[]): { risk: RiskDriverAggregate[]; positive: RiskDriverAggregate[] } {
  const byType = new Map<string, { total: number; employees: number; evidence: number }>();
  for (const employee of measured) {
    for (const factor of employee.factors) {
      const entry = byType.get(factor.type) ?? { total: 0, employees: 0, evidence: 0 };
      entry.total += factor.impact;
      entry.employees += 1;
      entry.evidence += factor.evidenceCount;
      byType.set(factor.type, entry);
    }
  }
  const all: RiskDriverAggregate[] = [...byType.entries()].map(([type, e]) => ({
    type,
    // Mean impact per measured employee, so the number reads as "points of the score" at this scope.
    totalImpact: Math.round((e.total / measured.length) * 10) / 10,
    employeesAffected: e.employees,
    evidenceCount: e.evidence,
    direction: e.total >= 0 ? 'RISK_INCREASING' : 'RISK_REDUCING',
  }));
  return {
    risk: all.filter((d) => d.direction === 'RISK_INCREASING').sort((a, b) => b.totalImpact - a.totalImpact).slice(0, 5),
    positive: all.filter((d) => d.direction === 'RISK_REDUCING').sort((a, b) => a.totalImpact - b.totalImpact).slice(0, 5),
  };
}

/**
 * Group / organisation score. NOT a plain average: employees are weighted by how trustworthy
 * their own score is, a tail term keeps a minority of high-risk people visible, confidence is
 * scaled by measurement coverage, and any aggregate (organisation or group) built on too few measured people is suppressed so nobody can be singled out.
 */
export function aggregateRisk(
  results: EmployeeRiskResult[],
  scope: 'ORGANIZATION' | 'GROUP',
  config: RiskModelConfig = CURRENT_MODEL,
): AggregateRiskResult {
  const total = results.length;
  const measured = results.filter((r) => r.score !== null);
  const coverage = total === 0 ? 0 : measured.length / total;

  const distribution = emptyDistribution();
  for (const r of results) {
    if (r.score === null || r.riskLevel === null) distribution.unmeasured += 1;
    else distribution[r.riskLevel] += 1;
  }
  const distributionPercent = Object.fromEntries(LEVELS.map((l) => [l, measured.length ? Math.round((distribution[l] / measured.length) * 100) : 0])) as Record<RiskLevel, number>;

  const sum = (fn: (r: EmployeeRiskResult) => number) => results.reduce((acc, r) => acc + fn(r), 0);
  const rates = {
    clickRate90: ratio(sum((r) => r.features.clicks90), sum((r) => r.features.exposures90)),
    reportRate90: ratio(sum((r) => r.features.reported90), sum((r) => r.features.exposures90)),
    credentialRate90: ratio(sum((r) => r.features.credential90), sum((r) => r.features.exposures90)),
    trainingCompletionRate: ratio(sum((r) => r.features.trainingCompleted), sum((r) => r.features.trainingAssigned)),
  };

  // Below the threshold NOTHING collective is shown — the organisation included: with one measured person the « organisation score » is that person's score.
  const suppressed = total > 0 && measured.length < config.aggregation.minGroupSizeForDisplay;
  const empty: AggregateRiskResult = {
    totalEmployees: total,
    measuredEmployees: measured.length,
    coverage,
    suppressed,
    score: null,
    riskLevel: null,
    confidence: 0,
    dataState: 'NO_DATA',
    distribution: suppressed ? emptyDistribution() : distribution,
    distributionPercent: suppressed ? (Object.fromEntries(LEVELS.map((l) => [l, 0])) as Record<RiskLevel, number>) : distributionPercent,
    dimensions: emptyDimensions(),
    topRiskDrivers: [],
    positiveDrivers: [],
    rates: suppressed ? { clickRate90: null, reportRate90: null, credentialRate90: null, trainingCompletionRate: null } : rates,
  };
  if (measured.length === 0 || suppressed) return empty;

  const weights = measured.map((r) => Math.max(0.05, r.confidence / 100));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const base = measured.reduce((acc, r, i) => acc + r.score! * weights[i], 0) / weightSum;
  const highShare = (measured.filter((r) => r.score! >= config.aggregation.tailThreshold).length / measured.length) * 100;
  const tail = Math.min(config.aggregation.tailMax, config.aggregation.tailFactor * highShare);
  const score = Math.round(clamp(base + tail));

  const meanConfidence = measured.reduce((acc, r) => acc + r.confidence, 0) / measured.length;
  let confidence = Math.round(meanConfidence * Math.sqrt(coverage));
  // A handful of measured people can never yield a "reliable" organisation-level reading.
  if (measured.length < config.aggregation.minMeasuredForReliable) confidence = Math.min(confidence, config.confidence.lowBelow - 1);

  const dimensions = emptyDimensions();
  for (const key of DIMENSION_KEYS) {
    let weightedSum = 0;
    let weightTotal = 0;
    measured.forEach((r, i) => {
      const value = r.dimensions[key];
      if (value === null) return;
      weightedSum += value * weights[i];
      weightTotal += weights[i];
    });
    dimensions[key] = weightTotal > 0 ? Math.round(weightedSum / weightTotal) : null;
  }

  const drivers = collectDrivers(measured);

  return {
    ...empty,
    score,
    riskLevel: levelForScore(score, config),
    confidence,
    dataState: dataStateFor(measured.length, confidence, config),
    distribution,
    distributionPercent,
    dimensions,
    topRiskDrivers: drivers.risk,
    positiveDrivers: drivers.positive,
    rates,
  };
}
