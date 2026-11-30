import { describe, expect, it } from 'vitest';
import type { Analysis } from '../components/campaign-report/report-model';
import type { ReportOverview } from './report-overview';
import { actionViews, activeFilters, behaviourRows, buildCards, campaignRows, heroOf, measurementReading, niceMax, populationReading, sortCampaigns, submissionBaseOf, takeAways, trendPoints, trendReading } from './simulation-results';

const constants = { thresholds: { HIGH_CLICK_RATE: 0.25, HIGH_SUBMISSION_RATE: 0.1, LOW_REPORT_RATE: 0.15, GROUP_DEVIATION: 0.15, SCORE_CHANGE: 8 }, samplePolicy: { insufficientBelow: 10, reliableFrom: 30 } };
const kpi = (value: number, previous: number | null = null) => ({ value, previous, delta: previous === null ? null : value - previous });

function campaign(id: string, score: number, sent: number, extra: Partial<ReportOverview['campaigns'][number]> = {}): ReportOverview['campaigns'][number] {
  return { campaignId: id, name: `Campagne ${id}`, status: 'COMPLETED', completedAt: `2026-11-${10 + Number(id.replace(/\D/g, '') || 0)}T10:00:00Z`, hasLandingPage: true, scenario: { name: 'Scénario', difficulty: 'MEDIUM' }, kpis: { targeted: sent, sent, openRate: 0.5, clickRate: 0.1, submissionRate: 0.05, reportRate: 0.2, awarenessScore: score }, ...extra };
}

function overview(patch: Partial<ReportOverview> = {}): ReportOverview {
  return {
    organization: { name: 'Org' }, period: { from: '2026-10-29T00:00:00Z', to: '2026-11-28T00:00:00Z' }, comparison: { available: false, reason: 'NO_PREVIOUS_DATA' }, hasData: true,
    privacy: { minGroupSize: 5, suppressedGroup: false }, measurement: { mode: 'final', observationDays: 7, pending: [] },
    kpis: { campaignCount: kpi(3), participantCount: kpi(50), sent: kpi(100), openRate: kpi(0.4), clickRate: kpi(0.2), submissionRate: kpi(0.05), reportRate: kpi(0.3), awarenessScore: kpi(80) },
    funnel: [], trend: [], scoreTrend: [], behaviorBreakdown: {}, population: [], campaigns: [], insights: [], recommendations: [],
    counts: { sent: 100, submitted: 5 }, submissionMeasurable: null, constants, filters: { campaignIds: [], groupId: null, status: null },
    ...patch,
  } as ReportOverview;
}

const analysis = (patch: Partial<Analysis> = {}): Analysis => ({
  version: 2, reliability: 'reliable', verdict: { reliability: 'reliable', tone: 'attention', text: 'Points d’attention.' }, findings: [], actions: [], reactions: null, ...patch,
});
const finding = (id: string, tone: 'attention' | 'positive' | 'neutral', weight: number, key = false) => ({ id, tone, nature: 'x', text: id, weight, key });

