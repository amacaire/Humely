import { Body, Controller, Get, Put, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { IsIn, IsInt, IsOptional, Max, Min, ValidateIf } from 'class-validator';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { CacheService } from '../common/cache.service';
import { MIN_GROUP_SIZE_CEILING, MIN_GROUP_SIZE_FLOOR, OBSERVATION_DAYS_MAX, OBSERVATION_DAYS_MIN, RESULTS_RETENTION_MONTHS } from '../common/privacy-settings';
import { RiskQueueService } from '../risk/risk-queue.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { PrivacySettingsService } from './privacy-settings.service';
import { leaderboardCachePrefix } from '../gamification/gamification.service';

class UpdatePrivacySettingsDto {
  @IsOptional() @IsInt() @Min(MIN_GROUP_SIZE_FLOOR) @Max(MIN_GROUP_SIZE_CEILING) minGroupSize?: number;
  @IsOptional() @IsInt() @Min(OBSERVATION_DAYS_MIN) @Max(OBSERVATION_DAYS_MAX) observationDays?: number;
  /** null = keep until erased. */
  @IsOptional() @ValidateIf((_, v) => v !== null) @IsIn([...RESULTS_RETENTION_MONTHS]) resultsRetentionMonths?: number | null;
}

/** Paramètres → Human Risk: the minimum size of a group whose figures are shown (Reports and Human Risk alike). */
@Controller('api/v1/settings/privacy')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PrivacySettingsController {
  constructor(
    private readonly settings: PrivacySettingsService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
    private readonly riskQueue: RiskQueueService,
    private readonly cache: CacheService,
  ) {}

  @Get()
  @RequirePermissions('organization.settings.manage')
  get(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.settings.get(this.tenant.requireTenantId(req.user));
  }

  @Put()
  @RequirePermissions('organization.settings.manage')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdatePrivacySettingsDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const before = await this.settings.get(organizationId);
    const after = await this.settings.update(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PRIVACY_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { minGroupSize: { from: before.minGroupSize, to: after.minGroupSize }, resultsRetentionMonths: { from: before.resultsRetentionMonths, to: after.resultsRetentionMonths }, observationDays: { from: before.observationDays, to: after.observationDays } } });
    if (before.minGroupSize !== after.minGroupSize) {
      // Human Risk stores its group aggregates already masked: recompute them with the new threshold, and drop cached views.
      await this.riskQueue.requestManual(organizationId, req.user!.email);
      await this.cache.delByPrefix(`risk:organization:${organizationId}:`);
      await this.cache.delByPrefix(`dashboard:${organizationId}:`);
      // The Cyber League's teams and collective goal follow the same threshold.
      await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
    }
    return after;
  }
}
