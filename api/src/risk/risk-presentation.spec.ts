import { buildBehaviorCards, buildCoverageBlock, buildEffectsBlock, buildMaturityBlock, evolutionOf, reliabilityOf, supportNeedOf } from './risk-presentation';
import type { DimensionScores } from './engine/types';

const none: DimensionScores = { phishing: null, credential: null, reporting: null, trainingEngagement: null, improvement: null };
const rates = { clickRate90: 0.25, reportRate90: 0.4, credentialRate90: 0.1, trainingCompletionRate: 0.8 };
const all = (n: number) => ({ recognize: n, credentials: n, report: n, learn: n });

describe('maturity headline', () => {
  it('is 100 minus the risk index, banded, with ONE evolution over the period', () => {
    const m = buildMaturityBlock({ riskIndex: 30, previousRiskIndex: 40, confidence: 80, previousConfidence: 70, dataState: 'HIGH_CONFIDENCE' })!;
    expect(m).toMatchObject({ value: 70, band: 'PRACTICE', bandLabel: 'À pratiquer', change: 10, evolution: 'IMPROVING' });
    expect(m.reliability.level).toBe('HIGH');
  });

  it('has no maturity when there is no index', () => {
    expect(buildMaturityBlock({ riskIndex: null, previousRiskIndex: 40, confidence: 0, previousConfidence: 50, dataState: 'NO_DATA' })).toBeNull();
  });

  it('never calls a missing or unreliable comparison an improvement', () => {
    expect(buildMaturityBlock({ riskIndex: 30, previousRiskIndex: null, confidence: 80, previousConfidence: null, dataState: 'MEASURED' })).toMatchObject({ change: null, evolution: 'INSUFFICIENT_DATA' });
    expect(buildMaturityBlock({ riskIndex: 30, previousRiskIndex: 60, confidence: 80, previousConfidence: 10, dataState: 'MEASURED' })).toMatchObject({ change: null, evolution: 'INSUFFICIENT_DATA' });
  });

  it('calls a small move stable and a drop a decline', () => {
    expect(evolutionOf(2, true)).toBe('STEADY');
    expect(evolutionOf(-6, true)).toBe('DECLINING');
    expect(evolutionOf(6, true)).toBe('IMPROVING');
    expect(evolutionOf(6, false)).toBe('INSUFFICIENT_DATA');
  });

  it('says how reliable the measure is, in words', () => {
    expect(reliabilityOf(20, 'LOW_CONFIDENCE').level).toBe('LOW');
    expect(reliabilityOf(50, 'MEASURED').level).toBe('MEDIUM');
    expect(reliabilityOf(0, 'NO_DATA').level).toBe('NONE');
  });
});