describe('buildCards', () => {
  it('returns the four indicators in the order score, click, submission, report', () => {
    expect(buildCards(overview()).map((c) => c.key)).toEqual(['score', 'click', 'submission', 'report']);
  });

  it('judges each rate against the server cutoffs, the report rate as a minimum', () => {
    const [, click, submission, report] = buildCards(overview({ kpis: { ...overview().kpis, clickRate: kpi(0.3), submissionRate: kpi(0.12), reportRate: kpi(0.1) }, counts: { sent: 100, clicked: 30, submitted: 12, reported: 10 } as never }));
    expect([click.state, click.tone]).toEqual(['beyond', 'watch']);
    expect([submission.state, submission.tone]).toEqual(['beyond', 'alert']);
    expect([report.state, report.tone]).toEqual(['beyond', 'watch']);
  });

  it('never calls a high report rate a problem', () => {
    const report = buildCards(overview({ kpis: { ...overview().kpis, reportRate: kpi(0.9) }, counts: { sent: 100, clicked: 5, submitted: 0, reported: 90 } as never }))[3];
    expect([report.state, report.tone]).toEqual(['within', 'good']);
  });

  it('gives a typed credential below the cutoff a "watch" tone, and none a "good" one', () => {
    const base = { ...overview().kpis };
    const some = buildCards(overview({ kpis: { ...base, submissionRate: kpi(0.04) }, counts: { sent: 100, clicked: 10, submitted: 4, reported: 20 } as never }))[2];
    expect([some.state, some.tone]).toEqual(['within', 'watch']);
    const none = buildCards(overview({ kpis: { ...base, submissionRate: kpi(0) }, counts: { sent: 100, clicked: 10, submitted: 0, reported: 20 } as never }))[2];
    expect([none.state, none.tone]).toEqual(['none', 'good']);
  });

  it('judges nothing below the sample floor, and without the server cutoffs', () => {
    const small = buildCards(overview({ counts: { sent: 6, clicked: 4, submitted: 1, reported: 0 } as never, kpis: { ...overview().kpis, sent: kpi(6), clickRate: kpi(0.66) } }));
    expect(small.every((c) => c.tone === 'neutral')).toBe(true);
    expect(small[1].state).toBe('unjudged');
    const noConstants = buildCards(overview({ constants: undefined, kpis: { ...overview().kpis, clickRate: kpi(0.9) } }));
    expect(noConstants[1].state).toBe('unjudged');
  });

  it('shows credentials as unmeasured, not 0 %, when no campaign had a page to type on', () => {
    const submission = buildCards(overview({ submissionMeasurable: 0, counts: { sent: 100, clicked: 20, submitted: 0, reported: 30 } as never }))[2];
    expect(submission.state).toBe('unmeasured');
    expect(submission.value).toBeNull();
  });

  it('rates credentials on the sends that could produce them', () => {
    const o = overview({ submissionMeasurable: 50, counts: { sent: 100, clicked: 20, submitted: 5, reported: 30 } as never });
    expect(submissionBaseOf(o)).toEqual({ base: 50, narrowed: true });
    const submission = buildCards(o)[2];
    expect(submission.value).toBeCloseTo(0.1);
    expect(submission.base).toBe(50);
  });

  describe('evolution', () => {
    const compared = (kpis: Partial<ReportOverview['kpis']>, counts = { sent: 100, clicked: 10, submitted: 2, reported: 40 }) =>
      buildCards(overview({ comparison: { available: true, reason: null }, kpis: { ...overview().kpis, sent: kpi(100, 100), ...kpis }, counts: counts as never }));

    it('calls a move better or worse only when the two rates are statistically apart', () => {
      const [score, click, , report] = compared({ clickRate: kpi(0.1, 0.4), reportRate: kpi(0.4, 0.1), awarenessScore: kpi(90, 70) }, { sent: 100, clicked: 10, submitted: 2, reported: 40 });
      expect(click.delta).toMatchObject({ points: -30, direction: 'down', verdict: 'better', significant: true });
      expect(report.delta).toMatchObject({ points: 30, direction: 'up', verdict: 'better', significant: true });
      expect(score.delta).toMatchObject({ points: 20, verdict: 'better', significant: true });
    });

    it('reads a rising click rate as worse', () => {
      const click = compared({ clickRate: kpi(0.4, 0.1) }, { sent: 100, clicked: 40, submitted: 0, reported: 10 })[1];
      expect(click.delta?.verdict).toBe('worse');
    });

    it('does not claim a change inside the noise', () => {
      const click = compared({ clickRate: kpi(0.12, 0.1) }, { sent: 100, clicked: 12, submitted: 0, reported: 10 })[1];
      expect(click.delta).toMatchObject({ points: 2, significant: false, verdict: 'neutral' });
    });

    it('does not judge a score move under the server cutoff', () => {
      expect(compared({ awarenessScore: kpi(84, 80) })[0].delta).toMatchObject({ points: 4, significant: false, verdict: 'neutral' });
    });

    it('draws no evolution when the previous period is too thin to be read', () => {
      const cards = buildCards(overview({ comparison: { available: true, reason: null }, kpis: { ...overview().kpis, sent: kpi(100, 6), clickRate: kpi(0.2, 0.5) } }));
      expect(cards[1].delta).toBeNull();
      expect(cards[1].deltaMissing).toBe('sample');
    });

    it('says why there is no evolution', () => {
      expect(buildCards(overview())[1].deltaMissing).toBe('no-previous');
      expect(buildCards(overview({ comparison: { available: false, reason: 'CAMPAIGN_SELECTION' } }))[1].deltaMissing).toBe('selection');
    });

    it('draws no credential evolution when the base is not the same as the previous period’s', () => {
      const submission = buildCards(overview({ comparison: { available: true, reason: null }, submissionMeasurable: 50, kpis: { ...overview().kpis, sent: kpi(100, 100), submissionRate: kpi(0.05, 0.02) }, counts: { sent: 100, clicked: 10, submitted: 5, reported: 20 } as never }))[2];
      expect(submission.delta).toBeNull();
      expect(submission.deltaMissing).toBe('base');
    });
  });
});

