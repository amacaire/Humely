import { LITE_OVERVIEW_FIELDS, toLiteOverview, toLiteTrend } from './overview-lite';

const FULL = {
  state: 'READY', period: '90d', model: { version: 'v1' }, hero: { score: 42, trend: 'UP' }, series: [{ date: '2026-11-01', score: 40 }], executiveSummary: 'Le risque baisse.',
  calculatedAt: '2026-11-07T10:00:00Z', scope: 'ORGANIZATION', suppressed: false, minGroupSize: 5,
  kpis: { phishing: { value: 12 } }, distribution: { HIGH: 3 }, dimensions: [{ key: 'a' }], topRiskDrivers: [{ title: 'x' }], positiveSignals: [], recommendations: [{ id: 'r' }],
  priorityActions: [{ id: 'p' }], attentionEmployees: [{ id: 'e1', name: 'Alice' }], individualAccess: true, markers: [{ label: 'Campagne' }], learning: { done: 3 }, groupId: 'g',
};

describe('toLiteOverview', () => {
  it('keeps the score, its trend and the summary', () => {
    const lite = toLiteOverview(FULL);
    expect(lite.hero).toEqual(FULL.hero);
    expect(lite.series).toEqual(FULL.series);
    expect(lite.executiveSummary).toBe(FULL.executiveSummary);
    expect(lite.lite).toBe(true);
  });
  it('drops every detail: KPIs, distribution, factors, recommendations, actions, people, markers, learning', () => {
    const lite = toLiteOverview(FULL);
    for (const detail of ['kpis', 'distribution', 'dimensions', 'topRiskDrivers', 'positiveSignals', 'recommendations', 'priorityActions', 'attentionEmployees', 'individualAccess', 'markers', 'learning', 'groupId']) {
      expect(lite).not.toHaveProperty(detail);
    }
  });
  it('is a whitelist: a field added to the overview tomorrow is not exposed', () => {
    const lite = toLiteOverview({ ...FULL, someNewDetail: { secret: 1 } });
    expect(lite).not.toHaveProperty('someNewDetail');
    expect(Object.keys(lite).filter((k) => k !== 'lite').every((k) => (LITE_OVERVIEW_FIELDS as readonly string[]).includes(k))).toBe(true);
  });
  it('does not fail on the "no data" overview', () => {
    expect(toLiteOverview({ state: 'NO_DATA', period: '90d', hero: null })).toEqual({ state: 'NO_DATA', period: '90d', hero: null, lite: true });
  });
});

describe('toLiteTrend', () => {
  it('drops the chart markers', () => {
    const t = toLiteTrend({ period: '90d', series: [], markers: [{ label: 'Campagne' }], hero: null });
    expect(t).toEqual({ period: '90d', series: [], hero: null, lite: true });
  });
});
