import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { CacheService } from '../common/cache.service';
import { OnboardingService } from '../onboarding/onboarding.service';
import { DashboardRepository } from './dashboard.repository';
import { DashboardPeriod, DashboardService } from './dashboard.service';

const PERIOD_DAYS: Record<DashboardPeriod, number> = { '7d': 7, '30d': 30, '90d': 90 };
const CACHE_TTL_SECONDS = 60;

@Controller('api/v1/dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly dashboardRepository: DashboardRepository,
    private readonly campaignsService: CampaignsService,
    private readonly onboardingService: OnboardingService,
    private readonly tenantService: TenantService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  async getDashboard(@Req() req: Request & { user?: AuthenticatedUser }, @Query('period') periodParam: string = '30d') {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const period: DashboardPeriod = (['7d', '30d', '90d'] as const).includes(periodParam as DashboardPeriod)
      ? (periodParam as DashboardPeriod)
      : '30d';

    const cacheKey = `dashboard:${organizationId}:${period}`;
    const cached = await this.cache.get(cacheKey);
    if (cached) return cached;

    const days = PERIOD_DAYS[period];
    const to = new Date();
    const from = new Date(to);
    from.setDate(to.getDate() - days);
    const comparisonTo = new Date(from);
    const comparisonFrom = new Date(comparisonTo);
    comparisonFrom.setDate(comparisonFrom.getDate() - days);

    const [current, previous, trend, recentCampaigns, onboarding] = await Promise.all([
      this.dashboardRepository.metricsForRange(organizationId, from, to),
      this.dashboardRepository.metricsForRange(organizationId, comparisonFrom, comparisonTo),
      this.dashboardRepository.trendByDay(organizationId, from, to),
      this.campaignsService.list(organizationId),
      this.onboardingService.getStatus(organizationId),
    ]);

    const overview = this.dashboardService.buildOverview({
      period,
      current,
      previous,
      trend,
      recentCampaigns: recentCampaigns.slice(0, 5),
      onboardingCompleted: onboarding.completed,
    });

    await this.cache.set(cacheKey, overview, CACHE_TTL_SECONDS);
    return overview;
  }
}
