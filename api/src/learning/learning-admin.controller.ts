import { Body, Controller, Get, Param, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { LearningService } from './learning.service';

type Req_ = Request & { user?: AuthenticatedUser };

@Controller('api/v1')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class LearningAdminController {
  constructor(
    private readonly learning: LearningService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
  ) {}

  /** Read-only: renders what a person would learn from this scenario. Writes no session and no event. */
  @Get('scenarios/:id/learning-preview')
  @RequirePermissions('templates.view')
  preview(
    @Req() req: Req_,
    @Param('id', new LooseUuidPipe()) id: string,
    @Query('lang') lang?: string,
    @Query('path') path?: string,
    @Query('landingPage') landingPage?: string,
  ) {
    return this.learning.preview(this.tenant.requireTenantId(req.user), id, { lang, path, withLandingPage: landingPage === '1' || landingPage === 'true' });
  }

  @Get('settings/learning')
  @RequirePermissions('organization.settings.manage')
  getSettings(@Req() req: Req_) {
    return this.learning.getSettings(this.tenant.requireTenantId(req.user));
  }

  @Put('settings/learning')
  @RequirePermissions('organization.settings.manage')
  async updateSettings(@Req() req: Req_, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const settings = await this.learning.updateSettings(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'LEARNING_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId });
    return settings;
  }

  @Get('campaigns/:id/report/learning')
  @RequirePermissions('reports.view')
  campaignReport(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) {
    return this.learning.campaignReport(this.tenant.requireTenantId(req.user), id);
  }
}
