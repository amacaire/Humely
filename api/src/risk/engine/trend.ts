import { CURRENT_MODEL, type RiskModelConfig } from './config';
import { evaluateAt } from './scoring';
import type { AggregateRiskResult, BehavioralSignal, CoreRiskResult, EmployeeRiskResult, Momentum, RiskTrend } from './types';

const DAY_MS = 86_400_000;
const daysAgo = (asOf: Date, days: number) => new Date(asOf.getTime() - days * DAY_MS);

export function computeTrend(current: CoreRiskResult, previous: CoreRiskResult, config: RiskModelConfig): { trend: RiskTrend; change: number | null } {
  if (current.score === null || previous.score === null) return { trend: 'INSUFFICIENT_DATA', change: null };
  if (current.confidence < config.trend.minConfidence || previous.confidence < config.trend.minConfidence) {
    return { trend: 'INSUFFICIENT_DATA', change: null };
  }
  const change = current.score - previous.score;
  if (Math.abs(change) < config.trend.stableBand) return { trend: 'STABLE', change };
  return { trend: change < 0 ? 'IMPROVING' : 'DETERIORATING', change };
}

/** Picks which past point in time the trend compares "now" against. Tries the model's full
 * lookback first — unchanged behaviour for anyone with that much history — then each of
 * `shortLookbacksDays` in turn, stopping at the first one confident enough to compare against. A
 * brand-new employee otherwise reads INSUFFICIENT_DATA for their entire first month even with
 * several confidently-measured exposures already on record; this lets the trend become real as
 * soon as the data honestly supports it, without ever fabricating a point — every candidate is the
 * exact same `evaluateAt` replay `computeTrend` already trusts, just at a closer date. If nothing in
 * the list clears minConfidence, the shortest candidate is still returned so computeTrend sees a
 * real CoreRiskResult and applies its own (correct) INSUFFICIENT_DATA verdict —
 * resolveTrendBaseline only ever picks a *point*, it never decides whether the trend is measurable. */
function resolveTrendBaseline(signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig): { result: CoreRiskResult; windowDays: number } {
  const candidates = [config.trend.lookbackDays, ...config.trend.shortLookbacksDays];
  let last = { result: evaluateAt(signals, daysAgo(asOf, candidates[0]), config), windowDays: candidates[0] };
  for (const days of candidates) {
    const result = evaluateAt(signals, daysAgo(asOf, days), config);
    last = { result, windowDays: days };
    if (result.score !== null && result.confidence >= config.trend.minConfidence) return last;
  }
  return last;
}

/** Momentum looks at the shape of the last ~90 days, not just the endpoints. */
export function computeMomentum(scores: Array<number | null>, config: RiskModelConfig): Momentum {
  const points = scores.filter((s): s is number => s !== null);
  if (points.length < 3) return 'UNKNOWN';
  const deltas = points.slice(1).map((value, index) => value - points[index]);
  const total = points[points.length - 1] - points[0];

  const swings = deltas.some((d) => d >= config.momentum.volatilityThreshold) && deltas.some((d) => d <= -config.momentum.volatilityThreshold);
  if (swings) return 'VOLATILE';
  if (deltas.every((d) => d <= -config.momentum.consistentStep)) return 'IMPROVING_CONSISTENTLY';
  if (total >= config.momentum.rapidTotal && deltas.every((d) => d >= 0)) return 'DETERIORATING_RAPIDLY';
  return 'STABLE';
}

