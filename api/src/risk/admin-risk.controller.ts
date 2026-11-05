import { Body, Controller, Get, Logger, Post, Query, UseGuards } from '@nestjs/common';
import { IsOptional, Matches } from 'class-validator';
import { Req } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { LooseUuidPipe } from './loose-uuid.pipe';
import { RiskCalculationService } from './risk-calculation.service';
import { RiskQueryService } from './risk-query.service';

class BackfillDto {
  @IsOptional()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  organizationId?: string;
}

/** Humely staff only. Backfill replays the deterministic engine weekly over the last 26 weeks (idempotent). */
@Controller('api/v1/admin/risk')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminRiskController {
  private readonly logger = new Logger(AdminRiskController.name);

  constructor(
    private readonly calculation: RiskCalculationService,
    private readonly query: RiskQueryService,
    private readonly audit: AuditService,
  ) {}

  @Post('backfill')
  async backfill(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: BackfillDto) {
    const organizationIds = body.organizationId ? [body.organizationId] : await this.calculation.listActiveOrganizationIds();
    for (const organizationId of organizationIds) {
      await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_BACKFILL_STARTED', resourceType: 'organization', resourceId: organizationId });
    }
    // Sequential and detached from the request: one tenant at a time, progress visible in risk_calculation_runs.
    void (async () => {
      for (const organizationId of organizationIds) {
        try {
          await this.calculation.backfillOrganization(organizationId, req.user!.email);
        } catch (error) {
          this.logger.error(`risk backfill failed org=${organizationId}: ${(error as Error).message}`);
        }
      }
    })();
    return { started: true, organizations: organizationIds.length };
  }

  // Same UUID-shape check as BackfillDto.organizationId above — this one is required (not
  // @IsOptional) since there's no "every organization" fallback for listing runs the way backfill
  // has (docs/audits/permissions-audit.md §C SEC-6).
  @Get('runs')
  runs(@Query('organizationId', LooseUuidPipe) organizationId: string) {
    return this.query.lastRuns(organizationId);
  }
}