describe('the four behaviour cards', () => {
  const base = { previousDimensions: null, previousReliable: false, currentReliable: true, rates, total: 40, measuredBy: all(30), minGroupSize: 5 };

  it('keeps a behaviour that is not measured apart from a bad result', () => {
    const cards = buildBehaviorCards({ ...base, dimensions: { ...none, phishing: 80 }, measuredBy: { recognize: 30, credentials: 0, report: 0, learn: 0 } });
    expect(cards.find((c) => c.key === 'recognize')).toMatchObject({ band: 'REINFORCE', mastery: 20 });
    for (const key of ['credentials', 'report', 'learn']) expect(cards.find((c) => c.key === key)).toMatchObject({ band: 'NOT_MEASURED', mastery: null });
    expect(cards.find((c) => c.key === 'credentials')!.finding).toMatch(/fausse page de connexion/);
  });

  it('hides a behaviour measured on fewer people than the threshold — the figure would be those people', () => {
    const cards = buildBehaviorCards({ ...base, dimensions: { ...none, credential: 90 }, measuredBy: { recognize: 30, credentials: 2, report: 30, learn: 30 } });
    const credentials = cards.find((c) => c.key === 'credentials')!;
    expect(credentials.mastery).toBeNull();
    expect(credentials.coverage).toMatchObject({ measured: null, belowThreshold: true });
    expect(credentials.finding).toMatch(/Moins de 5 personnes/);
    expect(credentials.action).toBeNull();
  });

  it('compares with the previous reading only when both are reliable', () => {
    const current = { ...none, phishing: 20 };
    const previous = { ...none, phishing: 50 };
    expect(buildBehaviorCards({ ...base, dimensions: current, previousDimensions: previous, previousReliable: true }).find((c) => c.key === 'recognize')!.evolution).toBe('IMPROVING');
    expect(buildBehaviorCards({ ...base, dimensions: current, previousDimensions: previous, previousReliable: false }).find((c) => c.key === 'recognize')!.evolution).toBe('INSUFFICIENT_DATA');
  });

  it('offers an action for what is not solid, through an existing screen, and none for what is solid', () => {
    const cards = buildBehaviorCards({ ...base, dimensions: { ...none, phishing: 10, credential: 70 } });
    expect(cards.find((c) => c.key === 'recognize')!.action).toBeNull();
    expect(cards.find((c) => c.key === 'credentials')!.action?.href).toMatch(/^\/programs\?create=1/);
  });

  it('states facts from the aggregate rates', () => {
    const cards = buildBehaviorCards({ ...base, dimensions: { ...none, phishing: 40, reporting: 50 } });
    expect(cards.find((c) => c.key === 'recognize')!.finding).toBe('25 % des simulations reçues ont conduit à un clic (90 jours).');
    expect(cards.find((c) => c.key === 'report')!.finding).toBe('40 % des simulations reçues ont été signalées (90 jours).');
  });
});

describe('data quality block', () => {
  it('lists the limits that apply, from what is known', () => {
    const c = buildCoverageBlock({ total: 100, measured: 30, measuredBy: { recognize: 30, credentials: 0, report: 30, learn: 10 }, minGroupSize: 5, confidence: 20, daysSinceLastExposure: 120 });
    expect(c.percent).toBe(30);
    expect(c.limits.join(' ')).toMatch(/Moins de 60 %/);
    expect(c.limits.join(' ')).toMatch(/fiabilité est encore faible/);
    expect(c.limits.join(' ')).toMatch(/fausse page de connexion/);
    expect(c.limits.join(' ')).toMatch(/120 jours/);
  });

  it('never states a count below the threshold', () => {
    const c = buildCoverageBlock({ total: 100, measured: 3, measuredBy: { recognize: 3, credentials: 2, report: 3, learn: 0 }, minGroupSize: 5, confidence: 50, daysSinceLastExposure: 5 });
    expect(c.measured).toBeNull();
    expect(c.percent).toBeNull();
    expect(c.behaviors.every((b) => b.measured === null || b.measured === 0)).toBe(true);
  });
});

describe('effects observed after interventions', () => {
  it('shows an average only from the threshold on, and says what it is not', () => {
    const shown = buildEffectsBlock({ measured: 6, improved: 5, averageReduction: 12, periodDays: 365, minGroupSize: 5 });
    expect(shown).toMatchObject({ visible: true, cases: 6, averageChange: 12, improved: 5 });
    expect(shown.limits).toMatch(/pas une preuve/);
    expect(shown.limits).toMatch(/pas encore suivi/);
    const hidden = buildEffectsBlock({ measured: 4, improved: 4, averageReduction: 12, periodDays: 365, minGroupSize: 5 });
    expect(hidden).toMatchObject({ visible: false, averageChange: null, improved: null, cases: 4 });
  });

  it('is invisible with no measured case', () => {
    expect(buildEffectsBlock({ measured: 0, improved: 0, averageReduction: null, periodDays: 365, minGroupSize: 5 }).visible).toBe(false);
  });
});

describe('support need', () => {
  it('reads the intervention priority with positive wording only', () => {
    expect(supportNeedOf(70, 50)).toBe('PRIORITY');
    expect(supportNeedOf(45, 50)).toBe('ADVISED');
    expect(supportNeedOf(25, 50)).toBe('FOLLOW');
    expect(supportNeedOf(5, 10)).toBe('ON_TRACK');
    expect(supportNeedOf(0, null)).toBe('NOT_MEASURED');
  });
});
