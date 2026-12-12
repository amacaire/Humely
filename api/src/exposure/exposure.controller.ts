import { Body, Controller, Get, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsOptional } from 'class-validator';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { loadEffectivePermissions, PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { DatabaseService } from '../db/database.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { ExposureQueueService } from './exposure-queue.service';
import { ExposureService } from './exposure.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { loadScopedEmployeeIds } from '../employees/employee-scope';
import { individualAccessOf, type IndividualAccess } from '../risk/individual-access';

type Req_ = Request & { user?: AuthenticatedUser };

/** Body of PUT /exposure/settings: only the switch and the acknowledgement — never an organisation, a provider or an address. */
export class ExposureSettingsDto {
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsBoolean() acknowledgeTransfer?: boolean;
}

const toInt = (v?: string) => (v !== undefined && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** Data-breach monitoring. The organisation always comes from the session; no endpoint accepts an e-mail address to look up. */
@Controller('api/v1/exposure')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard, FeatureGuard)
@RequireFeature('risk.detail')
@RequireModule('RISK')
export class ExposureController {
  constructor(
    private readonly exposure: ExposureService,
    private readonly queue: ExposureQueueService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  /** The individual permission AND the group scope of the membership — the same rule as the rest of Human Risk (risk/individual-access.ts). */
  private async individualAccess(req: Req_, organizationId: string): Promise<IndividualAccess> {
    const isPlatformAdmin = Boolean(req.user!.isPlatformAdmin);
    const permissions = isPlatformAdmin ? [] : await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return individualAccessOf({ hasIndividualPermission: permissions.includes('risk.individual.view'), isPlatformAdmin, scopedIds: await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId) });
  }

  @Get('overview')
  @RequirePermissions('risk.view')
  async overview(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    // The counts are about the whole organisation: exact small ones only for a reader who may see every named person of it.
    const access = await this.individualAccess(req, organizationId);
    return this.exposure.overview(organizationId, access.exactCounts, access.canSeeIndividuals);
  }

  @Get('employees')
  @RequirePermissions('risk.individual.view')
  async employees(@Req() req: Req_, @Query('level') level?: string, @Query('search') search?: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const organizationId = this.tenant.requireTenantId(req.user);
    // A member limited to some groups reads the people of those groups only (the people list of Human Risk does the same).
    const { scopedIds } = await this.individualAccess(req, organizationId);
    const result = await this.exposure.list(organizationId, { level, search, page: toInt(page), limit: toInt(limit), scopedIds });
    // Named people and the leaks tied to their address: a consultation of nominative data, recorded like the people list of Human Risk (who, when, how many — never a name or a search text).
    const count = (result as { items?: unknown[] }).items?.length ?? 0;
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EXPOSURE_INDIVIDUAL_LIST_VIEWED', resourceType: 'exposure_list', metadata: { resultCount: count, filters: { level, search: Boolean(search) }, page: toInt(page) ?? 1, scoped: scopedIds !== null } });
    // The list holds the reader's groups only; the counts of the page are the whole organisation's. The screen says so, from this flag.
    return { ...result, limitedToGroups: scopedIds !== null };
  }

  /** Turning it on sends the employees' e-mail addresses to a third party: it needs the organisation-settings permission AND an explicit acknowledgement. */
  @Put('settings')
  @RequirePermissions('organization.settings.manage')
  async settings(@Req() req: Req_, @Body() body: ExposureSettingsDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    if (body.enabled) {
      const settings = await this.exposure.enable(organizationId, req.user!.email, body.acknowledgeTransfer === true);
      await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EXPOSURE_MONITORING_ENABLED', resourceType: 'organization', resourceId: organizationId });
      this.queue.requestScan(organizationId, 0);
      return settings;
    }
    const { deleted } = await this.exposure.disable(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EXPOSURE_MONITORING_DISABLED', resourceType: 'organization', resourceId: organizationId, metadata: { resultsDeleted: deleted } });
    return { enabled: false, acknowledgedAt: null, acknowledgedBy: null, resultsDeleted: deleted };
  }

  @Post('scan')
  @RequirePermissions('risk.manage')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async scan(@Req() req: Req_) {
    const organizationId = this.tenant.requireTenantId(req.user);
    if (!(await this.exposure.getSettings(organizationId)).enabled) return { queued: false, reason: 'DISABLED' };
    this.queue.requestScan(organizationId, 0);
    return { queued: true };
  }
}
