import { describe, expect, it } from 'vitest';
import type { BehaviorCard, CoverageBlock, MaturityBlock } from './risk';
import { PERIOD_LABEL, behaviorHighlights, buildChartModel, chartSummary, eventsSummary, evolutionReading, lastUpdateText, measuredText, reliabilityExplanation, signed } from './risk-dashboard';

const maturity = (over: Partial<MaturityBlock> = {}): MaturityBlock => ({ value: 66, band: 'PRACTICE', bandLabel: 'À pratiquer', change: 2, evolution: 'STEADY', evolutionLabel: 'Stable', reliability: { level: 'LOW', label: 'Fiabilité faible' }, ...over });
const behavior = (key: BehaviorCard['key'], mastery: number | null, over: Partial<BehaviorCard> = {}): BehaviorCard => ({
  key, label: key, definition: '', mastery, band: mastery === null ? 'NOT_MEASURED' : mastery >= 75 ? 'SOLID' : mastery >= 50 ? 'PRACTICE' : 'REINFORCE', bandLabel: '', evolution: 'INSUFFICIENT_DATA', evolutionLabel: '',
  coverage: { measured: 12, total: 24, percent: 50, belowThreshold: false }, finding: '', action: null, ...over,
});
const coverage = (over: Partial<CoverageBlock> = {}): CoverageBlock => ({
  total: 24, measured: 12, percent: 50, belowThreshold: false,
  behaviors: [{ key: 'recognize', label: 'Reconnaître les leurres', measured: 12 }, { key: 'credentials', label: 'Protéger ses identifiants', measured: 12 }, { key: 'report', label: 'Signaler les menaces', measured: 12 }, { key: 'learn', label: 'Se former et progresser', measured: 0 }],
  limits: ['La mesure repose sur des simulations et des formations : elle ne rend pas compte d’incidents réels.', 'Moins de 60 % des collaborateurs ont été testés : la mesure n’est pas encore représentative.', 'La fiabilité est encore faible : peu de simulations par personne.'],
  ...over,
});

describe('evolutionReading — one figure, the headline\'s own', () => {
  it('quotes maturity.change over the CHOSEN period, never a fixed window', () => {
    for (const period of ['30d', '90d', '180d', '1y'] as const) {
      const r = evolutionReading(maturity({ change: 7, evolution: 'IMPROVING', evolutionLabel: 'En progression' }), period);
      expect(r.detail).toBe(`+7 points sur ${PERIOD_LABEL[period]}`);
    }
  });
  it('derives where we came from from that same change', () => {
    expect(evolutionReading(maturity({ value: 66, change: 2 }), '90d').previous).toBe(64);
    expect(evolutionReading(maturity({ value: 60, change: -6, evolution: 'DECLINING', evolutionLabel: 'En recul' }), '90d').detail).toBe('−6 points sur 90 jours');
  });
  it('says a small gap is not a progression, instead of leaving « +2 » next to « stable » unexplained', () => {
    expect(evolutionReading(maturity({ change: 2 }), '90d').detail).toMatch(/\+2 points sur 90 jours : écart trop faible/);
    expect(evolutionReading(maturity({ change: 1 }), '30d').detail).toMatch(/\+1 point sur 30 jours/);
  });
  it('explains why there is no comparison, and shows no previous value', () => {
    const r = evolutionReading(maturity({ change: null, evolution: 'INSUFFICIENT_DATA', evolutionLabel: 'Pas encore comparable' }), '90d');
    expect(r.comparable).toBe(false);
    expect(r.previous).toBeNull();
    expect(r.detail).toContain('deux mesures fiables');
    expect(r.detail).toContain('90 jours');
  });
});

describe('behaviorHighlights', () => {
  it('names the lowest measured behaviour to reinforce and the most advanced one', () => {
    const h = behaviorHighlights([behavior('recognize', 73), behavior('credentials', 82), behavior('report', 25), behavior('learn', null)]);
    expect(h.toReinforce?.key).toBe('report');
    expect(h.strongest?.key).toBe('credentials');
    expect(h.measuredCount).toBe(3);
  });
  it('ignores hidden and unmeasured behaviours — never an unmeasured one as the weak point', () => {
    const h = behaviorHighlights([behavior('recognize', null, { coverage: { measured: null, total: 24, percent: null, belowThreshold: true } }), behavior('credentials', null), behavior('report', 60), behavior('learn', null)]);
    expect(h.toReinforce?.key).toBe('report');
    expect(h.strongest).toBeNull();
  });
  it('has nothing to reinforce when everything measured is solid, and nothing to compare with a single behaviour', () => {
    expect(behaviorHighlights([behavior('recognize', 80), behavior('report', 90)]).toReinforce).toBeNull();
    expect(behaviorHighlights([behavior('recognize', 40)]).strongest).toBeNull();
    expect(behaviorHighlights(null)).toEqual({ strongest: null, toReinforce: null, measuredCount: 0 });
  });
});

