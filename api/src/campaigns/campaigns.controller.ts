import { Body, Controller, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { GroupsService } from '../groups/groups.service';
import { CampaignsService } from './campaigns.service';
import { CampaignQueueService } from './campaign-queue.service';
import { CreateCampaignDto } from './dto';

@Controller('api/v1/campaigns')
@UseGuards(JwtAuthGuard, RolesGuard)
export class CampaignsController {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly tenantService: TenantService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly groupsService: GroupsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  listCampaigns(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.campaignsService.list(this.tenantService.requireTenantId(req.user));
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async createCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateCampaignDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    const campaign = await this.campaignsService.create(organizationId, req.user!.sub, body);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'CAMPAIGN_CREATED',
      resourceType: 'campaign',
      resourceId: campaign.id,
    });
    return campaign;
  }

  @Get(':id')
  getCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.campaignsService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Get(':id/report')
  getReport(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.campaignsService.report(this.tenantService.requireTenantId(req.user), id);
  }

  @Post(':id/launch')
  @Roles('OWNER', 'ADMIN')
  async launchCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const { campaign, recipients, result } = await this.campaignQueue.launchCampaign(organizationId, id);

    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'CAMPAIGN_LAUNCHED',
      resourceType: 'campaign',
      resourceId: campaign.id,
      metadata: { recipientCount: recipients.length },
    });

    return { campaignId: campaign.id, status: campaign.status, recipients: recipients.length, ...result };
  }

  @Post(':id/pause')
  @Roles('OWNER', 'ADMIN')
  async pauseCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const campaign = await this.campaignsService.pause(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_PAUSED', resourceType: 'campaign', resourceId: id });
    return campaign;
  }

  @Post(':id/resume')
  @Roles('OWNER', 'ADMIN')
  resumeCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.campaignsService.resume(this.tenantService.requireTenantId(req.user), id);
  }

  @Post(':id/cancel')
  @Roles('OWNER', 'ADMIN')
  async cancelCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const campaign = await this.campaignsService.cancel(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_CANCELLED', resourceType: 'campaign', resourceId: id });
    return campaign;
  }
}
