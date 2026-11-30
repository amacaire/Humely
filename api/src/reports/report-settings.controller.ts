import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { ReportSnapshotsService } from './report-snapshots.service';
import { FeatureGuard } from '../commercial/feature.guard';
import { EntitlementsService } from '../commercial/entitlements.service';

/** Same `/api/v1/settings/*` convention as learning/password-health/exposure: one small controller per feature's settings,
 * gated by `organization.settings.manage` (never `reports.view`/`reports.export` — deciding whether the ORGANIZATION
 * e-mails reports automatically is a settings decision, not a reporting one). */
@Controller('api/v1/settings')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
export class ReportSettingsController {
  constructor(
    private readonly snapshotsService: ReportSnapshotsService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
    private readonly entitlements: EntitlementsService,
  ) {}

  // Readable on every offer: the campaign-report switch below belongs to no archive feature, and the page must be able to tell a plan without the periodic
  // report why it cannot be switched on.
  @Get('reports')
  @RequirePermissions('organization.settings.manage')
  getSettings(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.snapshotsService.getSettings(this.tenant.requireTenantId(req.user));
  }

  @Put('reports')
  @RequirePermissions('organization.settings.manage')
  async updateSettings(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    // Switching the PERIODIC report on is part of the archive feature (it generates and mails archives); the campaign-report switch and the recipients are not.
    const before = await this.snapshotsService.getSettings(organizationId);
    if (body.enabled === true && !before.enabled) await this.entitlements.assertFeature(organizationId, 'reports.archive');
    const settings = await this.snapshotsService.updateSettings(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'REPORT_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { enabled: settings.enabled, frequency: settings.frequency, recipientCount: settings.recipients.length } });
    return settings;
  }
}