describe('heroOf', () => {
  it('is indicative without analysis or on an insufficient sample', () => {
    expect(heroOf(null, buildCards(overview())).kind).toBe('indicative');
    expect(heroOf(analysis({ verdict: { reliability: 'insufficient', tone: 'neutral', text: '' } }), buildCards(overview())).kind).toBe('indicative');
  });

  it('is good when the engine says positive', () => {
    expect(heroOf(analysis({ verdict: { reliability: 'reliable', tone: 'positive', text: 'ok' } }), buildCards(overview())).kind).toBe('good');
  });

  it('is red only when credentials exceed the cutoff', () => {
    const watch = heroOf(analysis({ findings: [finding('click', 'attention', 3, true)] }), buildCards(overview()));
    expect(watch).toMatchObject({ kind: 'watch', points: 1 });
    const alert = heroOf(analysis(), buildCards(overview({ kpis: { ...overview().kpis, submissionRate: kpi(0.2) }, counts: { sent: 100, clicked: 30, submitted: 20, reported: 20 } as never })));
    expect(alert.kind).toBe('alert');
  });
});

describe('takeAways', () => {
  it('keeps at most three vigilance points, key ones first, and never the sample caveat', () => {
    const o = overview({ analysis: analysis({ findings: [finding('a', 'attention', 1), finding('b', 'attention', 9, true), finding('c', 'attention', 5, true), finding('d', 'attention', 3, true), finding('sample', 'attention', 99, true), finding('ok', 'positive', 2)] }) });
    const result = takeAways(o);
    expect(result.vigilance.map((f) => f.id)).toEqual(['b', 'c', 'd']);
    expect(result.strengths.map((f) => f.id)).toEqual(['ok']);
  });

  it('invents nothing without analysis', () => {
    expect(takeAways(overview({ analysis: null }))).toEqual({ vigilance: [], strengths: [], facts: [] });
  });
});

describe('behaviourRows', () => {
  it('groups the exclusive partition in four rows that add up to the sends', () => {
    const reactions = { total: 10, legacy: false, reportsFromDetail: null, categories: [
      { key: 'REPORTED_FIRST', label: '', definition: '', count: 2 }, { key: 'NO_ACTION', label: '', definition: '', count: 5 }, { key: 'CLICKED_THEN_REPORTED', label: '', definition: '', count: 1 },
      { key: 'CLICKED', label: '', definition: '', count: 1 }, { key: 'SUBMITTED_THEN_REPORTED', label: '', definition: '', count: 0 }, { key: 'SUBMITTED', label: '', definition: '', count: 1 },
    ] } as const;
    const rows = behaviourRows(overview({ analysis: analysis({ reactions: reactions as never }) }))!;
    expect(rows.map((r) => [r.id, r.count])).toEqual([['reported', 2], ['passive', 5], ['clicked', 2], ['submitted', 1]]);
    expect(rows.reduce((s, r) => s + r.count, 0)).toBe(10);
  });

  it('is null without a partition', () => {
    expect(behaviourRows(overview())).toBeNull();
  });
});

