import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { QualifyRealReportDto, ReportPhishingDto } from './dto';
import { ReportButtonService } from './report-button.service';

/** Public, unauthenticated — hit directly by the Outlook/Gmail add-in, which has no Humely login
 * of its own. Same posture as PublicSimulationController/TrackingController: never leaks whether
 * an organization/employee/token exists, always responds 200 with a result the add-in can display. */
@Controller('api/v1/report-button')
export class ReportButtonPublicController {
  constructor(private readonly reportButtonService: ReportButtonService) {}

  @Post('report')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  report(@Body() body: ReportPhishingDto) {
    return this.reportButtonService.report(body);
  }
}

/** Tenant-facing triage list — reuses reports.view rather than introducing a new permission
 * category for a single read-only list. */
@Controller('api/v1/report-button')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportButtonTenantController {
  constructor(
    private readonly reportButtonService: ReportButtonService,
    private readonly tenantService: TenantService,
  ) {}

  @Get('reports')
  @RequirePermissions('reports.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.reportButtonService.list(this.tenantService.requireTenantId(req.user));
  }

  /** The security team's verdict (phishing confirmed / spam / legitimate). A confirmed phishing earns the reporter capped Cyber League points. */
  @Patch('reports/:id')
  @RequirePermissions('reports.triage')
  qualify(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new ParseUUIDPipe()) id: string, @Body() body: QualifyRealReportDto) {
    return this.reportButtonService.qualify(this.tenantService.requireTenantId(req.user), id, body.verdict, { userId: req.user!.sub, email: req.user!.email }, body.applyToSameMessage === true);
  }
}
