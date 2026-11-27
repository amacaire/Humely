import { describe, expect, it } from 'vitest';
import type { EmployeeProfile, ProfileBehavior, Recommendation } from './risk';
import { attentionSigns, countsByFilter, distinctFacts, encouragingSigns, factorColumns, groupBehaviors, groupFacts, groupRecommendations, indexSeries, indexTrendSign, readMovements, readSeries, reportSentence, signedPoints, timelineDays, trainingSteps, trainingSummary } from './risk-report';

const b = (key: ProfileBehavior['key'], mastery: number | null, band: ProfileBehavior['band']): ProfileBehavior => ({ key, label: key, definition: '', mastery, band, bandLabel: '', finding: '' });
const cur = (over: Partial<NonNullable<EmployeeProfile['current']>> = {}): NonNullable<EmployeeProfile['current']> => ({ score: 49, maturity: 51, evolution: 'STEADY', riskLevel: 'MODERATE', confidence: 88, dataState: 'HIGH_CONFIDENCE', dataQuality: 'HIGH', trend: 'STABLE', trendChange: -4, trendWindowDays: 30, previousScore: 53, momentum: 'STABLE', lastAssessmentAt: null, exposureCount: 39, ...over });
const outcome = (before: number | null, after: number | null, significance = 'SIGNIFICANT') => ({ significance, beforeScore: before, afterScore: after, riskReduction: before !== null && after !== null ? before - after : null, measurementWindowDays: 30 });
const iv = (id: string, at: string | null, o: ReturnType<typeof outcome> | null): EmployeeProfile['interventions'][number] => ({ id, status: 'DONE', startedAt: '2026-10-01', completedAt: at, outcome: o });

describe('behaviour groups — the four bands, read for what they say', () => {
  const four = [b('recognize', 39, 'REINFORCE'), b('credentials', 57, 'PRACTICE'), b('report', 3, 'REINFORCE'), b('learn', 50, 'PRACTICE')];
  it('puts « à renforcer » before « à pratiquer », weakest first, and starts with the server\'s own choice', () => {
    const g = groupBehaviors(four, 'report');
    expect(g.toStrengthen.map((x) => x.key)).toEqual(['report', 'recognize', 'learn', 'credentials']);
    expect(g.first?.key).toBe('report');
    expect(g.works).toEqual([]);
  });
  it('keeps solid behaviours as what works, and unmeasured ones neutral — never as a weakness', () => {
    const g = groupBehaviors([b('recognize', 80, 'SOLID'), b('credentials', null, 'NOT_MEASURED'), b('report', 20, 'REINFORCE')], null);
    expect(g.works.map((x) => x.key)).toEqual(['recognize']);
    expect(g.notMeasured.map((x) => x.key)).toEqual(['credentials']);
    expect(g.toStrengthen.map((x) => x.key)).toEqual(['report']);
    expect(g.first?.key).toBe('report');
    expect(groupBehaviors(null, null)).toEqual({ works: [], toStrengthen: [], notMeasured: [], first: null });
  });
});

describe('signs', () => {
  it('reads a fall of the index as favourable even when the movement is called « stable »', () => {
    expect(indexTrendSign(cur())?.favourable).toBe(true);
    expect(indexTrendSign(cur())?.sign.detail).toBe('53 → 49 en 30 jours (−4)');
    expect(indexTrendSign(cur({ trendChange: 5, previousScore: 44 }))?.favourable).toBe(false);
    expect(indexTrendSign(cur({ trendChange: null }))).toBeNull();
    expect(indexTrendSign(cur({ trendChange: 0 }))).toBeNull();
  });
  it('lists only what the evaluation holds: the index, the counted positive signals, the readings after a training', () => {
    const signs = encouragingSigns({ current: cur(), positiveSignals: [{ type: 'RETEST_SUCCESS', label: 'Retests réussis', count: 4, direction: undefined } as never, { type: 'TRAINING_ENGAGEMENT', label: 'Formation suivie', direction: 'RISK_REDUCING', impact: -10 } as never], interventions: [iv('1', '2026-10-02', outcome(67, 51)), iv('2', '2026-10-09', outcome(54, 55))] });
    expect(signs.map((s) => s.key)).toEqual(['index', 'RETEST_SUCCESS', 'after-training']);
    expect(signs[2].label).toBe('Indice plus bas après 1 formation');
    expect(signs[2].detail).toContain('pas la preuve');
    expect(encouragingSigns({ current: cur({ trendChange: 3, previousScore: 40 }), positiveSignals: [], interventions: [] })).toEqual([]);
  });
  it('flags a rising index as attention, not as a verdict', () => {
    expect(attentionSigns({ current: cur({ trendChange: 6, previousScore: 40 }), positiveSignals: [], interventions: [] })[0].label).toBe('L’indice a augmenté');
    expect(attentionSigns({ current: cur(), positiveSignals: [], interventions: [] })).toEqual([]);
  });
  it('writes one sentence: what works, then where to start', () => {
    const g = groupBehaviors([b('recognize', 80, 'SOLID'), b('report', 20, 'REINFORCE')], 'report');
    expect(reportSentence(g, [])).toBe('Ce qui fonctionne : recognize. À renforcer en premier : report.');
    expect(reportSentence(groupBehaviors([b('report', 20, 'REINFORCE')], 'report'), [{ key: 'index', label: 'L’indice a baissé', detail: null }])).toBe('Des signes encourageants : l’indice a baissé. À renforcer en premier : report.');
    expect(reportSentence(groupBehaviors([], null), [])).toBe('Aucun comportement à renforcer en priorité.');
  });
});

