import { CURRENT_MODEL } from './config';
import { aggregateTrend, resolveAggregateTrend } from './trend';
import { DIMENSION_KEYS, type AggregateRiskResult, type DimensionScores, type RiskDistribution } from './types';

const EMPTY_DISTRIBUTION: RiskDistribution = { VERY_LOW: 0, LOW: 0, MODERATE: 0, HIGH: 0, VERY_HIGH: 0, unmeasured: 0 };
const EMPTY_DIMENSIONS = Object.fromEntries(DIMENSION_KEYS.map((k) => [k, null])) as DimensionScores;

/** Only score/confidence matter to aggregateTrend/resolveAggregateTrend — everything else is a harmless,
 * internally-consistent placeholder so the fixture type-checks as a real AggregateRiskResult. */
function agg(score: number | null, confidence: number): AggregateRiskResult {
  return {
    totalEmployees: 50,
    measuredEmployees: 40,
    coverage: 0.8,
    suppressed: false,
    score,
    riskLevel: score === null ? null : 'MODERATE',
    confidence,
    dataState: score === null ? 'NO_DATA' : 'MEASURED',
    distribution: EMPTY_DISTRIBUTION,
    distributionPercent: { VERY_LOW: 0, LOW: 0, MODERATE: 0, HIGH: 0, VERY_HIGH: 0 },
    dimensions: EMPTY_DIMENSIONS,
    topRiskDrivers: [],
    positiveDrivers: [],
    rates: { clickRate90: null, reportRate90: null, credentialRate90: null, trainingCompletionRate: null },
  };
}

describe('resolveAggregateTrend — the "brand-new org/group" fallback (mirrors resolveTrendBaseline for employees)', () => {
  const current = agg(40, 80);

  it('uses the full (30-day) lookback when it is confident enough, same as before this fallback existed', () => {
    const thirtyDaysAgo = agg(60, 70);
    const fourteenDaysAgo = agg(50, 70);
    const result = resolveAggregateTrend(current, [thirtyDaysAgo, fourteenDaysAgo], CURRENT_MODEL);
    expect(result.trend).toBe('IMPROVING'); // 40 - 60 = -20
    expect(result.change).toBe(-20);
    expect(result.baseline).toBe(thirtyDaysAgo);
  });

  it('falls back to a shorter lookback when the 30-day one has no data yet (brand-new org/group)', () => {
    const thirtyDaysAgo = agg(null, 0); // org/group didn't exist 30 days ago
    const fourteenDaysAgo = agg(55, 60);
    const result = resolveAggregateTrend(current, [thirtyDaysAgo, fourteenDaysAgo], CURRENT_MODEL);
    expect(result.trend).toBe('IMPROVING'); // 40 - 55 = -15
    expect(result.change).toBe(-15);
    expect(result.baseline).toBe(fourteenDaysAgo);
  });

  it('falls back when the 30-day one exists but is too low-confidence to trust, even with a score', () => {
    const thirtyDaysAgo = agg(60, 10); // below CURRENT_MODEL.trend.minConfidence (30)
    const sevenDaysAgo = agg(42, 45);
    const result = resolveAggregateTrend(current, [thirtyDaysAgo, sevenDaysAgo], CURRENT_MODEL);
    expect(result.trend).toBe('STABLE'); // 40 - 42 = -2, within stableBand
    expect(result.baseline).toBe(sevenDaysAgo);
  });

  it('tries candidates in the given order and stops at the first confident one, not the best one', () => {
    const twentyOneDaysAgo = agg(90, 60); // confident, would read DETERIORATING... wait, current(40) is lower
    const fourteenDaysAgo = agg(50, 60); // also confident
    const result = resolveAggregateTrend(current, [twentyOneDaysAgo, fourteenDaysAgo], CURRENT_MODEL);
    expect(result.baseline).toBe(twentyOneDaysAgo);
    expect(result.change).toBe(-50);
  });

  it('reports INSUFFICIENT_DATA — never a fabricated trend — when nothing in the whole fallback chain is confident enough', () => {
    const candidates = [agg(null, 0), agg(60, 5), agg(50, 10)];
    const result = resolveAggregateTrend(current, candidates, CURRENT_MODEL);
    expect(result.trend).toBe('INSUFFICIENT_DATA');
    expect(result.change).toBeNull();
    expect(result.baseline).toBe(candidates[candidates.length - 1]);
  });

  it('matches plain aggregateTrend exactly when there is only one candidate', () => {
    const baseline = agg(55, 70);
    expect(resolveAggregateTrend(current, [baseline], CURRENT_MODEL)).toMatchObject(aggregateTrend(current, baseline, CURRENT_MODEL));
  });
});
