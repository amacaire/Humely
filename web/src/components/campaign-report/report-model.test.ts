import { describe, expect, it } from 'vitest';
import {
  buildGroupViews, buildIndicators, buildProgression, buildReactionRows, delayParts, positiveFacts, reliabilityOf, reportSplit, scoreComparison, splitFindings, verdictView, wilsonInterval,
  type Analysis, type CampaignReport, type Finding, type ReactionPartition, type SamplePolicy, type Thresholds,
} from './report-model';

const THRESHOLDS: Thresholds = { HIGH_CLICK_RATE: 0.25, HIGH_SUBMISSION_RATE: 0.1, LOW_REPORT_RATE: 0.15, GROUP_DEVIATION: 0.15, SCORE_CHANGE: 8 };
const POLICY: SamplePolicy = { insufficientBelow: 10, reliableFrom: 30 };

function report(over: Partial<CampaignReport['kpis']> = {}, extra: Partial<CampaignReport> = {}): CampaignReport {
  return {
    campaign: { id: 'c', name: 'Test', status: 'COMPLETED', objective: 'REDUCE_CLICKS', startedAt: null, completedAt: null, scenario: null },
    funnel: [], behaviorBreakdown: {},
    kpis: { targeted: 48, sent: 48, failed: 0, openRate: 0.77, openDetectedUnique: 37, openInferredUnique: 0, clickRate: 0.292, clickedUnique: 14, visitedUnique: 14, submissionRate: 0.104, submittedUnique: 5, reportRate: 0.292, reportedUnique: 14, awarenessScore: 71, scoreExplanation: '', ...over },
    submissionMeasurable: 48,
    ...extra,
  };
}

const partition = (counts: Partial<Record<string, number>>, legacy = false): ReactionPartition => {
  const keys = ['REPORTED_FIRST', 'NO_ACTION', 'CLICKED_THEN_REPORTED', 'CLICKED', 'SUBMITTED_THEN_REPORTED', 'SUBMITTED'] as const;
  const categories = keys.map((key) => ({ key, label: key, definition: '', count: counts[key] ?? 0 }));
  return { total: categories.reduce((s, c) => s + c.count, 0), legacy, categories, reportsFromDetail: null };
};

describe('reliabilityOf', () => {
  it('follows the API sample policy', () => {
    expect(reliabilityOf(9, POLICY)).toBe('insufficient');
    expect(reliabilityOf(10, POLICY)).toBe('indicative');
    expect(reliabilityOf(29, POLICY)).toBe('indicative');
    expect(reliabilityOf(30, POLICY)).toBe('reliable');
    expect(reliabilityOf(Number.NaN, POLICY)).toBe('insufficient');
  });
});

describe('wilsonInterval', () => {
  it('brackets the observed rate and stays inside [0, 1]', () => {
    const i = wilsonInterval(14, 48)!;
    expect(i.low).toBeLessThan(14 / 48);
    expect(i.high).toBeGreaterThan(14 / 48);
    expect(wilsonInterval(0, 20)!.low).toBe(0);
    expect(wilsonInterval(20, 20)!.high).toBe(1);
  });
  it('has no interval without observations or with impossible counts', () => {
    expect(wilsonInterval(0, 0)).toBeNull();
    expect(wilsonInterval(5, 3)).toBeNull();
  });
});

describe('buildIndicators', () => {
  it('judges each rate on the right side of its own cutoff', () => {
    const [click, submission, reported] = buildIndicators(report(), THRESHOLDS, POLICY);
    expect(click).toMatchObject({ key: 'click', state: 'beyond', tone: 'watch', count: 14, base: 48 });
    expect(submission).toMatchObject({ key: 'submission', state: 'beyond', tone: 'alert', count: 5 });
    // The report rate is a MINIMUM: 29 % is above 15 %, which is good.
    expect(reported).toMatchObject({ key: 'report', state: 'within', tone: 'good', direction: 'min' });
  });

  it('flags a report rate under the minimum', () => {
    const reported = buildIndicators(report({ reportRate: 0.1, reportedUnique: 5 }), THRESHOLDS, POLICY)[2];
    expect(reported).toMatchObject({ state: 'beyond', tone: 'watch' });
  });

  it('shows a real zero as "none", not as a missing figure', () => {
    const [click, submission, reported] = buildIndicators(report({ clickRate: 0, clickedUnique: 0, submissionRate: 0, submittedUnique: 0, reportRate: 0, reportedUnique: 0 }), THRESHOLDS, POLICY);
    expect(click).toMatchObject({ state: 'none', value: 0, tone: 'good' });
    expect(submission).toMatchObject({ state: 'none', value: 0, tone: 'good' });
    // Nobody reported: a zero, and not a good one.
    expect(reported).toMatchObject({ state: 'none', value: 0, tone: 'watch' });
  });

  it('never turns an unmeasurable submission rate into a 0 %', () => {
    const submission = buildIndicators(report({ submissionRate: 0, submittedUnique: 0 }, { submissionMeasurable: 0 }), THRESHOLDS, POLICY)[1];
    expect(submission).toMatchObject({ state: 'unmeasured', value: null, judged: false, tone: 'neutral' });
  });

  it('does not rate an under-sampled campaign: figures stay, verdicts go', () => {
    const indicators = buildIndicators(report({ sent: 6, targeted: 6, clickedUnique: 3, clickRate: 0.5, submittedUnique: 1, submissionRate: 0.167, reportedUnique: 0, reportRate: 0 }), THRESHOLDS, POLICY);
    for (const indicator of indicators) expect(indicator).toMatchObject({ judged: false, tone: 'neutral' });
    expect(indicators[0].value).toBe(0.5);
  });

  it('tones a typed credential under the cutoff as attention, never as good', () => {
    const submission = buildIndicators(report({ submissionRate: 0.04, submittedUnique: 2 }), THRESHOLDS, POLICY)[1];
    expect(submission).toMatchObject({ state: 'within', tone: 'watch' });
  });
});