describe('after a training', () => {
  const ivs = [iv('c', '2026-11-01', outcome(75, 54)), iv('a', '2026-10-01', outcome(54, 55)), iv('b', '2026-10-15', outcome(67, 51)), iv('x', '2026-10-20', outcome(null, null, 'INSUFFICIENT')), iv('n', null, null)];
  it('keeps measured readings only, oldest first, and counts what is not measured apart', () => {
    const { steps, insufficient } = trainingSteps(ivs);
    expect(steps.map((s) => s.id)).toEqual(['a', 'b', 'c']);
    expect(steps.map((s) => s.delta)).toEqual([1, -16, -21]);
    expect(insufficient).toBe(1);
  });
  it('counts, without turning them into an efficacy rate', () => {
    expect(trainingSummary(ivs)).toEqual({ total: 3, lower: 2, higher: 1, same: 0, insufficient: 1 });
  });
});

describe('facts filed under their behaviour', () => {
  it('files each sentence by what it speaks of, and keeps the rest visible', () => {
    const g = groupFacts(['A interagi avec le lien dans 20 simulations sur 39 (90 derniers jours).', 'A saisi des informations sur une page de connexion simulée dans 11 simulations.', 'N’a signalé aucune des 39 simulations reçues.', 'A terminé 9 formations sur 11 assignées (2 en attente).', 'Après une formation : 4 nouveaux tests réussis, 5 non réussis.', 'Autre chose.']);
    expect(g.recognize).toHaveLength(1); expect(g.credentials).toHaveLength(1); expect(g.report).toHaveLength(1); expect(g.learn).toHaveLength(2); expect(g.other).toEqual(['Autre chose.']);
  });
});

describe('recommendations', () => {
  const r = (ruleCode: string): Recommendation => ({ ruleCode, title: ruleCode, description: '', reason: '', priority: 1, action: { type: '', label: '', href: '/x' }, expectedOutcome: '' });
  it('files them by behaviour, keeps good news apart, and keeps what it cannot place', () => {
    const g = groupRecommendations([r('REPEATED_PHISHING_FAILURE'), r('LOW_REPORTING_RATE'), r('TRAINING_NOT_COMPLETED'), r('SUCCESSFUL_RETEST'), r('SOMETHING_NEW')]);
    expect(Object.keys(g.byBehavior).sort()).toEqual(['learn', 'recognize', 'report']);
    expect(g.consolidate.map((x) => x.ruleCode)).toEqual(['SUCCESSFUL_RETEST']);
    expect(g.other.map((x) => x.ruleCode)).toEqual(['SOMETHING_NEW']);
  });
});

