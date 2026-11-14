// Framework-free (Jest-testable): shapes the dashboard from the Reports page's own overview — one calculation for both.
import type { Comparison, Kpi } from '../reports/comparison';
import { THRESHOLDS } from '../reports/thresholds';
import { localDay } from '../common/zoned-time';
import type { ReportOverview } from '../reports/reports.service';
import type { PendingCampaign } from '../reports/measurement';
import type { AttentionFacts } from './dashboard.repository';

export type DashboardPeriod = '7d' | '30d' | '90d';

/** A group as the Human Risk engine computed it (risk-query.service.ts groupRows) — `reportingRate` already in %. */
export type RiskGroupRow = { groupId: string | null; name: string; measured: number | null; suppressed: boolean; maturity: number | null; band: string | null; score: number | null; riskLevel: string | null; trend: string; evolution: string; reportingRate: number | null };
export type DashboardTeam = Omit<RiskGroupRow, 'suppressed' | 'groupId' | 'measured'> & { groupId: string; measured: number };

/** The Human Risk headline, beside — never mixed into — the awareness score. The reading is the MATURITY (100 − risk index; higher is better); the index stays for the detail. */
export type DashboardHumanRisk = {
  /** True when too few people are measured to show anything: the tile says so instead of a figure. */
  suppressed: boolean;
  /** 0–100, higher is better. Null for a membership limited to some groups: the organisation's figure is not theirs to see (S5). */
  maturity: number | null;
  band: string | null;
  evolution: string | null;
  /** The risk index (lower is better), kept for the detail views. */
  score: number | null;
  riskLevel: string | null;
  trend: string | null;
  measured: number;
  users: number;
  calculatedAt: string | null;
  /** The riskiest groups, at most 3, never one under the confidentiality threshold. */
  teams: DashboardTeam[];
};

type Unit<U extends string> = { unit: U };

/** Only what the page shows (T1): the send-day curve, the open rate, a status breakdown, a training rate duplicated by
 * `training` and an "overview status" were computed, cached and sent on every load for nobody. */
export type DashboardOverviewResult = {
  period: { from: string; to: string; comparisonFrom: string; comparisonTo: string };
  /** Whether the evolutions below exist, and why not (reports/comparison.ts) — `previous`/`delta` are null without one. */
  comparison: Comparison;
  kpis: {
    /** Sends of the campaigns with final results in the period (the Reports page's "Envoyés"). */
    targeted: { value: number; unit: 'count' };
    clickRate: Kpi & Unit<'percentage'>;
    submissionRate: Kpi & Unit<'percentage'>;
    reportRate: Kpi & Unit<'percentage'>;
    campaignCount: Kpi & Unit<'count'>;
    awarenessScore: Kpi & Unit<'score'>;
  };
  scoreTrend: ReportOverview['scoreTrend'];
  recentCampaigns: Array<unknown>;
  recommendations: Array<string>;
  onboarding: { completed: boolean };
  behaviorBreakdown: Record<string, number> | null;
  /** "À faire maintenant", counted by the API (never the whole campaign list) — computed for each request, outside the cache,
   * so a new real report or a paused campaign shows at once; parts the reader may not see are null. */
  attention?: { campaigns: Omit<AttentionFacts, 'realReportsToQualify'> | null; realReportsToQualify: AttentionFacts['realReportsToQualify'] };
  /** The reader's groups when their access is limited to some (reports/report-audience.ts) — every figure covers them only. */
  restrictedToGroups: string[] | null;
  /** The period's sent campaigns whose results are not final yet — outside every figure above (reports/measurement.ts). */
  measurement: { observationDays: number; pending: PendingCampaign[] };
  /** Active people who received at least one simulation sent in the last `days` (90, whatever the page's period: a week says
   * nothing about whether the whole company is tested). `rate` 0–1, null without anyone to test. */
  coverage: { population: number; tested: number; rate: number | null; days: number };
  /** Training assignments created in the period. `rate` 0–1, null without any; `previousRate` null when the previous
   * period had none (an evolution from nothing would mislead). */
  training: { assigned: number; completed: number; rate: number | null; previousRate: number | null; overdue: number };
  /** Null without risk.view, with the RISK module locked, or before the first risk calculation. */
  humanRisk: DashboardHumanRisk | null;
  /** `people`: distinct people behind the figures. `smallPopulation`: set per reader — fewer people than the
   * confidentiality threshold for a reader who may not see individual results, every behavioural figure blanked. */
  privacy: { minGroupSize: number; people: number; smallPopulation: boolean };
  /** Set per reader: `detailed` false without analytics.detailed.view — the reactions, curves and recent campaigns were
   * withheld (not "empty"), so the page says so instead of showing "no campaign" next to a score. */
  access: { detailed: boolean };
};

