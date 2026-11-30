import { describe, expect, it } from 'vitest';
import type { GroupRow } from './risk';
import { academyReading, alignment, effectReading, populationRows, qualityFacts, riskPriorities, sentinelReading, moduleState, type AcademyPosture, type TrainingImpact } from './posture';
import { HttpError } from './api';

const policy = { insufficientBelow: 10, reliableFrom: 30 };
const win = (over: Partial<AcademyPosture['current']> = {}) => ({ assigned: 0, cohortCompleted: 0, completed: 0, trainedPeople: 0, avgScore: null, scored: 0, ...over });
const academy = (over: Partial<AcademyPosture> = {}): AcademyPosture => ({
  period: { key: '90d', days: 90, from: '', to: '', previousFrom: '', previousTo: '' }, scope: { groupId: null, restricted: false }, minGroupSize: 5, samplePolicy: policy,
  population: 100, current: win(), previous: win(), open: 0, overdue: 0, groups: [], ...over,
});

describe('academyReading', () => {
  it('measures coverage as people who completed a course over the people in scope', () => {
    const r = academyReading(academy({ current: win({ trainedPeople: 40, completed: 55, assigned: 60, cohortCompleted: 30 }) }));
    expect(r.coverage).toMatchObject({ count: 40, base: 100, rate: 0.4, reliability: 'reliable' });
    expect(r.cohort).toMatchObject({ assigned: 60, completed: 30, rate: 0.5 });
  });

  it('draws no evolution without a previous period, and says why', () => {
    const r = academyReading(academy({ current: win({ trainedPeople: 40 }) }));
    expect(r.delta).toBeNull();
    expect(r.deltaMissing).toBe('no-previous');
  });

  it('calls a rise significant only when the two intervals do not overlap', () => {
    const rise = academyReading(academy({ current: win({ trainedPeople: 60, assigned: 70 }), previous: win({ trainedPeople: 20, assigned: 30 }) }));
    expect(rise.delta).toMatchObject({ points: 40, direction: 'up', significant: true, verdict: 'better' });
    const noise = academyReading(academy({ current: win({ trainedPeople: 42, assigned: 50 }), previous: win({ trainedPeople: 38, assigned: 50 }) }));
    expect(noise.delta).toMatchObject({ significant: false, verdict: 'neutral' });
  });

  it('draws no evolution on a population too small to read', () => {
    const r = academyReading(academy({ population: 6, current: win({ trainedPeople: 5 }), previous: win({ trainedPeople: 1, assigned: 2 }) }));
    expect(r.delta).toBeNull();
    expect(r.deltaMissing).toBe('sample');
    expect(r.coverage.reliability).toBe('insufficient');
  });

  it('shows no average score when nothing was scored', () => {
    expect(academyReading(academy({ current: win({ completed: 3 }) })).avgScore).toBeNull();
    expect(academyReading(academy({ current: win({ completed: 3, avgScore: 82, scored: 3 }) })).avgScore).toEqual({ value: 82, scored: 3 });
  });
});

describe('effectReading', () => {
  const impact = (o: Partial<TrainingImpact>): TrainingImpact => ({ pendingRetestCount: 0, trainedCount: 0, trainedSafeCount: 0, trainedSafeRate: null, untrainedCount: 0, untrainedSafeCount: 0, untrainedSafeRate: null, ...o });

  it('says nothing was measured when nobody was retested', () => {
    expect(effectReading(impact({}), null, policy).state).toBe('none');
    expect(effectReading(null, null, policy).state).toBe('none');
  });

  it('refuses to compare when a side is too small', () => {
    const r = effectReading(impact({ trainedCount: 4, trainedSafeCount: 4, trainedSafeRate: 1, untrainedCount: 40, untrainedSafeCount: 20, untrainedSafeRate: 0.5 }), null, policy);
    expect(r.state).toBe('insufficient');
    expect(r.gap).toBeNull();
  });

  it('compares two readable sides and calls the gap a difference only when intervals do not overlap', () => {
    const apart = effectReading(impact({ trainedCount: 40, trainedSafeCount: 36, trainedSafeRate: 0.9, untrainedCount: 40, untrainedSafeCount: 20, untrainedSafeRate: 0.5 }), null, policy);
    expect(apart).toMatchObject({ state: 'compared', gap: 40, distinguishable: true });
    const close = effectReading(impact({ trainedCount: 12, trainedSafeCount: 8, trainedSafeRate: 8 / 12, untrainedCount: 14, untrainedSafeCount: 8, untrainedSafeRate: 8 / 14 }), null, policy);
    expect(close.distinguishable).toBe(false);
  });

  it('never compares without the server’s sample policy', () => {
    expect(effectReading(impact({ trainedCount: 40, trainedSafeCount: 36, trainedSafeRate: 0.9, untrainedCount: 40, untrainedSafeCount: 20, untrainedSafeRate: 0.5 }), null, null).state).toBe('insufficient');
  });

  it('carries the Human Risk before/after observation only when it may be shown', () => {
    const effects = { visible: true, cases: 9, periodDays: 365, averageChange: 6, improved: 7 };
    expect(effectReading(null, effects, policy).riskEffect).toEqual({ cases: 9, averageChange: 6, improved: 7, periodDays: 365 });
    expect(effectReading(null, { ...effects, visible: false }, policy).riskEffect).toBeNull();
    expect(effectReading(null, { ...effects, averageChange: null }, policy).riskEffect).toBeNull();
  });
});

