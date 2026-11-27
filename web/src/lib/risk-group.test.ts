import { describe, expect, it } from 'vitest';
import type { BehaviorCard, MaturityBlock, Recommendation } from './risk';
import { behaviorState, groupActionPlan, groupDiagnosis, hiddenBehaviorReason, seriesFacts, seriesFactsText, splitBehaviors, trustFactors, zoomDomain } from './risk-group';

const card = (key: BehaviorCard['key'], mastery: number | null, over: Partial<BehaviorCard> = {}): BehaviorCard => ({
  key, label: { recognize: 'Reconnaître les leurres', credentials: 'Protéger ses identifiants', report: 'Signaler les menaces', learn: 'Se former et progresser' }[key], definition: '', mastery,
  band: mastery === null ? 'NOT_MEASURED' : mastery >= 75 ? 'SOLID' : mastery >= 50 ? 'PRACTICE' : 'REINFORCE', bandLabel: '', evolution: 'INSUFFICIENT_DATA', evolutionLabel: '',
  coverage: { measured: 4, total: 5, percent: 80, belowThreshold: false }, finding: 'constat', action: null, ...over,
});
const hidden = (key: BehaviorCard['key']) => card(key, null, { coverage: { measured: null, total: 5, percent: null, belowThreshold: true } });
const maturity = (over: Partial<MaturityBlock> = {}): MaturityBlock => ({ value: 59, band: 'PRACTICE', bandLabel: 'À pratiquer', change: null, evolution: 'INSUFFICIENT_DATA', evolutionLabel: 'Pas encore comparable', reliability: { level: 'LOW', label: 'Faible' }, ...over });

// The page of the brief: two behaviours measured, two hidden.
const brief = [card('recognize', 61), hidden('credentials'), card('report', 18), hidden('learn')];

describe('behaviorState', () => {
  it('tells a hidden behaviour from one nobody is measured on, and neither is a score', () => {
    expect(behaviorState(hidden('learn'))).toBe('HIDDEN');
    expect(behaviorState(card('learn', null, { coverage: { measured: 0, total: 5, percent: 0, belowThreshold: false } }))).toBe('UNMEASURED');
    expect(behaviorState(card('report', 0))).toBe('MEASURED'); // a real zero is a measure
  });
});

describe('splitBehaviors', () => {
  it('finds the priority, the strongest and the gap among the measured ones only', () => {
    const split = splitBehaviors(brief);
    expect(split.measured.map((b) => b.key)).toEqual(['recognize', 'report']);
    expect(split.hidden.map((b) => b.key)).toEqual(['credentials', 'learn']);
    expect(split.priority?.key).toBe('report');
    expect(split.strongest?.key).toBe('recognize');
    expect(split.gap).toBe(43);
  });
  it('has no priority when the weakest measured behaviour is solid', () => {
    const split = splitBehaviors([card('recognize', 90), card('report', 80)]);
    expect(split.priority).toBeNull();
    expect(split.strongest?.key).toBe('recognize');
    expect(split.gap).toBe(10);
  });
  it('has no strongest and no gap with one measured behaviour or with all at the same level', () => {
    expect(splitBehaviors([card('recognize', 40), hidden('report')]).strongest).toBeNull();
    expect(splitBehaviors([card('recognize', 40), card('report', 40)])).toMatchObject({ strongest: null, gap: null });
  });
  it('handles nothing', () => {
    expect(splitBehaviors(null)).toMatchObject({ measured: [], priority: null, strongest: null, gap: null });
  });
});

describe('groupDiagnosis', () => {
  it('names the band, the priority, the strongest, and cautions about a fragile measure', () => {
    const d = groupDiagnosis({ maturity: maturity(), behaviors: brief, minGroupSize: 3 });
    expect(d.lead).toContain('« À pratiquer »');
    expect(d.lead).toContain('Signaler les menaces est le comportement à renforcer en priorité (18/100)');
    expect(d.lead).toContain('Le plus avancé : Reconnaître les leurres (61/100).');
    expect(d.caution).toMatch(/orientation, pas comme un verdict/);
    expect(d.withheld).toBe('2 comportements ne sont pas affichés : moins de 3 personnes mesurées.');
  });
  it('says nothing to reinforce when everything measured is solid, and no caution at high reliability', () => {
    const d = groupDiagnosis({ maturity: maturity({ band: 'SOLID', reliability: { level: 'HIGH', label: 'Élevée' } }), behaviors: [card('recognize', 80)], minGroupSize: 3 });
    expect(d.lead).toContain('Tous les comportements mesurés sont solides');
    expect(d.caution).toBeNull();
    expect(d.withheld).toBeNull();
  });
  it('mixes hidden and unmeasured honestly', () => {
    const unmeasured = card('learn', null, { coverage: { measured: 0, total: 5, percent: 0, belowThreshold: false } });
    expect(groupDiagnosis({ maturity: maturity(), behaviors: [card('report', 30), hidden('credentials'), unmeasured], minGroupSize: 3 }).withheld).toMatch(/^2 comportements ne peuvent pas encore être affichés/);
  });
});

describe('seriesFacts', () => {
  const series = [{ date: '2026-10-25', score: 42, maturity: 58, confidence: 40 }, { date: '2026-11-10', score: 44, maturity: 56, confidence: 40 }, { date: '2026-11-26', score: 41, maturity: 59, confidence: 40 }, { date: '2026-11-20', score: null, maturity: null, confidence: 0 }];
  it('counts the measures, not the empty days, and gives the range', () => {
    expect(seriesFacts(series)).toEqual({ count: 3, from: '2026-10-25', to: '2026-11-26', first: 58, last: 59, min: 56, max: 59 });
  });
  it('is null with nothing measured', () => {
    expect(seriesFacts([])).toBeNull();
    expect(seriesFacts(null)).toBeNull();
  });
  it('writes the numbers in one line', () => {
    const text = seriesFactsText(seriesFacts(series)!);
    expect(text).toContain('3 mesures');
    expect(text).toContain('de 58 à 59');
    expect(text).toContain('entre 56 et 59');
  });
  it('writes one measure as a measure, not a trend', () => {
    expect(seriesFactsText(seriesFacts([series[0]])!)).toMatch(/^1 mesure le /);
  });
});

