import { DashboardService, pickTeams, type DashboardReportInput, type RiskGroupRow } from './dashboard.service';

/** `completed` out of 100 assignments in each period (none at all with 0/0). */
const t = (current: number, previous: number) => ({
  current: { assigned: current || previous ? 100 : 0, completed: current, rate: current },
  previous: { assigned: current || previous ? 100 : 0, completed: previous, rate: previous },
});

const kpi = (value: number, previous: number | null, delta: number | null) => ({ value, previous, delta });
const report = (over: Partial<DashboardReportInput> = {}): DashboardReportInput => ({
  period: { from: '2026-09-20T10:00:00.000Z', to: '2026-10-20T10:00:00.000Z', comparisonFrom: '2026-08-21T10:00:00.000Z', comparisonTo: '2026-09-20T10:00:00.000Z', preset: '30d' },
  comparison: { available: true, reason: null },
  kpis: {
    campaignCount: kpi(6, 4, 2), participantCount: kpi(90, 80, 10), sent: kpi(92, 96, -4),
    openRate: kpi(0.5, 0.4, 0.1), clickRate: kpi(0.12, 0.156, -0.036), submissionRate: kpi(0.043, 0.062, -0.019),
    reportRate: kpi(0.413, 0.354, 0.059), awarenessScore: kpi(78, 70, 8),
  },
  scoreTrend: [],
  behaviorBreakdown: { IGNORED: 40, OPENED_ONLY: 6, CLICKED_OR_VISITED: 7, SUBMITTED: 1, REPORTED: 38 },
  ...over,
});

describe('DashboardService', () => {
  const service = new DashboardService();

  it('shows exactly the Reports page figures for the same period (one calculation for both)', () => {
    const input = report();
    const result = service.buildOverview({ report: input, training: t(87, 75) });
    expect(result.kpis.targeted.value).toBe(92);
    expect(result.kpis.clickRate).toEqual({ ...input.kpis.clickRate, unit: 'percentage' });
    expect(result.kpis.reportRate).toEqual({ ...input.kpis.reportRate, unit: 'percentage' });
    expect(result.kpis.campaignCount).toEqual({ ...input.kpis.campaignCount, unit: 'count' });
    expect(result.kpis.awarenessScore).toEqual({ ...input.kpis.awarenessScore, unit: 'score' });
    expect(result.behaviorBreakdown).toBe(input.behaviorBreakdown);
  });

  it('sends only what the page shows (T1)', () => {
    const result = service.buildOverview({ report: report(), training: t(87, 75) }) as unknown as Record<string, unknown> & { kpis: Record<string, unknown> };
    for (const unused of ['trend', 'overview', 'campaignStatusBreakdown']) expect(result).not.toHaveProperty(unused);
    for (const unused of ['openRate', 'trainingCompletionRate']) expect(result.kpis).not.toHaveProperty(unused);
  });

  it('keeps its own training completion figure', () => {
    const result = service.buildOverview({ report: report(), training: t(87, 75) });
    expect(result.training).toEqual({ assigned: 100, completed: 87, rate: 0.87, previousRate: 0.75, overdue: 0 });
  });

  it('shows no evolution when the Reports page has none to show', () => {
    const none = { available: false, reason: 'NO_PREVIOUS_DATA' as const };
    const result = service.buildOverview({
      report: report({ comparison: none, kpis: { ...report().kpis, clickRate: kpi(0.12, null, null), awarenessScore: kpi(78, null, null) } }),
      training: t(0, 0),
    });
    expect(result.comparison).toEqual(none);
    expect(result.kpis.clickRate.delta).toBeNull();
    expect(result.kpis.awarenessScore.delta).toBeNull();
  });

  it('uses the same thresholds as the Reports page attention points', () => {
    const at = (click: number, reportRate: number) => service.buildOverview({ report: report({ kpis: { ...report().kpis, clickRate: kpi(click, null, null), reportRate: kpi(reportRate, null, null) } }), training: t(0, 0) }).recommendations;
    expect(at(0.2, 0.4).some((r) => r.includes('taux de clic'))).toBe(false); // 20 % is below the shared 25 % threshold
    expect(at(0.3, 0.4).some((r) => r.includes('taux de clic'))).toBe(true);
    expect(at(0.1, 0.2).some((r) => r.includes('signalent'))).toBe(false); // 20 % is above the shared 15 % threshold
    expect(at(0.1, 0.1).some((r) => r.includes('signalent'))).toBe(true);
  });

  it('gives no advice before anything was sent', () => {
    expect(service.buildOverview({ report: report({ kpis: { ...report().kpis, sent: kpi(0, null, null) } }), training: t(0, 0) }).recommendations).toEqual([]);
  });

  it('reports coverage and training as counts with their shares, without an evolution from nothing', () => {
    const result = service.buildOverview({
      report: report(),
      training: { current: { assigned: 40, completed: 30, rate: 75 }, previous: { assigned: 0, completed: 0, rate: 0 } },
      coverage: { population: 200, tested: 150 },
      overdueTrainings: 4,
    });
    expect(result.coverage).toEqual({ population: 200, tested: 150, rate: 0.75, days: 90 });
    expect(result.training).toEqual({ assigned: 40, completed: 30, rate: 0.75, previousRate: null, overdue: 4 });
    const empty = service.buildOverview({ report: report(), training: t(0, 0), coverage: { population: 0, tested: 0 } });
    expect(empty.coverage.rate).toBeNull();
    expect(empty.training.rate).toBeNull();
  });

  it('passes on the campaigns still being measured, outside every figure', () => {
    const pending = [{ campaignId: 'c1', name: 'Colis', status: 'COMPLETED', measuredAt: '2026-10-27T10:00:00.000Z' }];
    const result = service.buildOverview({ report: report({ measurement: { mode: 'final', observationDays: 7, pending } }), training: t(0, 0) });
    expect(result.measurement).toEqual({ observationDays: 7, pending });
    expect(result.privacy).toEqual({ minGroupSize: 0, people: 90, smallPopulation: false });
  });
});

describe('pickTeams', () => {
  const row = (over: Partial<RiskGroupRow>): RiskGroupRow => ({ groupId: 'g', name: 'G', measured: 10, suppressed: false, maturity: 50, band: 'PRACTICE', score: 50, riskLevel: 'MODERATE', trend: 'STABLE', evolution: 'STEADY', reportingRate: 20, ...over });

  it('keeps the groups where the maturity is lowest (where to act first), never one under the confidentiality threshold', () => {
    const teams = pickTeams([
      row({ groupId: 'a', maturity: 70 }), row({ groupId: 'b', maturity: 20 }), row({ groupId: 'c', suppressed: true, measured: null, maturity: null, score: null, riskLevel: null }),
      row({ groupId: 'd', maturity: 40 }), row({ groupId: 'e', maturity: 30 }), row({ groupId: null, maturity: 1 }),
    ]);
    expect(teams.map((t) => t.groupId)).toEqual(['b', 'e', 'd']);
    expect(teams[0]).not.toHaveProperty('suppressed');
  });

  it('never lists a group whose size is hidden or whose maturity is unknown', () => {
    expect(pickTeams([row({ groupId: 'a', measured: null }), row({ groupId: 'b', maturity: null })])).toEqual([]);
  });

  it('shows a limited membership its own groups only', () => {
    expect(pickTeams([row({ groupId: 'a', maturity: 10 }), row({ groupId: 'b', maturity: 60 })], ['b']).map((t) => t.groupId)).toEqual(['b']);
    expect(pickTeams([row({ groupId: 'a' })], [])).toEqual([]);
  });
});
