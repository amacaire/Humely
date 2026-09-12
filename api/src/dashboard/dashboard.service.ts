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

const PERIOD_DAYS: Record<DashboardPeriod, number> = { '7d': 7, '30d': 30, '90d': 90 };

export class DashboardService {
  buildOverview({
    period,
    current,
    previous,
    recentCampaigns = [],
    trend = [],
    onboardingCompleted = true,
  }: {
    period: DashboardPeriod;
    current: DashboardMetricInput;
    previous: DashboardMetricInput;
    recentCampaigns?: Array<unknown>;
    trend?: Array<{ date: string; clickRate: number; reportRate: number }>;
    onboardingCompleted?: boolean;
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
    const days = PERIOD_DAYS[period];
    from.setDate(to.getDate() - days);
    const comparisonTo = new Date(from);
    const comparisonFrom = new Date(comparisonTo);
    comparisonFrom.setDate(comparisonFrom.getDate() - days);

    const clickDelta = Number((clickRateValue - clickRatePrevious).toFixed(3));

    return {
      period: {
        from: from.toISOString().slice(0, 10),
        to: to.toISOString().slice(0, 10),
        comparisonFrom: comparisonFrom.toISOString().slice(0, 10),
        comparisonTo: comparisonTo.toISOString().slice(0, 10),
      },
      overview: {
        status: clickDelta <= 0 ? 'GOOD' : 'ATTENTION',
        label:
          clickDelta <= 0
            ? 'La résistance au phishing progresse'
            : 'Le taux de clic augmente, une action est recommandée',
      },
      kpis: {
        clickRate: {
          value: Number(clickRateValue.toFixed(3)),
          previous: Number(clickRatePrevious.toFixed(3)),
          delta: clickDelta,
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
      trend,
      recentCampaigns,
      recommendations: this.buildRecommendations(clickRateValue, reportRateValue),
      onboarding: { completed: onboardingCompleted },
    };
  }

  private buildRecommendations(clickRate: number, reportRate: number): string[] {
    const recommendations: string[] = [];
    if (clickRate > 0.15) {
      recommendations.push(
        'Votre taux de clic reste élevé. Lancez une campagne de sensibilisation ciblée sur les emails Microsoft 365.',
      );
    }
    if (reportRate < 0.3) {
      recommendations.push(
        'Peu d’employés signalent les emails suspects. Rappelez la procédure de signalement lors de votre prochaine formation.',
      );
    }
    if (recommendations.length === 0) {
      recommendations.push('Vos indicateurs sont sains. Continuez à varier les scénarios pour maintenir la vigilance.');
    }
    return recommendations;
  }
}
