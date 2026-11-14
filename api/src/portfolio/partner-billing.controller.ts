import { Body, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Req, Res, UseGuards, Delete } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { IsBoolean, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { SELF_SERVE_PLAN_IDS } from '../commercial/catalog';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { PartnerBillingService } from './partner-billing.service';
import { periodOf } from './wholesale';

type Req_ = Request & { user?: AuthenticatedUser };
const actorOf = (req: Req_) => ({ sub: req.user!.sub, email: req.user!.email });

class AssignDto {
  @IsIn([...SELF_SERVE_PLAN_IDS]) plan!: string;
  @IsOptional() @IsInt() @Min(1) @Max(10_000) seatCap?: number | null;
  @IsOptional() @IsInt() @Min(0) resaleMonthlyCents?: number | null;
}
class ReleaseDto { @IsBoolean() confirm!: boolean; }
class CloseDto { @IsOptional() period?: string; }

/**
 * A reseller's wholesale billing. Like the rest of the portfolio, every route starts from the CALLER's own account: a reseller only ever sees or changes
 * the clients it bills itself, and the client organisation has no route to any of this (the data lives in tables the client never reads).
 * Mounted at its own prefix so it can never be swallowed by the portfolio's `:id` routes.
 */
@Controller('api/v1/partner-billing')
@UseGuards(JwtAuthGuard)
export class PartnerBillingController {
  constructor(private readonly billing: PartnerBillingService) {}

  @Get() overview(@Req() req: Req_) { return this.billing.overview(req.user!.sub); }

  @Put('clients/:organizationId')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  assign(@Req() req: Req_, @Param('organizationId', ParseUUIDPipe) organizationId: string, @Body() body: AssignDto) { return this.billing.assign(actorOf(req), organizationId, body); }

  @Delete('clients/:organizationId')
  @HttpCode(200)
  release(@Req() req: Req_, @Param('organizationId', ParseUUIDPipe) organizationId: string, @Body() body: ReleaseDto) { return this.billing.release(actorOf(req), organizationId, body.confirm === true); }

  @Post('close')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  close(@Req() req: Req_, @Body() body: CloseDto) { return this.billing.close(req.user!.sub, body.period ?? periodOf(new Date()), req.user!.email); }

  @Get('closings/:period') closed(@Req() req: Req_, @Param('period') period: string) { return this.billing.closed(req.user!.sub, period); }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(@Req() req: Req_, @Res({ passthrough: true }) res: Response, @Query('period') period?: string) {
    const statement = period ? (await this.billing.closed(req.user!.sub, period)).statement : (await this.billing.currentStatement(req.user!.sub)).statement;
    res.setHeader('Content-Disposition', `attachment; filename="facturation-gros-${period ?? 'estimation'}.csv"`);
    return this.billing.csv(statement, period ?? null);
  }
}
