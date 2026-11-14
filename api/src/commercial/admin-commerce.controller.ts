import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { AdminCommerceService } from './admin-commerce.service';
import { CommercialMaintenanceService } from './commercial-maintenance.service';
import { TrialSequenceService } from '../billing/trial-sequence.service';

type Req_ = Request & { user?: AuthenticatedUser };

class GrantDto {
  @IsIn(['MODULE', 'FEATURE', 'LIMIT', 'QUOTA']) kind!: string;
  @IsString() @MaxLength(60) key!: string;
  // true (module / feature), an integer or null (limit / quota): validated by validateGrantInput.
  @IsOptional() value?: unknown;
  @IsOptional() @IsString() expiresAt?: string | null;
  @IsString() @MaxLength(300) reason!: string;
  @IsOptional() @IsIn(['ADMIN', 'CONTRACT', 'BETA', 'PARTNER', 'TRIAL']) source?: 'ADMIN' | 'CONTRACT' | 'BETA' | 'PARTNER' | 'TRIAL';
}
class TrialDto {
  @IsInt() @Min(1) @Max(90) days!: number;
  @IsString() @MaxLength(300) reason!: string;
}
class BillingDto {
  @IsIn(['DIRECT', 'CONTRACT']) mode!: 'DIRECT' | 'CONTRACT';
  @IsOptional() @IsString() plan?: string;
  @IsOptional() @IsInt() @Min(1) @Max(100_000) employees?: number | null;
  @IsOptional() @IsString() endsAt?: string | null;
  @IsString() @MaxLength(300) reason!: string;
}

/**
 * Commercial administration (docs/ARCHITECTURE_ABONNEMENTS_HUMELY.md §8). Humely staff only: PlatformAdminGuard needs the admin-console session, so neither an
 * organisation's owner nor the staff account's ordinary SaaS session can reach it. Every write is audited at platform scope.
 */
@Controller('api/v1/admin/commerce')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminCommerceController {
  constructor(
    private readonly commerce: AdminCommerceService,
    private readonly maintenance: CommercialMaintenanceService,
    private readonly trialSequence: TrialSequenceService,
  ) {}

  @Get('summary')
  summary() { return this.commerce.summary(); }

  @Get('organizations')
  list(@Query('search') search?: string, @Query('billingMode') billingMode?: string, @Query('page') page?: string) {
    return this.commerce.list({ search, billingMode, page: Number(page) || 1 });
  }

  @Get('organizations/:id')
  detail(@Param('id', ParseUUIDPipe) id: string) { return this.commerce.detail(id); }

  @Post('organizations/:id/grants')
  grant(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: GrantDto) { return this.commerce.grant(req.user!.email, id, body); }

  @Delete('organizations/:id/grants/:grantId')
  revoke(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Param('grantId', ParseUUIDPipe) grantId: string) { return this.commerce.revoke(req.user!.email, id, grantId); }

  @Post('organizations/:id/trial')
  trial(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: TrialDto) { return this.commerce.extendTrial(req.user!.email, id, body); }

  @Post('organizations/:id/billing')
  billing(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string, @Body() body: BillingDto) { return this.commerce.setBilling(req.user!.email, id, body); }

  /**
   * Runs the upkeep now (idempotent): seat caps of organisations whose exceptions or trial changed, the "trial ends soon" notices, and the trial e-mail sequence.
   * `now` is for tests only (it moves the clock the calendar reads); a malformed value is refused.
   */
  @Post('maintenance/run')
  async runMaintenance(@Body() body: { now?: string; organizationId?: string } = {}) {
    const now = body?.now ? new Date(body.now) : new Date();
    if (Number.isNaN(now.getTime())) throw new BadRequestException('Date invalide.');
    if (body?.organizationId && !/^[0-9a-f-]{36}$/i.test(body.organizationId)) throw new BadRequestException('Identifiant invalide.');
    // With an organisation, only the trial e-mail sequence runs, for that one organisation (a test, or a manual re-run for one client): the rest of the upkeep is organisation-wide.
    if (body?.organizationId) return { trialEmails: await this.trialSequence.run(now, { organizationId: body.organizationId }) };
    return { resynced: await this.maintenance.resyncChanged(now), trialNotices: await this.maintenance.noticeEndingTrials(now), trialEmails: await this.trialSequence.run(now) };
  }

  @Post('organizations/:id/resync')
  resync(@Req() req: Req_, @Param('id', ParseUUIDPipe) id: string) { return this.commerce.resync(req.user!.email, id); }
}