describe('alignment', () => {
  const up = { points: 20, direction: 'up' as const, significant: true, verdict: 'better' as const };
  const flat = { points: 1, direction: 'up' as const, significant: false, verdict: 'neutral' as const };
  const better = { points: -8, direction: 'down' as const, significant: true, verdict: 'better' as const };
  const worse = { points: 9, direction: 'up' as const, significant: true, verdict: 'worse' as const };

  it('reads both improving only when training clearly rose and behaviour clearly improved', () => {
    expect(alignment({ training: up, maturityEvolution: 'IMPROVING', click: null, report: null })).toBe('both-improving');
    expect(alignment({ training: up, maturityEvolution: 'STEADY', click: better, report: null })).toBe('both-improving');
  });

  it('says the training rose without a visible behaviour gain — never that it failed', () => {
    expect(alignment({ training: up, maturityEvolution: 'STEADY', click: flat, report: null })).toBe('training-up-no-behaviour-gain');
    expect(alignment({ training: up, maturityEvolution: 'DECLINING', click: null, report: null })).toBe('training-up-no-behaviour-gain');
    expect(alignment({ training: up, maturityEvolution: 'IMPROVING', click: worse, report: null })).toBe('mixed-signals');
  });

  it('is not comparable when a figure is missing or nothing moved clearly', () => {
    expect(alignment({ training: null, maturityEvolution: 'IMPROVING', click: better, report: null })).toBe('not-comparable');
    expect(alignment({ training: flat, maturityEvolution: 'STEADY', click: flat, report: flat })).toBe('not-comparable');
    expect(alignment({ training: up, maturityEvolution: 'INSUFFICIENT_DATA', click: null, report: null })).toBe('not-comparable');
  });

  it('keeps training that fell, and behaviour that improved on its own, apart', () => {
    expect(alignment({ training: { ...up, points: -15, direction: 'down', verdict: 'worse' }, maturityEvolution: 'STEADY', click: null, report: null })).toBe('training-down');
    expect(alignment({ training: flat, maturityEvolution: 'IMPROVING', click: null, report: null })).toBe('behaviour-up-without-training-rise');
  });
});

describe('populationRows', () => {
  const g = (o: Partial<GroupRow>): GroupRow => ({ groupId: 'x', name: 'X', users: 10, measured: 10, suppressed: false, suppressedReason: null, maturity: 60, band: 'PRACTICE', score: 40, riskLevel: 'MODERATE', trend: 'STABLE', evolution: 'STEADY', confidence: 70, clickRate: 0.2, reportingRate: 0.2, coverage: 1, workOn: null, ...o });

  it('lists only the groups the risk module shows, weakest first, unmeasured last', () => {
    const { rows, hidden } = populationRows([g({ groupId: 'a', name: 'A', maturity: 80 }), g({ groupId: 'b', name: 'B', maturity: 40, band: 'REINFORCE' }), g({ groupId: 'c', name: 'C', maturity: null, band: 'NOT_MEASURED' }), g({ groupId: 'd', name: 'D', suppressed: true, maturity: null })], null, null);
    expect(rows.map((r) => r.groupId)).toEqual(['b', 'a', 'c']);
    expect(hidden).toBe(1);
  });

  it('never rebuilds a group the risk module hides from the Academy figures', () => {
    const { rows } = populationRows([g({ groupId: 'd', suppressed: true })], [{ groupId: 'd', name: 'D', people: 6, trainedPeople: 1, assigned: 1, completed: 1 }], 0.5);
    expect(rows).toEqual([]);
  });

  it('flags a weak group whose training coverage is below the organisation’s — and only then', () => {
    const academyGroups = [{ groupId: 'b', name: 'B', people: 10, trainedPeople: 2, assigned: 3, completed: 2 }, { groupId: 'a', name: 'A', people: 10, trainedPeople: 2, assigned: 3, completed: 2 }];
    const { rows } = populationRows([g({ groupId: 'b', name: 'B', maturity: 40, band: 'REINFORCE' }), g({ groupId: 'a', name: 'A', maturity: 80, band: 'SOLID' })], academyGroups, 0.4);
    expect(rows.find((r) => r.groupId === 'b')).toMatchObject({ trainingCoverage: 0.2, trainingGap: true });
    expect(rows.find((r) => r.groupId === 'a')?.trainingGap).toBe(false);
    expect(populationRows([g({ groupId: 'b', band: 'REINFORCE' })], null, 0.4).rows[0]).toMatchObject({ trainingCoverage: null, trainingGap: false });
  });
});

