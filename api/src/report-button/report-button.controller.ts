import { Body, Controller, Get, HttpCode, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { QualifyRealReportDto, ReportPhishingDto } from './dto';
import { ReportButtonService } from './report-button.service';
import { AuditService } from '../audit/audit.service';
import { fillGmailAddon, readGmailAddon } from './gmail-addon';

function installationView(key: string, createdAt: Date) {
  const api = (process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '');
  return { reportKey: key, manifestUrl: `${api}/addins/outlook/manifest.xml?k=${encodeURIComponent(key)}`, apiUrl: api, createdAt };
}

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
    private readonly audit: AuditService,
  ) {}

  /**
   * What the administrator pastes into the add-ins: the Outlook manifest URL (which carries the organisation's key) and the key itself
   * (Gmail script). The key is what makes a real-phishing report count for this organisation.
   */
  @Get('installation')
  @RequirePermissions('organization.settings.manage')
  async installation(@Req() req: Request & { user?: AuthenticatedUser }) {
    const { key, createdAt } = await this.reportButtonService.installationKey(this.tenantService.requireTenantId(req.user));
    return installationView(key, createdAt);
  }

  /**
   * The two files of the Gmail add-on with the API address and the organisation's key already filled in — what the administrator pastes into Google Apps Script. Same permission and
   * same secret as `installation` (it carries the key); 404 when this server does not carry the sources, and the page then shows the manual steps.
   */
  @Get('gmail-addon')
  @RequirePermissions('organization.settings.manage')
  async gmailAddon(@Req() req: Request & { user?: AuthenticatedUser }) {
    const sources = readGmailAddon();
    if (!sources) throw new NotFoundException('Le module Gmail n’est pas disponible sur ce serveur.');
    const { key } = await this.reportButtonService.installationKey(this.tenantService.requireTenantId(req.user));
    return { files: fillGmailAddon(sources, installationView(key, new Date()).apiUrl, key) };
  }

  /** A leaked key is replaced: the add-ins installed with the old one stop filing real reports until they are updated. */
  @Post('installation/rotate')
  @RequirePermissions('organization.settings.manage')
  async rotateInstallation(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const { key, createdAt } = await this.reportButtonService.rotateInstallationKey(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'REPORT_BUTTON_KEY_ROTATED', resourceType: 'organization', resourceId: organizationId });
    return installationView(key, createdAt);
  }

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