/** The groups where the maturity is lowest — where to act first — never one under the confidentiality threshold; `allowedGroupIds`: only those (a limited membership). */
export function pickTeams(groups: RiskGroupRow[], allowedGroupIds: string[] | null = null, limit = 3): DashboardTeam[] {
  const allowed = allowedGroupIds ? new Set(allowedGroupIds) : null;
  return groups
    .filter((g): g is RiskGroupRow & { groupId: string; measured: number } => Boolean(g.groupId) && !g.suppressed && g.measured !== null && g.maturity !== null && (!allowed || allowed.has(g.groupId!)))
    .sort((a, b) => (a.maturity ?? 0) - (b.maturity ?? 0))
    .slice(0, limit)
    .map((g) => ({ groupId: g.groupId, name: g.name, measured: g.measured, maturity: g.maturity, band: g.band, score: g.score, riskLevel: g.riskLevel, trend: g.trend, evolution: g.evolution, reportingRate: g.reportingRate }));
}

const share = (part: number, whole: number) => (whole > 0 ? Number((part / whole).toFixed(3)) : null);

/** What the dashboard needs from ReportsService.getOverview — the very object the Reports page shows for the same period. */
export type DashboardReportInput = Pick<ReportOverview, 'period' | 'comparison' | 'kpis' | 'scoreTrend' | 'behaviorBreakdown' | 'timeZone' | 'restrictedToGroups' | 'measurement'>;

type TrainingCounts = { assigned: number; completed: number; rate: number };

export class DashboardService {
  /**
   * Every campaign figure (rates, score, campaigns, people, curves, behaviours, evolutions) is taken from the Reports
   * overview of the same period — so the dashboard and the Reports page can never show two different click rates again.
   * The dashboard only adds what is its own: coverage, training, the Human Risk headline, recent campaigns, statuses,
   * onboarding.
   */
  buildOverview({
    report,
    training,
    coverage = { population: 0, tested: 0 },
    coverageDays = 90,
    overdueTrainings = 0,
    humanRisk = null,
    minGroupSize = 0,
    recentCampaigns = [],
    onboardingCompleted = true,
  }: {
    report: DashboardReportInput;
    /** Training assignments of the period and of the previous one (`rate` in %, 0–100). */
    training: { current: TrainingCounts; previous: TrainingCounts };
    coverage?: { population: number; tested: number };
    coverageDays?: number;
    /** Courses overdue now (a due date passed, not completed). */
    overdueTrainings?: number;
    humanRisk?: DashboardHumanRisk | null;
    minGroupSize?: number;
    recentCampaigns?: Array<unknown>;
    onboardingCompleted?: boolean;
  }): DashboardOverviewResult {
    const k = report.kpis;

    return {
      // Calendar days of the organisation's time zone, like the curve below (T7).
      period: {
        from: localDay(report.period.from, report.timeZone ?? 'UTC'),
        to: localDay(report.period.to, report.timeZone ?? 'UTC'),
        comparisonFrom: localDay(report.period.comparisonFrom, report.timeZone ?? 'UTC'),
        comparisonTo: localDay(report.period.comparisonTo, report.timeZone ?? 'UTC'),
      },
      comparison: report.comparison,
      kpis: {
        targeted: { value: k.sent.value, unit: 'count' },
        clickRate: { ...k.clickRate, unit: 'percentage' },
        submissionRate: { ...k.submissionRate, unit: 'percentage' },
        reportRate: { ...k.reportRate, unit: 'percentage' },
        campaignCount: { ...k.campaignCount, unit: 'count' },
        awarenessScore: { ...k.awarenessScore, unit: 'score' },
      },
      scoreTrend: report.scoreTrend,
      recentCampaigns,
      recommendations: k.sent.value > 0 ? this.buildRecommendations(k.clickRate.value, k.reportRate.value) : [],
      onboarding: { completed: onboardingCompleted },
      behaviorBreakdown: report.behaviorBreakdown,
      restrictedToGroups: report.restrictedToGroups ?? null,
      measurement: { observationDays: report.measurement?.observationDays ?? 7, pending: report.measurement?.pending ?? [] },
      coverage: { ...coverage, rate: share(coverage.tested, coverage.population), days: coverageDays },
      training: {
        assigned: training.current.assigned,
        completed: training.current.completed,
        rate: share(training.current.completed, training.current.assigned),
        previousRate: share(training.previous.completed, training.previous.assigned),
        overdue: overdueTrainings,
      },
      humanRisk,
      privacy: { minGroupSize, people: k.participantCount?.value ?? 0, smallPopulation: false },
      access: { detailed: true },
    };
  }

  /** Same thresholds as the Reports page's attention points (reports/thresholds.ts): a rate is "high" on both or on neither. */
  private buildRecommendations(clickRate: number, reportRate: number): string[] {
    const recommendations: string[] = [];
    if (clickRate > THRESHOLDS.HIGH_CLICK_RATE) {
      recommendations.push('Votre taux de clic reste élevé. Lancez une campagne de sensibilisation ciblée sur les scénarios qui piègent le plus.');
    }
    if (reportRate < THRESHOLDS.LOW_REPORT_RATE) {
      recommendations.push('Peu d’employés signalent les emails suspects. Rappelez la procédure de signalement lors de votre prochaine formation.');
    }
    if (recommendations.length === 0) {
      recommendations.push('Vos indicateurs sont sains. Continuez à varier les scénarios pour maintenir la vigilance.');
    }
    return recommendations;
  }
}