describe('buildReactionRows', () => {
  const p = partition({ REPORTED_FIRST: 11, NO_ACTION: 23, CLICKED_THEN_REPORTED: 2, CLICKED: 7, SUBMITTED_THEN_REPORTED: 1, SUBMITTED: 4 });

  it('regroups six exclusive categories into four rows that still add up to the sends', () => {
    const rows = buildReactionRows(p);
    expect(rows.map((r) => [r.id, r.count])).toEqual([['reported', 11], ['passive', 23], ['clicked', 9], ['submitted', 5]]);
    expect(rows.reduce((s, r) => s + r.count, 0)).toBe(p.total);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1, 10);
  });

  it('says how many of the mistakes were reported afterwards', () => {
    const rows = buildReactionRows(p);
    expect(rows.find((r) => r.id === 'clicked')!.laterReported).toBe(2);
    expect(rows.find((r) => r.id === 'submitted')!.laterReported).toBe(1);
    expect(rows.find((r) => r.id === 'reported')!.laterReported).toBeNull();
  });

  it('does not claim a split an archived report cannot support', () => {
    const rows = buildReactionRows(partition({ REPORTED_FIRST: 3, NO_ACTION: 10, CLICKED: 4, SUBMITTED: 1 }, true));
    expect(rows.find((r) => r.id === 'clicked')!.laterReported).toBeNull();
    expect(reportSplit(partition({ REPORTED_FIRST: 3 }, true))).toBeNull();
  });

  it('reconciles the reports: before + after = the report rate numerator', () => {
    expect(reportSplit(p)).toEqual({ before: 11, after: 3 });
  });
});

describe('positiveFacts', () => {
  const p = partition({ REPORTED_FIRST: 11, NO_ACTION: 23, CLICKED_THEN_REPORTED: 2, CLICKED: 7, SUBMITTED_THEN_REPORTED: 1, SUBMITTED: 4 });

  it('states what the figures support', () => {
    const facts = positiveFacts(report(), p, POLICY);
    expect(facts).toContainEqual({ id: 'reported-first', count: 11, total: 48 });
    // 48 − (2 + 7 + 1 + 4) = 34 people without a click or a typed password: a majority.
    expect(facts).toContainEqual({ id: 'no-error', count: 34, total: 48 });
    expect(facts.find((f) => f.id === 'no-credentials')).toBeUndefined();
  });

  it('celebrates the absence of credentials only when typing was possible', () => {
    const none = report({ submittedUnique: 0, submissionRate: 0 });
    expect(positiveFacts(none, p, POLICY).some((f) => f.id === 'no-credentials')).toBe(true);
    expect(positiveFacts({ ...none, submissionMeasurable: 0 }, p, POLICY).some((f) => f.id === 'no-credentials')).toBe(false);
  });

  it('says nothing flattering when most people clicked', () => {
    const bad = partition({ REPORTED_FIRST: 1, NO_ACTION: 5, CLICKED: 30, SUBMITTED: 12 });
    expect(positiveFacts(report(), bad, POLICY).some((f) => f.id === 'no-error')).toBe(false);
  });

  it('draws nothing from a sample too small to read', () => {
    expect(positiveFacts(report({ sent: 6 }), partition({ REPORTED_FIRST: 2, NO_ACTION: 4 }), POLICY)).toEqual([]);
  });
});

describe('splitFindings', () => {
  const f = (id: string, tone: Finding['tone'], weight: number): Finding => ({ id, tone, nature: 'observed', text: id, weight, key: true });
  it('splits by tone and orders by weight', () => {
    const split = splitFindings([f('a', 'attention', 10), f('b', 'positive', 5), f('c', 'attention', 90), f('d', 'neutral', 1)]);
    expect(split.vigilance.map((x) => x.id)).toEqual(['c', 'a']);
    expect(split.positives.map((x) => x.id)).toEqual(['b']);
    expect(split.context.map((x) => x.id)).toEqual(['d']);
  });
});