/** Intervention priority ≠ risk: "where should I act first?". A confident 68 outranks a shaky 80. */
export function computePriority(current: CoreRiskResult, config: RiskModelConfig): number {
  if (current.score === null) return 0;
  const p = config.priority;
  const trust = p.confidenceFloor + (1 - p.confidenceFloor) * (current.confidence / 100);
  const f = current.features;
  const repetition = Math.min(p.repetitionMax, 3 * Math.max(0, f.clicks90 - 1) + 4 * f.credential90);
  const recency = f.daysSinceLastFailure === null ? 0 : f.daysSinceLastFailure <= 30 ? p.recencyMax : f.daysSinceLastFailure <= 90 ? p.recencyMax / 2 : 0;
  let credit = 0;
  if (f.daysSinceLastTrainingCompleted !== null && f.daysSinceLastTrainingCompleted <= 30) credit += p.interventionCreditMax / 2;
  if (f.daysSinceLastRetestSuccess !== null && f.daysSinceLastRetestSuccess <= 60) credit += p.interventionCreditMax / 2;
  const value = current.score * trust + repetition + recency - Math.min(p.interventionCreditMax, credit);
  return Math.round(Math.max(0, Math.min(100, value)));
}

/** Score + trend + momentum + priority for one employee, entirely derived from the signals. */
export function computeEmployeeRisk(employeeId: string, signals: BehavioralSignal[], asOf: Date, config: RiskModelConfig = CURRENT_MODEL): EmployeeRiskResult {
  const current = evaluateAt(signals, asOf, config);
  const baseline = resolveTrendBaseline(signals, asOf, config);
  const { trend, change } = computeTrend(current, baseline.result, config);
  const series = config.momentum.offsetsDays.map((offset) => (offset === 0 ? current.score : evaluateAt(signals, daysAgo(asOf, offset), config).score));
  const momentum = computeMomentum(series, config);

  return {
    ...current,
    employeeId,
    previousScore: baseline.result.score,
    trend,
    trendChange: change,
    trendWindowDays: trend === 'INSUFFICIENT_DATA' ? null : baseline.windowDays,
    momentum,
    priority: computePriority(current, config),
    periodStart: daysAgo(asOf, config.loadDays),
    periodEnd: asOf,
  };
}

/** Same rule as the employee trend, applied to an aggregate (org / group) reading. */
export function aggregateTrend(
  current: { score: number | null; confidence: number },
  previous: { score: number | null; confidence: number },
  config: RiskModelConfig = CURRENT_MODEL,
): { trend: RiskTrend; change: number | null } {
  if (current.score === null || previous.score === null) return { trend: 'INSUFFICIENT_DATA', change: null };
  if (current.confidence < config.trend.minConfidence || previous.confidence < config.trend.minConfidence) return { trend: 'INSUFFICIENT_DATA', change: null };
  const change = current.score - previous.score;
  if (Math.abs(change) < config.trend.stableBand) return { trend: 'STABLE', change };
  return { trend: change < 0 ? 'IMPROVING' : 'DETERIORATING', change };
}

/**
 * The aggregate (org / group) counterpart to resolveTrendBaseline above — same reasoning, same fallback
 * order: the model's full lookback (30 days) first, unchanged behaviour for anyone with that much
 * confident history, then each of config.trend.shortLookbacksDays in turn, stopping at the first one
 * confident enough to compare against. Without this, a brand-new organization or group read "Tendance non
 * mesurable" for its entire first month even with confidently-measured data from its very first week —
 * exactly the gap already closed for individual employees, just never applied at the aggregate level.
 * `candidates` must be supplied in that same order (caller already has every candidate pre-aggregated,
 * since building one requires the full per-employee bucket, not just a date). If none clears
 * minConfidence, the result is whatever comparing against the LAST (shortest) candidate gives — same
 * "never fabricate a point, let aggregateTrend apply its own correct verdict" rule as resolveTrendBaseline.
 */
export function resolveAggregateTrend(
  current: AggregateRiskResult,
  candidates: AggregateRiskResult[],
  config: RiskModelConfig = CURRENT_MODEL,
): { trend: RiskTrend; change: number | null; baseline: AggregateRiskResult } {
  let last = candidates[0];
  for (const candidate of candidates) {
    last = candidate;
    const result = aggregateTrend(current, candidate, config);
    if (result.trend !== 'INSUFFICIENT_DATA') return { ...result, baseline: candidate };
  }
  return { ...aggregateTrend(current, last, config), baseline: last };
}