describe('trend', () => {
  const policy = constants.samplePolicy;
  const day = (date: string, sent: number | undefined) => ({ date, sent, clickRate: 0.1, submissionRate: 0.02, reportRate: 0.2 });

  it('marks a day under the sample floor as thin', () => {
    expect(trendPoints([day('2026-11-01', 4), day('2026-11-02', 40)], policy).map((p) => p.thin)).toEqual([true, false]);
    expect(trendPoints([day('2026-11-01', undefined)], policy)[0].thin).toBe(false);
  });

  it('reads zero, one or several days honestly', () => {
    expect(trendReading([]).kind).toBe('empty');
    expect(trendReading(trendPoints([day('2026-11-01', 50)], policy)).kind).toBe('single');
    const series = trendReading(trendPoints([day('2026-11-01', 50), day('2026-11-02', 50)], policy));
    expect(series).toMatchObject({ kind: 'series', readable: true });
    expect(trendReading(trendPoints([day('2026-11-01', 3), day('2026-11-02', 50)], policy))).toMatchObject({ kind: 'series', readable: false, thinDays: 1 });
  });

  it('scales from zero to the next round figure', () => {
    expect(niceMax([0.08, 0.04])).toBe(0.1);
    expect(niceMax([0.31])).toBe(0.4);
    expect(niceMax([0.9])).toBe(1);
    expect(niceMax([])).toBe(0.05);
  });
});

describe('campaignRows', () => {
  it('highlights the best and the worst only among comparable campaigns, three at least, apart by the score cutoff', () => {
    const o = overview({ campaigns: [campaign('1', 95, 40), campaign('2', 60, 40), campaign('3', 80, 40), campaign('4', 20, 4)] });
    const rows = campaignRows(o);
    expect(rows.find((r) => r.flag === 'best')?.id).toBe('1');
    expect(rows.find((r) => r.flag === 'worst')?.id).toBe('2'); // campaign 4 is below the sample floor: never « worst »
  });

  it('highlights nothing for two campaigns, equal scores, or a gap under the cutoff', () => {
    expect(campaignRows(overview({ campaigns: [campaign('1', 90, 40), campaign('2', 50, 40)] })).some((r) => r.flag)).toBe(false);
    expect(campaignRows(overview({ campaigns: [campaign('1', 90, 40), campaign('2', 90, 40), campaign('3', 90, 40)] })).some((r) => r.flag)).toBe(false);
    expect(campaignRows(overview({ campaigns: [campaign('1', 90, 40), campaign('2', 86, 40), campaign('3', 88, 40)] })).some((r) => r.flag)).toBe(false);
  });

  it('keeps campaigns still being measured out of the ranking and flags them provisional', () => {
    const o = overview({ campaigns: [campaign('1', 95, 40), campaign('2', 60, 40), campaign('3', 80, 40), campaign('4', 10, 40)], measurement: { mode: 'all', observationDays: 7, pending: [], provisional: [{ campaignId: '4', name: 'x', status: 'COMPLETED', measuredAt: '2026-12-01T00:00:00Z' }] } });
    const rows = campaignRows(o);
    expect(rows.find((r) => r.id === '4')).toMatchObject({ provisional: true, flag: null });
    expect(rows.find((r) => r.flag === 'worst')?.id).toBe('2');
  });

  it('shows no credential rate for a campaign without a page to type on', () => {
    expect(campaignRows(overview({ campaigns: [campaign('1', 90, 40, { hasLandingPage: false })] }))[0].submissionRate).toBeNull();
  });

  it('sorts by attention, recency and clicks', () => {
    const rows = campaignRows(overview({ campaigns: [campaign('1', 90, 40, { kpis: { ...campaign('1', 90, 40).kpis, clickRate: 0.05 } }), campaign('2', 50, 40, { kpis: { ...campaign('2', 50, 40).kpis, clickRate: 0.4 } }), campaign('3', 70, 40)] }));
    expect(sortCampaigns(rows, 'attention').map((r) => r.id)).toEqual(['2', '3', '1']);
    expect(sortCampaigns(rows, 'clicks').map((r) => r.id)).toEqual(['2', '3', '1']);
    expect(sortCampaigns(rows, 'recent').map((r) => r.id)).toEqual(['3', '2', '1']);
  });
});