describe('verdictView', () => {
  const analysis = (tone: Analysis['verdict']['tone'], reliability: Analysis['reliability'] = 'reliable'): Analysis => ({
    version: 2, reliability, verdict: { reliability, tone, text: '' }, reactions: null, actions: [],
    findings: [{ id: 'click-over', tone: 'attention', nature: 'calculated', text: '', weight: 80, key: true }],
  });
  it('is red only when credentials are typed above the cutoff', () => {
    const over = buildIndicators(report(), THRESHOLDS, POLICY);
    const under = buildIndicators(report({ submissionRate: 0.04, submittedUnique: 2 }), THRESHOLDS, POLICY);
    expect(verdictView(analysis('attention'), over)).toMatchObject({ kind: 'alert', tone: 'alert', points: 1 });
    expect(verdictView(analysis('attention'), under)).toMatchObject({ kind: 'watch', tone: 'watch' });
  });
  it('follows the engine when nothing crosses a cutoff or the sample is too small', () => {
    const indicators = buildIndicators(report({ clickedUnique: 1, clickRate: 0.02, submittedUnique: 0, submissionRate: 0 }), THRESHOLDS, POLICY);
    expect(verdictView(analysis('positive'), indicators).kind).toBe('good');
    expect(verdictView(analysis('neutral', 'insufficient'), indicators).kind).toBe('indicative');
  });
});

describe('scoreComparison', () => {
  it('compares with the previous campaign only when both rest on enough sends', () => {
    const base = report({ awarenessScore: 71 }, { previousCampaign: { name: 'Avant', sent: 48, score: 66 } });
    expect(scoreComparison(base, POLICY, THRESHOLDS)).toEqual({ previousName: 'Avant', previousScore: 66, delta: 5, significant: false });
    expect(scoreComparison({ ...base, previousCampaign: { name: 'Avant', sent: 48, score: 60 } }, POLICY, THRESHOLDS)?.significant).toBe(true);
    expect(scoreComparison({ ...base, previousCampaign: { name: 'Avant', sent: 4, score: 66 } }, POLICY, THRESHOLDS)).toBeNull();
    expect(scoreComparison({ ...base, previousCampaign: null }, POLICY, THRESHOLDS)).toBeNull();
  });
});

describe('buildGroupViews', () => {
  const g = (name: string, sent: number, clickRate: number) => ({ groupId: name, name, people: sent, sent, openRate: 0, clickRate, submissionRate: 0, reportRate: 0 });
  it('measures the gap to the campaign and marks only readable, wide gaps as notable', () => {
    const views = buildGroupViews([g('A', 20, 0.2), g('B', 16, 0.5), g('C', 6, 0.9)], 0.29, THRESHOLDS, POLICY);
    expect(views.map((v) => v.name)).toEqual(['C', 'B', 'A']);
    expect(views.find((v) => v.name === 'B')).toMatchObject({ deltaPoints: 21, notable: true });
    expect(views.find((v) => v.name === 'A')).toMatchObject({ deltaPoints: -9, notable: false });
    // 6 sends: shown, never called notable.
    expect(views.find((v) => v.name === 'C')).toMatchObject({ notable: false, reliability: 'insufficient' });
  });
});

describe('buildProgression', () => {
  const step = (key: string, unique: number, total = unique, rateOfSent = unique / 48) => ({ key, label: key, unique, total, rateOfSent, conversionFromPrevious: null });
  const funnel = [step('sent', 48), step('opened', 37, 60), step('clicked', 14, 20), step('visited', 14), step('submitted', 5, 6), step('reported', 14)];

  it('keeps the steps an error goes through, and leaves the reports out', () => {
    expect(buildProgression(funnel, true).map((s) => s.key)).toEqual(['sent', 'opened', 'clicked', 'visited', 'submitted']);
  });
  it('drops the steps that cannot exist without a page to type on, instead of showing zeros', () => {
    expect(buildProgression(funnel, false).map((s) => s.key)).toEqual(['sent', 'opened', 'clicked']);
  });
  it('keeps people and events apart, and flags the open as an estimate', () => {
    const clicked = buildProgression(funnel, true).find((s) => s.key === 'clicked')!;
    expect(clicked).toMatchObject({ unique: 14, events: 20, estimated: false });
    expect(buildProgression(funnel, true).find((s) => s.key === 'opened')!.estimated).toBe(true);
  });
  it('gives no "share of the previous step" when a step is larger than the one before', () => {
    const odd = [step('sent', 10), step('opened', 4), step('clicked', 6)];
    expect(buildProgression(odd, false).find((s) => s.key === 'clicked')!.fromPrevious).toBeNull();
  });
});

describe('delayParts', () => {
  it('picks a readable unit, and nothing for under a minute', () => {
    expect(delayParts(0.4)).toBeNull();
    expect(delayParts(45)).toEqual({ unit: 'minute', value: 45 });
    expect(delayParts(180)).toEqual({ unit: 'hour', value: 3 });
    expect(delayParts(60 * 24 * 5)).toEqual({ unit: 'day', value: 5 });
    expect(delayParts(-3)).toBeNull();
  });
});
