import { Body, Controller, Get, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { CampaignsService } from './campaigns.service';
import { CampaignQueueService } from './campaign-queue.service';
import { EmployeesService } from '../employees/employees.service';
import { TenantService } from '../tenant/tenant.service';

@Controller('api/v1/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CampaignsController {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly tenantService: TenantService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly employeesService: EmployeesService,
  ) {}

  @Get()
  listCampaigns(@Req() req: Request & { user?: any }) {
    return this.campaignsService.listWithMetrics(
      this.tenantService.getCurrentTenantId(req.user?.tenantId),
    );
  }

  @Post()
  @Roles('admin', 'security_manager')
  createCampaign(
    @Req() req: Request & { user?: any },
    @Body()
    body: {
      organizationId?: string;
      name: string;
      objective: string;
      audience: string;
      status?: string;
      template?: string;
      scheduledFor?: string;
    },
  ) {
    return this.campaignsService.createPersisted({
      organizationId: this.tenantService.getCurrentTenantId(req.user?.tenantId),
      name: body.name,
      objective: body.objective,
      audience: body.audience,
      status: body.status,
      template: body.template,
      scheduledFor: body.scheduledFor,
    });
  }

  @Post(':id/launch')
  @Roles('admin', 'security_manager')
  async launchCampaign(@Req() req: Request & { user?: any }, @Param('id') id: string) {
    const organizationId = this.tenantService.getCurrentTenantId(req.user?.tenantId);
    const campaign = await this.campaignsService.findPersisted(id, organizationId);
    if (!campaign) {
      throw new NotFoundException('Campagne introuvable');
    }

    const employees = await this.employeesService.listPersisted(organizationId);
    const result = await this.campaignQueue.enqueue({
      campaignId: campaign.id,
      organizationId,
      campaignName: campaign.name,
      trackingToken: campaign.trackingToken,
      recipients: employees.map((employee) => employee.email),
    });
    await this.campaignsService.markLaunched(campaign.id, organizationId);

    return { campaignId: campaign.id, status: 'RUNNING', recipients: employees.length, ...result };
  }
}