describe('groupActionPlan', () => {
  const rec = (ruleCode: string, type: string, href: string, over: Partial<Recommendation> = {}): Recommendation => ({ ruleCode, title: `t-${ruleCode}`, description: '', reason: `r-${ruleCode}`, priority: 50, action: { type, label: 'Lancer une micro-formation phishing', href }, expectedOutcome: `e-${ruleCode}`, ...over });
  const id = '8c9f99ee-33ac-4839-8005-627302271209';

  it('opens the existing programme creation prefilled with the group for a training that answers a behaviour', () => {
    const [step] = groupActionPlan([rec('REPEATED_PHISHING_FAILURE', 'CREATE_TRAINING', '/formations')], id, false);
    expect(step.primary).toEqual({ label: 'Créer un programme pour ce groupe', href: `/programs?create=1&preset=recognize&group=${id}` });
    expect(step.secondary).toEqual({ label: 'Lancer une micro-formation phishing', href: '/formations' });
    expect(step.behavior).toBe('recognize');
    expect(step.expected).toBe('e-REPEATED_PHISHING_FAILURE');
  });
  it('keeps the server link as the only button for anything else', () => {
    const [step] = groupActionPlan([rec('TRAINING_NOT_COMPLETED', 'REVIEW', '/formations')], id, false);
    expect(step.primary.href).toBe('/formations');
    expect(step.secondary).toBeNull();
    expect(step.behavior).toBeNull();
  });
  it('ranks in the server order, marks the first, and keeps gains as « sustain »', () => {
    const steps = groupActionPlan([rec('LOW_REPORTING_RATE', 'CREATE_TRAINING', '/formations'), rec('GOOD_PROGRESS', 'LAUNCH_CAMPAIGN', '/campaigns/new')], id, true);
    expect(steps.map((s) => [s.rank, s.first, s.kind])).toEqual([[1, true, 'fix'], [2, false, 'sustain']]);
    expect(steps[0].review?.href).toBe(`/risk/employees?groupId=${id}`);
    expect(steps[1].review).toBeNull();
  });
  it('offers the people only to those allowed to see them', () => {
    expect(groupActionPlan([rec('LOW_REPORTING_RATE', 'CREATE_TRAINING', '/formations')], id, false)[0].review).toBeNull();
  });
});

describe('hiddenBehaviorReason', () => {
  it('quotes the threshold for a hidden behaviour and the finding for an unmeasured one', () => {
    expect(hiddenBehaviorReason(hidden('credentials'), 3)).toMatch(/Moins de 3 personnes mesurées/);
    expect(hiddenBehaviorReason(card('learn', null, { coverage: { measured: 0, total: 5, percent: 0, belowThreshold: false }, finding: 'rien à mesurer' }), 3)).toBe('rien à mesurer');
  });
});

describe('zoomDomain', () => {
  const facts = (min: number, max: number) => ({ count: 5, from: '2026-10-25', to: '2026-11-26', first: min, last: max, min, max });
  it('frames the measures on round values with a margin', () => {
    expect(zoomDomain(facts(56, 59))).toEqual([50, 65]);
  });
  it('is never less than 10 points tall and stays inside 0–100', () => {
    expect(zoomDomain(facts(59, 59))).toEqual([55, 65]);
    expect(zoomDomain(facts(1, 2))).toEqual([0, 10]);
    expect(zoomDomain(facts(98, 99))).toEqual([90, 100]);
  });
  it('offers no zoom when the range already fills the scale, or when nothing is measured', () => {
    expect(zoomDomain(facts(10, 90))).toBeNull();
    expect(zoomDomain(null)).toBeNull();
  });
});

describe('trustFactors', () => {
  it('says what limits the measure in the brief’s case: few simulations, two hidden behaviours, a good coverage', () => {
    const f = trustFactors({ reliability: 'LOW', behaviors: brief, coverage: { total: 5, measured: 4, percent: 80 }, minGroupSize: 3 });
    expect(f.map((x) => [x.key, x.status])).toEqual([['simulations', 'limit'], ['behaviors', 'limit'], ['coverage', 'ok']]);
    expect(f[1].text).toBe('2 comportements reposent sur moins de 3 personnes : ils ne sont pas affichés.');
    expect(f[2].text).toBe('4 personnes mesurées sur 5 (80 %) : une base représentative du groupe.');
  });
  it('has nothing to report when everything holds', () => {
    const f = trustFactors({ reliability: 'HIGH', behaviors: [card('recognize', 80), card('credentials', 70), card('report', 60), card('learn', 90)], coverage: { total: 10, measured: 9, percent: 90 }, minGroupSize: 3 });
    expect(f.every((x) => x.status === 'ok')).toBe(true);
  });
  it('calls a low coverage and a hidden coverage limits', () => {
    expect(trustFactors({ reliability: 'MEDIUM', behaviors: [], coverage: { total: 10, measured: 4, percent: 40 }, minGroupSize: 3 })[2].status).toBe('limit');
    expect(trustFactors({ reliability: 'MEDIUM', behaviors: [], coverage: { total: 10, measured: null, percent: null }, minGroupSize: 3 })[2].text).toMatch(/Moins de 3 personnes mesurées/);
  });
});
