import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { TenantService } from '../tenant/tenant.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { DashboardService } from './dashboard.service';

@Controller('api/v1/dashboard')
@UseGuards(JwtAuthGuard)
export class DashboardController {
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly campaignsService: CampaignsService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  async getDashboard(@Req() req: Request & { user?: any }, @Query('period') period: string = '30d') {
    const recentCampaigns = await this.campaignsService.listWithMetrics(
      this.tenantService.getCurrentTenantId(req.user?.tenantId),
    );
    const metrics = recentCampaigns.reduce(
      (total, campaign) => ({
        sent: total.sent + campaign.metrics.sent,
        delivered: total.delivered + campaign.metrics.delivered,
        clicked: total.clicked + campaign.metrics.clicked,
        reported: total.reported + campaign.metrics.reported,
      }),
      { sent: 0, delivered: 0, clicked: 0, reported: 0 },
    );

    return this.dashboardService.buildOverview({
      period: (period as '7d' | '30d' | '90d') || '30d',
      current: {
        sent: metrics.sent,
        delivered: metrics.delivered,
        clicked: metrics.clicked,
        reported: metrics.reported,
        trainingCompleted: 87,
        campaigns: recentCampaigns.length,
      },
      previous: {
        sent: 0,
        delivered: 0,
        clicked: 0,
        reported: 0,
        trainingCompleted: 0,
        campaigns: 0,
      },
      recentCampaigns,
    });
  }
}