describe('populationReading', () => {
  it('shows nothing for a blanked scope and explains a group filter', () => {
    expect(populationReading(overview({ privacy: { minGroupSize: 5, suppressedGroup: true } })).kind).toBe('blanked');
    expect(populationReading(overview({ filters: { campaignIds: [], groupId: 'g1', status: null }, groupName: 'Finance' }))).toEqual({ kind: 'group-filter', groupName: 'Finance' });
  });

  it('has a clean empty reading when no group reaches the confidentiality threshold', () => {
    expect(populationReading(overview({ population: [] }))).toEqual({ kind: 'none', minGroupSize: 5 });
  });

  it('flags a group whose click rate is far above the whole, on a readable sample only', () => {
    const reading = populationReading(overview({ population: [
      { groupId: 'a', name: 'Compta', people: 12, sent: 40, openRate: 0.5, clickRate: 0.5, submissionRate: 0.1, reportRate: 0.1 },
      { groupId: 'b', name: 'Petit', people: 5, sent: 5, openRate: 0.5, clickRate: 0.8, submissionRate: 0, reportRate: 0 },
    ] }));
    expect(reading.kind).toBe('groups');
    if (reading.kind === 'groups') {
      expect(reading.rows.map((r) => [r.name, r.notable])).toEqual([['Petit', false], ['Compta', true]]);
    }
  });
});

describe('actionViews', () => {
  const act = (id: string, priority: number) => ({ id, priority, action: id, trigger: '', figure: '', scope: '', expected: '', measure: '', horizon: null });

  it('orders by urgency, then by the engine’s rank', () => {
    const views = actionViews(analysis({ actions: [act('report', 1), act('credentials', 2), act('click', 3), act('groups', 4)] }));
    expect(views.map((v) => [v.id, v.urgency])).toEqual([['credentials', 'urgent'], ['click', 'important'], ['groups', 'important'], ['report', 'preventive']]);
  });

  it('only leads to pages that exist', () => {
    const hrefs = actionViews(analysis({ actions: ['credentials', 'click', 'groups', 'training-assign', 'training-complete', 'report'].map((id, i) => act(id, i + 1)) })).map((v) => v.destination?.href);
    expect(hrefs).toEqual(['/risk/employees', '/risk/employees', '/risk/groups', '/formations', '/formations/reports', '/settings/report-button']);
  });

  it('is empty without analysis', () => {
    expect(actionViews(null)).toEqual([]);
  });
});

describe('measurementReading', () => {
  it('tells sending from observing and keeps the two modes apart', () => {
    const reading = measurementReading(overview({ measurement: { mode: 'final', observationDays: 7, pending: [{ campaignId: 'a', name: 'A', status: 'RUNNING', measuredAt: null }, { campaignId: 'b', name: 'B', status: 'COMPLETED', measuredAt: '2026-12-01T00:00:00Z' }] } }))!;
    expect(reading.pending.map((p) => p.stage)).toEqual(['sending', 'observing']);
    expect(reading.provisional).toEqual([]);
  });

  it('is null for an archive without measurement', () => {
    expect(measurementReading(overview({ measurement: undefined }))).toBeNull();
  });
});

describe('activeFilters', () => {
  it('lists only the filters in force', () => {
    expect(activeFilters({ status: '', groupId: '', campaignId: '' })).toEqual([]);
    expect(activeFilters({ status: 'COMPLETED', groupId: 'g', campaignId: '' }).map((f) => f.id)).toEqual(['status', 'group']);
  });
});