describe('what counts in the index', () => {
  it('puts both sides on ONE scale, sorted by weight, and drops nothing', () => {
    const c = factorColumns([
      { type: 'A', label: 'a', impact: 5.6, direction: 'RISK_INCREASING', evidenceCount: 11, periodDays: 90 }, { type: 'B', label: 'b', impact: 4.4, direction: 'RISK_INCREASING', evidenceCount: 20, periodDays: 90 },
      { type: 'C', label: 'c', impact: -10, direction: 'RISK_REDUCING', evidenceCount: 9, periodDays: 90 }, { type: 'D', label: 'd', impact: -2.5, direction: 'RISK_REDUCING', evidenceCount: 9, periodDays: 90 }, { type: 'E', label: 'no impact' },
    ]);
    expect(c.raising.map((x) => x.type)).toEqual(['A', 'B']);
    expect(c.lowering.map((x) => x.type)).toEqual(['C', 'D']);
    expect(c.scale).toBe(10);
    expect(c.lowering[0].width).toBe(100);
    expect(c.raising[0].width).toBe(56);
    expect(c.lowering[1].width).toBe(25);
  });
  it('writes signed points with a real minus', () => { expect(signedPoints(5.6)).toBe('+5,6'); expect(signedPoints(-10)).toBe('−10'); expect(signedPoints(0)).toBe('0'); });
});

describe('the index over time', () => {
  const history = [{ date: '2026-09-19', score: 61, maturity: 39 }, { date: '2026-09-20', score: 69, maturity: 31 }, { date: '2026-10-08', score: 64, maturity: 36 }, { date: '2026-10-09', score: 53, maturity: 47 }, { date: '2026-11-24', score: 49, maturity: 51 }, { date: '2026-11-25', score: null, maturity: null }];
  it('reads initial, current, net change and the biggest steps between two evaluations', () => {
    const r = readSeries(indexSeries(history))!;
    expect(r.first.score).toBe(61); expect(r.last.score).toBe(49); expect(r.delta).toBe(-12); expect(r.count).toBe(5);
    expect(r.steps.biggestFall).toMatchObject({ delta: -11 }); expect(r.steps.biggestFall?.to.date).toBe('2026-10-09');
    expect(r.steps.biggestRise).toMatchObject({ delta: 8 });
    expect(readSeries(indexSeries(history.slice(0, 1)))).toBeNull();
  });
  it('orders the variations chronologically and says once how many had no event', () => {
    const m = (from: string, delta: number, cause: 'EVENTS' | 'TIME_DECAY') => ({ from, to: from, fromScore: 60, toScore: 60 + delta, delta, cause, events: [] });
    const r = readMovements([m('2026-10-08', -11, 'TIME_DECAY'), m('2026-09-19', 8, 'TIME_DECAY'), m('2026-09-23', -5, 'EVENTS')]);
    expect(r.rows.map((x) => x.from)).toEqual(['2026-09-19', '2026-09-23', '2026-10-08']);
    expect(r.withoutEvent).toBe(2);
  });
});

describe('timeline', () => {
  const ev = (at: string, kind: string) => ({ at, kind, label: kind });
  const timeline = [ev('2026-11-24T10:00:00Z', 'SENT'), ev('2026-11-24T10:05:00Z', 'CLICKED'), ev('2026-11-10T08:00:00Z', 'TRAINING_COMPLETED'), ev('2026-10-02T09:00:00Z', 'SENT'), ev('2026-10-03T09:00:00Z', 'OUTCOME')];
  it('groups by the day it happened, most recent first, and keeps every event reachable', () => {
    const r = timelineDays(timeline, 'all', 3);
    expect(r.days.map((d) => d.day)).toEqual(['2026-11-24', '2026-11-10']);
    expect(r.days[0].events.map((e) => e.kind)).toEqual(['CLICKED', 'SENT']);
    expect(r).toMatchObject({ shown: 3, total: 5 });
    expect(timelineDays(timeline, 'all', 99).shown).toBe(5);
  });
  it('filters by kind and counts each filter', () => {
    expect(timelineDays(timeline, 'simulations', 10).total).toBe(2);
    expect(timelineDays(timeline, 'results', 10).days[0].day).toBe('2026-10-03');
    expect(countsByFilter(timeline)).toEqual({ all: 5, simulations: 2, interactions: 1, reports: 0, trainings: 1, results: 1 });
  });
});

describe('distinctFacts', () => {
  it('drops a fact that only repeats the finding (same figures, other words) and keeps the others', () => {
    expect(distinctFacts('Interaction avec le lien dans 20 simulations sur 39 (90 jours).', ['A interagi avec le lien dans 20 simulations sur 39 (90 derniers jours).', 'Autre fait : 4 sur 6.'])).toEqual(['Autre fait : 4 sur 6.']);
    expect(distinctFacts('Pas encore mesuré.', ['Un fait.'])).toEqual(['Un fait.']);
  });
});
