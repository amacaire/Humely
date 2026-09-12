import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  it('calculates KPI deltas correctly', () => {
    const service = new DashboardService();

    const result = service.buildOverview({
      period: '30d',
      current: {
        sent: 100,
        delivered: 92,
        clicked: 11,
        reported: 38,
        trainingCompleted: 87,
        campaigns: 6,
      },
      previous: {
        sent: 100,
        delivered: 96,
        clicked: 15,
        reported: 34,
        trainingCompleted: 75,
        campaigns: 4,
      },
    });

    expect(result.kpis.clickRate.value).toBeCloseTo(0.12, 3);
    expect(result.kpis.clickRate.delta).toBeCloseTo(-0.037, 3);
    expect(result.kpis.reportRate.value).toBeCloseTo(0.413, 3);
    expect(result.kpis.trainingCompletionRate.value).toBeCloseTo(0.87, 3);
    expect(result.kpis.campaignCount.value).toBe(6);
  });
});
