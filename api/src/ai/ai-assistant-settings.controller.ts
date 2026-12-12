import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AiAssistantSettingsService } from './ai-assistant-settings.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };

/** Org admin on/off switch for "Assistant Humely" (`/settings/ai-assistant`) — same shape as
 * TrainingSettingsController's own settings routes. */
@Controller('api/v1')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AiAssistantSettingsController {
  constructor(
    private readonly settings: AiAssistantSettingsService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get('settings/ai-assistant')
  @RequirePermissions('organization.settings.manage')
  get(@Req() req: AuthedRequest) {
    return this.settings.get(this.tenant.requireTenantId(req.user));
  }

  @Put('settings/ai-assistant')
  @RequirePermissions('organization.settings.manage')
  async update(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const before = await this.settings.get(organizationId);
    const settings = await this.settings.update(organizationId, body);
    const changes = Object.fromEntries((Object.keys(settings) as (keyof typeof settings)[]).filter((k) => settings[k] !== before[k]).map((k) => [k, { from: before[k], to: settings[k] }]));
    if (Object.keys(changes).length > 0) await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'AI_ASSISTANT_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: changes });
    return settings;
  }
}