describe('buildChartModel', () => {
  const series = [['2026-06-08', 48], ['2026-07-08', 51], ['2026-08-07', 53], ['2026-09-06', 55], ['2026-10-06', 59], ['2026-11-19', 64], ['2026-11-25', 66]].map(([date, maturity]) => ({ date: date as string, maturity: maturity as number }));
  it('puts the points on the chosen window, not on first-to-last', () => {
    const m = buildChartModel(series, [], '90d');
    expect(m.windowEnd).toBe('2026-11-25');
    expect(m.windowStart).toBe('2026-08-27');
    expect(m.points.map((p) => p.date)).toEqual(['2026-09-06', '2026-10-06', '2026-11-19', '2026-11-25']);
    expect(m.points[m.points.length - 1].t).toBe(1);
    expect(m.points[0].t).toBeGreaterThan(0);
  });
  it('keeps empty months empty on a long window', () => {
    const m = buildChartModel(series.slice(-2), [], '1y');
    expect(m.points[0].t).toBeGreaterThan(0.9);
  });
  it('flags a low sample and cuts the line across a gap', () => {
    const few = buildChartModel([{ date: '2026-09-01', maturity: 50 }, { date: '2026-10-30', maturity: 60 }, { date: '2026-11-01', maturity: 62 }], [], '90d');
    expect(few.lowSample).toBe(true);
    expect(few.hasGap).toBe(true);
    expect(few.runs).toEqual([[0], [1, 2]]);
    expect(buildChartModel(series, [], '1y').lowSample).toBe(false);
  });
  it('skips unmeasured days and handles an empty series', () => {
    const m = buildChartModel([{ date: '2026-11-01', maturity: null }, { date: '2026-11-20', maturity: 70 }], [], '30d');
    expect(m.points).toHaveLength(1);
    expect(buildChartModel([], [], '90d').points).toHaveLength(0);
    expect(chartSummary(buildChartModel([], [], '90d'))).toBe('Aucune mesure sur la période.');
    expect(chartSummary(m)).toContain('Une seule mesure');
  });
  it('groups events of the same day and kind, and keeps only those inside the window', () => {
    const m = buildChartModel(series, [
      { date: '2026-11-19', type: 'CAMPAIGN', label: 'A' }, { date: '2026-11-19', type: 'CAMPAIGN', label: 'B' }, { date: '2026-10-06', type: 'INTERVENTION', label: 'Formation' }, { date: '2026-06-08', type: 'CAMPAIGN', label: 'Hors fenêtre' },
    ], '90d');
    expect(m.events).toHaveLength(2);
    expect(m.events[1].label).toBe('A · B');
    expect(eventsSummary(m)).toBe('1 jour de campagne · 1 intervention mesurée');
  });
  it('summarises the series in words', () => {
    expect(chartSummary(buildChartModel(series, [], '1y'))).toBe('7 mesures du 8 juin au 25 nov. : de 48 à 66 sur 100, entre 48 et 66.');
  });
});

describe('reliabilityExplanation', () => {
  const base = { reliability: { level: 'LOW' as const, label: 'Fiabilité faible' }, coverage: coverage(), minGroupSize: 5 };
  it('explains a low reliability with what is actually in the data', () => {
    const r = reliabilityExplanation(base);
    expect(r.reasons.join(' ')).toContain('Seules 12 personnes sur 24 ont été testées (50 %)');
    expect(r.reasons.join(' ')).toContain('« Se former et progresser » n’est pas encore mesuré');
    expect(r.reasons.join(' ')).toContain('peu de simulations par personne');
  });
  it('keeps the method limit out of the reasons and never says the same thing twice', () => {
    const r = reliabilityExplanation(base);
    expect(r.reasons.some((x) => x.startsWith('La mesure repose sur des simulations'))).toBe(false);
    expect(r.reasons.filter((x) => x.includes('60 %')).length).toBe(0);
    expect(r.methodLimits.length).toBeGreaterThan(0);
    expect(new Set(r.reasons).size).toBe(r.reasons.length);
  });
  it('proposes existing destinations, once each', () => {
    const r = reliabilityExplanation(base);
    const hrefs = r.improvements.map((i) => i.href);
    expect(hrefs).toContain('/campaigns?create=1');
    expect(hrefs).toContain('/formations');
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });
  it('says a hidden behaviour is hidden, without a number', () => {
    const r = reliabilityExplanation({ ...base, coverage: coverage({ behaviors: [{ key: 'recognize', label: 'Reconnaître les leurres', measured: null }] }) });
    expect(r.reasons.join(' ')).toContain('« Reconnaître les leurres » repose sur moins de 5 personnes');
  });
  it('has nothing to fix when the measure is high and complete', () => {
    const r = reliabilityExplanation({ reliability: { level: 'HIGH', label: 'Fiabilité élevée' }, coverage: coverage({ measured: 22, percent: 92, behaviors: coverage().behaviors.map((b) => ({ ...b, measured: 22 })), limits: [coverage().limits[0]] }), minGroupSize: 5 });
    expect(r.improvements).toEqual([]);
    expect(r.reasons).toEqual(['Aucune limite particulière à signaler sur les données actuelles.']);
  });
});

describe('small formatters', () => {
  it('writes signed numbers with a real minus', () => { expect(signed(3)).toBe('+3'); expect(signed(-3)).toBe('−3'); expect(signed(0)).toBe('0'); });
  it('quotes coverage, or the absence of a figure', () => {
    expect(measuredText({ measured: 12, total: 24, percent: 50 }, 5)).toBe('12 sur 24 (50 %)');
    expect(measuredText({ measured: null, total: 24, percent: null }, 5)).toBe('Moins de 5 personnes mesurées');
  });
  it('says how old a calculation is', () => {
    const now = new Date('2026-11-25T15:00:00').getTime();
    expect(lastUpdateText(null, now)).toBe('Jamais calculé');
    expect(lastUpdateText('2026-11-25T14:57:00', now)).toBe('Il y a 3 min');
    expect(lastUpdateText('2026-11-25T09:10:00', now)).toMatch(/^Aujourd’hui à 09[:h]10$/);
    expect(lastUpdateText('2026-11-12T09:10:00', now)).toMatch(/^Le 12 novembre à/);
  });
});

describe('reduced overview', () => {
  it('draws a chart from a series alone (an offer without the detail sends no markers)', () => {
    const m = buildChartModel([{ date: '2026-11-01', maturity: 60 }, { date: '2026-11-20', maturity: 64 }], [], '30d');
    expect(m.points).toHaveLength(2);
    expect(m.events).toEqual([]);
  });
});
