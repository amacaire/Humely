import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { CampaignAnalyticsService } from '../campaigns/campaign-analytics.service';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import { DashboardRepository } from './dashboard.repository';
import { DashboardPeriod, DashboardOverviewResult, DashboardService, pickTeams, type DashboardHumanRisk, type RiskGroupRow } from './dashboard.service';
import { ReportsService } from '../reports/reports.service';
import { loadReportAudience } from '../reports/report-audience';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { RiskQueryService } from '../risk/risk-query.service';
import { ModulesService } from '../modules/modules.service';
import { loadScopedGroupIds } from '../employees/employee-scope';
import { isMeasured, measuredAt } from '../reports/measurement';
import { rollingPeriod } from '../reports/report-period';
import { EntitlementsService } from '../commercial/entitlements.service';

const CACHE_TTL_SECONDS = 60;
const COVERAGE_DAYS = 90;

@Controller('api/v1/dashboard')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly dashboardRepository: DashboardRepository,
    private readonly analytics: CampaignAnalyticsService,
    private readonly onboardingService: OnboardingService,
    private readonly tenantService: TenantService,
    private readonly cache: CacheService,
    private readonly database: DatabaseService,
    private readonly reports: ReportsService,
    private readonly privacy: PrivacySettingsService,
    private readonly risk: RiskQueryService,
    private readonly modules: ModulesService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /** "Voir le dashboard" (analytics.view) gets the headline KPI cards; the charts, trends and
   * recent-campaigns breakdown additionally require "Voir les statistiques détaillées"
   * (analytics.detailed.view) — cached once per org/period and redacted per-caller afterwards, so
   * the cache stays shared and correct regardless of who happens to read it first. */
  @Get()
  @RequirePermissions('analytics.view')
  async getDashboard(@Req() req: Request & { user?: AuthenticatedUser }, @Query('period') periodParam: string = '30d') {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const period: DashboardPeriod = (['7d', '30d', '90d'] as const).includes(periodParam as DashboardPeriod)
      ? (periodParam as DashboardPeriod)
      : '30d';

    // A membership limited to some groups sees its groups' figures only (S5): computed for that reader, never from — nor
    // into — the organisation's shared cache.
    const audience = await loadReportAudience(this.database, req.user!.sub, organizationId);
    const scopedIds = audience.scope?.employeeIds;
    const cacheKey = `dashboard:${organizationId}:${period}`;
    // "À faire maintenant" is read for every request (small bounded queries), never cached: a real report or a paused campaign
    // shows at once, and each reader gets only the parts their permissions allow.
    const attention = this.attention(organizationId, permissions, scopedIds);
    const cached = audience.scope ? null : await this.cache.get<DashboardOverviewResult>(cacheKey);
    if (cached) return { ...this.redact(cached, permissions, audience.canSeeIndividuals), attention: await attention };

    // Every campaign figure comes from the Reports page's own calculation for the same period (one source of truth): the
    // dashboard and /reports can never show two different rates, scores or campaign counts for the same 30 days. Its window
    // is reused as is for training and coverage, so every block of the page covers the very same days.
    const report = await this.reports.getOverview(organizationId, { period }, audience);
    const from = new Date(report.period.from);
    const to = new Date(report.period.to);
    const comparisonFrom = new Date(report.period.comparisonFrom);
    const comparisonTo = new Date(report.period.comparisonTo);

    // The 5 most recent campaigns are read as such (a limited reader: those that reached their people) — the whole campaign
    // list, with its per-campaign metrics, used to be loaded to keep 5 rows of it (T1).
    // Coverage always looks at the last 90 days: "is the whole company tested?" has no answer over a week.
    const coverageWindow = rollingPeriod(COVERAGE_DAYS);
    const [trainingNow, trainingBefore, coverage, overdueTrainings, topRecent, onboarding, humanRisk, minGroupSize] = await Promise.all([
      this.dashboardRepository.trainingCompletionForRange(organizationId, from, to, scopedIds),
      this.dashboardRepository.trainingCompletionForRange(organizationId, comparisonFrom, comparisonTo, scopedIds),
      this.dashboardRepository.coverageForRange(organizationId, coverageWindow.from, coverageWindow.to, scopedIds),
      this.dashboardRepository.overdueTrainings(organizationId, scopedIds),
      this.dashboardRepository.recentCampaigns(organizationId, scopedIds),
      this.onboardingService.getStatus(organizationId),
      this.humanRisk(organizationId, audience.scope ? await loadScopedGroupIds(this.database, req.user!.sub, organizationId) : null),
      this.privacy.minGroupSize(organizationId),
    ]);

    // Reuses the same per-campaign KPI computation as the comparison view, so the score shown
    // next to a "recent campaign" row can never drift from the score its own report page shows.
    // One aggregation for the 5 rows: each comparison row already carries its behaviour bar, with the same exclusive
    // buckets as the org-wide breakdown (reported > submitted > clicked > opened > ignored).
    const comparison = await this.analytics.compareCampaigns(organizationId, topRecent.map((c) => c.id), 10, scopedIds);
    // A limited reader without individual view gets no per-campaign figure on fewer people than the confidentiality threshold.
    const hideBelow = audience.scope && !audience.canSeeIndividuals ? minGroupSize : 0;
    const byCampaign = new Map(comparison.map((c) => [c.campaignId, c]));
    const now = new Date();
    const enrichedRecentCampaigns = topRecent.map((c) => {
      const row = byCampaign.get(c.id);
      const hidden = hideBelow > 0 && (row?.kpis.targeted ?? 0) < hideBelow;
      // A completed campaign still inside its observation window has provisional results and no score yet (measurement.ts).
      const finalAt = measuredAt({ status: c.status, completedAt: c.completedAt ? new Date(c.completedAt) : null, observationDays: c.observationDays });
      const provisional = c.status === 'COMPLETED' && !isMeasured({ status: c.status, completedAt: c.completedAt ? new Date(c.completedAt) : null, observationDays: c.observationDays }, now);
      return {
        ...c,
        awarenessScore: hidden || provisional ? null : row?.kpis.awarenessScore ?? null,
        behavior: hidden ? undefined : row?.behaviorBreakdown,
        measuredAt: finalAt?.toISOString() ?? null,
        provisional,
      };
    });

    const overview = this.dashboardService.buildOverview({
      report,
      training: { current: trainingNow, previous: trainingBefore },
      coverage,
      coverageDays: COVERAGE_DAYS,
      overdueTrainings,
      humanRisk,
      minGroupSize,
      recentCampaigns: enrichedRecentCampaigns,
      onboardingCompleted: onboarding.completed,
    });

    if (!audience.scope) await this.cache.set(cacheKey, overview, CACHE_TTL_SECONDS);
    return { ...this.redact(overview, permissions, audience.canSeeIndividuals), attention: await attention };
  }

  /** What "À faire maintenant" lists, for this reader: campaign facts need campaigns.view, the real-report queue reports.view
   * (the permissions of the pages each line links to). */
  private async attention(organizationId: string, permissions: string[], scopedIds: string[] | undefined): Promise<NonNullable<DashboardOverviewResult['attention']>> {
    const [campaignFacts, realReports] = await Promise.all([
      permissions.includes('campaigns.view') ? this.dashboardRepository.attentionFacts(organizationId, scopedIds) : Promise.resolve(null),
      permissions.includes('reports.view') ? this.dashboardRepository.realReportsToQualify(organizationId) : Promise.resolve(null),
    ]);
    return { campaigns: campaignFacts, realReportsToQualify: realReports };
  }

  /** The Human Risk headline and its riskiest groups — what the engine already computed, never recomputed here. Null with the
   * RISK module locked for the organisation or before its first calculation. `scopedGroupIds`: a limited membership sees
   * its own groups only, never the organisation's score. */
  private async humanRisk(organizationId: string, scopedGroupIds: string[] | null): Promise<DashboardHumanRisk | null> {
    try {
      await this.modules.assertEnabled(organizationId, 'RISK', { write: false });
    } catch {
      return null;
    }
    const overview = await this.risk.getOverview(organizationId, { period: '90d', canSeeIndividuals: false });
    // Too few measured people: the tile exists but shows no figure — « données insuffisantes » — for everybody.
    if (overview.suppressed) {
      return { suppressed: true, maturity: null, band: null, evolution: null, score: null, riskLevel: null, trend: null, measured: 0, users: overview.coverage?.total ?? 0, calculatedAt: null, teams: [] };
    }
    if (!overview.hero || !overview.maturity) return null;
    return {
      suppressed: false,
      maturity: scopedGroupIds ? null : overview.maturity.value,
      band: scopedGroupIds ? null : overview.maturity.band,
      evolution: scopedGroupIds ? null : overview.maturity.evolution,
      score: scopedGroupIds ? null : overview.hero.score,
      riskLevel: scopedGroupIds ? null : overview.hero.riskLevel,
      trend: scopedGroupIds ? null : overview.hero.trend,
      measured: scopedGroupIds ? 0 : overview.hero.measured,
      users: scopedGroupIds ? 0 : overview.hero.users,
      calculatedAt: overview.calculatedAt ? new Date(overview.calculatedAt).toISOString() : null,
      // The groups where the maturity is lowest are part of the detail (Pro): Essentiel sees the headline and its evolution only.
      teams: (await this.entitlements.can(organizationId, 'risk.detail', { write: false })) ? pickTeams(overview.groups as RiskGroupRow[], scopedGroupIds) : [],
    };
  }

  /** Per reader, on the shared payload: what their permissions — and the confidentiality threshold — let them see. */
  private redact(overview: DashboardOverviewResult, permissions: string[], canSeeIndividuals: boolean): DashboardOverviewResult {
    let result = overview;
    if (!permissions.includes('risk.view')) result = { ...result, humanRisk: null };
    // Fewer people than the threshold behind the figures: a "result" is then each one's individual result (K7) — the
    // behavioural figures leave the server only for a reader allowed to see individual results.
    const { people, minGroupSize } = result.privacy;
    if (!canSeeIndividuals && people > 0 && people < minGroupSize) {
      const blank = <T extends object>(k: T) => ({ ...k, value: 0, previous: null, delta: null });
      result = {
        ...result,
        privacy: { ...result.privacy, smallPopulation: true },
        kpis: { ...result.kpis, clickRate: blank(result.kpis.clickRate), submissionRate: blank(result.kpis.submissionRate), reportRate: blank(result.kpis.reportRate), awarenessScore: blank(result.kpis.awarenessScore) },
        scoreTrend: [], behaviorBreakdown: null, recommendations: [],
        recentCampaigns: (result.recentCampaigns as Array<Record<string, unknown>>).map((c) => ({ ...c, awarenessScore: null, behavior: undefined })),
      };
    }
    if (permissions.includes('analytics.detailed.view')) return result;
    return { ...result, scoreTrend: [], recentCampaigns: [], behaviorBreakdown: null, access: { detailed: false } };
  }
}
