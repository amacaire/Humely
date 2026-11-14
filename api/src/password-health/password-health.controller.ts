import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { PasswordHealthService } from './password-health.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';

type Req_ = Request & { user?: AuthenticatedUser };

/**
 * There is intentionally NO endpoint that analyses or receives a password: the analysis runs entirely in the browser.
 * The organisation always comes from the session, never from the request. The standalone "check your own password"
 * tool (its own config/events/insights endpoints) has been retired — see settings.ts's doc comment — this now only
 * serves the campaign simulation mechanism.
 */
@Controller('api/v1')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
@RequireFeature('password.health')
export class PasswordHealthController {
  constructor(
    private readonly service: PasswordHealthService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
  ) {}

  /** Latest measured level per employee (identified mode only). Individual data: same permission as the per-person report. */
  @Get('password-health/employees')
  @RequirePermissions('reports.individual.view')
  employees(@Req() req: Req_) {
    return this.service.latestLevelsByEmployee(this.tenant.requireTenantId(req.user)).then((levels) => ({ levels }));
  }

  @Get('settings/password-health')
  @RequirePermissions('organization.settings.manage')
  getSettings(@Req() req: Req_) {
    return this.service.getSettings(this.tenant.requireTenantId(req.user));
  }

  @Put('settings/password-health')
  @RequirePermissions('organization.settings.manage')
  async updateSettings(@Req() req: Req_, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const settings = await this.service.updateSettings(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PASSWORD_HEALTH_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { ...settings } });
    return settings;
  }
}