describe('sentinelReading', () => {
  const base = { computedAt: '2026-11-28T10:00:00Z', definitions: {}, limitedControls: [], topRecommendations: [] };
  it('distinguishes not connected, no data and a real posture', () => {
    expect(sentinelReading({ ...base, metrics: null, connections: [] } as never).state).toBe('not-connected');
    expect(sentinelReading({ ...base, metrics: { posture: 'NO_DATA' }, connections: [{ id: 'c' }] } as never).state).toBe('no-data');
    const metrics = { posture: 'ATTENTION_NEEDED', mfa: { rate: 0.8, rateIsPartial: true, evaluable: 40 }, privileged: { atRisk: 2, evaluable: 5 }, findings: { open: { CRITICAL: 1, HIGH: 3 } }, controls: { stale: 0, notRun: 2 } };
    expect(sentinelReading({ ...base, metrics, connections: [{ id: 'c' }] } as never)).toMatchObject({ state: 'ready', posture: 'ATTENTION_NEEDED', mfa: { rate: 0.8, partial: true }, openCritical: 1, openHigh: 3 });
  });
});

describe('riskPriorities', () => {
  const item = (key: string, band: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW', score: number, nature = 'BEHAVIOR') => ({ key, code: key, nature, title: key, reason: 'r', action: { type: 't', label: 'Agir', href: '/x' }, reviewHref: null, priority: { band, score } }) as never;
  it('keeps the Action Center order (band, then score), drops good news, and caps the list', () => {
    const list = riskPriorities([item('low', 'LOW', 90), item('crit', 'CRITICAL', 61), item('high-b', 'HIGH', 45), item('high-a', 'HIGH', 50), item('good', 'CRITICAL', 99, 'POSITIVE')], 3);
    expect(list.map((i) => i.title)).toEqual(['crit', 'high-a', 'high-b']);
  });
});

describe('qualityFacts', () => {
  it('lists what limits each module and always states that the effect reading is observational', () => {
    const facts = qualityFacts({ risk: { state: 'LOW_CONFIDENCE', maturity: { reliability: { level: 'LOW' } }, coverage: { percent: 63 } } as never, simulation: { measurement: { pending: [{}] }, analysis: { reliability: 'indicative' } } as never, academy: academy({ population: 20, current: win({ completed: 2 }) }), sentinel: { state: 'not-connected' } });
    expect(facts.map((f) => f.fact)).toEqual(['risk-low-reliability', 'risk-partial-coverage', 'simulation-pending', 'simulation-thin', 'academy-thin', 'academy-no-scores', 'sentinel-not-connected', 'effect-observational']);
  });
});

describe('moduleState', () => {
  it('maps access refusals to « forbidden », failures to « error », and never to an empty success', () => {
    expect(moduleState({ isLoading: false, isError: false, error: null, data: null }, false)).toBe('forbidden');
    expect(moduleState({ isLoading: true, isError: false, error: null, data: undefined }, true)).toBe('loading');
    expect(moduleState({ isLoading: false, isError: true, error: new HttpError('x', 403), data: undefined }, true)).toBe('forbidden');
    expect(moduleState({ isLoading: false, isError: true, error: new HttpError('x', 500), data: undefined }, true)).toBe('error');
    expect(moduleState({ isLoading: false, isError: false, error: null, data: {} }, true)).toBe('ready');
  });
});
