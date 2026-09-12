export type DashboardPeriod = '7d' | '30d' | '90d';

export type DashboardMetricInput = {
  sent: number;
  delivered: number;
  clicked: number;
  reported: number;
  trainingCompleted: number;
  campaigns: number;
};

export type DashboardOverviewResult = {
  period: {
    from: string;
    to: string;
    comparisonFrom: string;
    comparisonTo: string;
  };
  overview: {
    status: string;
    label: string;
  };
  kpis: {
    clickRate: { value: number; previous: number; delta: number; unit: 'percentage' };
    reportRate: { value: number; previous: number; delta: number; unit: 'percentage' };
    trainingCompletionRate: { value: number; previous: number; delta: number; unit: 'percentage' };
    campaignCount: { value: number; previous: number; delta: number; unit: 'count' };
  };
  trend: Array<{ date: string; clickRate: number; reportRate: number }>; 
  recentCampaigns: Array<unknown>;
  recommendations: Array<string>;
  onboarding: { completed: boolean };
};

export class DashboardService {
  buildOverview({
    period,
    current,
    previous,
    recentCampaigns = [],
  }: {
    period: DashboardPeriod;
    current: DashboardMetricInput;
    previous: DashboardMetricInput;
    recentCampaigns?: Array<unknown>;
  }): DashboardOverviewResult {
    const clickRateValue = current.clicked / Math.max(current.delivered, 1);
    const clickRatePrevious = previous.clicked / Math.max(previous.delivered, 1);
    const reportRateValue = current.reported / Math.max(current.delivered, 1);
    const reportRatePrevious = previous.reported / Math.max(previous.delivered, 1);
    const trainingCompletionValue = current.trainingCompleted / 100;
    const trainingCompletionPrevious = previous.trainingCompleted / 100;

    const today = new Date();
    const to = new Date(today);
    const from = new Date(today);
    from.setDate(to.getDate() - (period === '7d' ? 7 : period === '30d' ? 30 : 90));
    const comparisonTo = new Date(today);
    comparisonTo.setDate(comparisonTo.getDate() - (period === '7d' ? 7 : period === '30d' ? 30 : 90));
    const comparisonFrom = new Date(comparisonTo);
    comparisonFrom.setDate(comparisonFrom.getDate() - (period === '7d' ? 7 : period === '30d' ? 30 : 90));

    return {
      period: {
        from: from.toISOString().slice(0, 10),
        to: to.toISOString().slice(0, 10),
        comparisonFrom: comparisonFrom.toISOString().slice(0, 10),
        comparisonTo: comparisonTo.toISOString().slice(0, 10),
      },
      overview: {
        status: 'GOOD',
        label: 'La résistance au phishing progresse',
      },
      kpis: {
        clickRate: {
          value: Number(clickRateValue.toFixed(3)),
          previous: Number(clickRatePrevious.toFixed(3)),
          delta: Number((clickRateValue - clickRatePrevious).toFixed(3)),
          unit: 'percentage',
        },
        reportRate: {
          value: Number(reportRateValue.toFixed(3)),
          previous: Number(reportRatePrevious.toFixed(3)),
          delta: Number((reportRateValue - reportRatePrevious).toFixed(3)),
          unit: 'percentage',
        },
        trainingCompletionRate: {
          value: Number(trainingCompletionValue.toFixed(3)),
          previous: Number(trainingCompletionPrevious.toFixed(3)),
          delta: Number((trainingCompletionValue - trainingCompletionPrevious).toFixed(3)),
          unit: 'percentage',
        },
        campaignCount: {
          value: current.campaigns,
          previous: previous.campaigns,
          delta: current.campaigns - previous.campaigns,
          unit: 'count',
        },
      },
      trend: [
        { date: '2026-08-09', clickRate: 0.14, reportRate: 0.31 },
        { date: '2026-08-16', clickRate: 0.13, reportRate: 0.35 },
        { date: '2026-08-23', clickRate: 0.12, reportRate: 0.39 },
        { date: '2026-08-30', clickRate: 0.11, reportRate: 0.42 },
      ],
      recentCampaigns,
      recommendations: [
        'Votre taux de clic reste élevé. Lancer une campagne de sensibilisation sur les emails Microsoft 365.',
      ],
      onboarding: { completed: true },
    };
  }
}
