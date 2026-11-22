import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { GroupsService } from '../groups/groups.service';
import { loadScopedEmployeeIds } from '../employees/employee-scope';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { CampaignsService } from './campaigns.service';
import { CampaignQueueService } from './campaign-queue.service';
import { CampaignAnalyticsService } from './campaign-analytics.service';
import { CampaignReportShareService } from './campaign-report-share.service';
import { CreateCampaignDto } from './dto';
import { REPORT_MAIL_FORBIDDEN, reportMailChangeAllowed } from './report-mail-permission';
import { IsIn, IsOptional } from 'class-validator';
import { DEFAULT_SHARE_DURATION_DAYS, SHARE_DURATIONS_DAYS, type ShareDurationDays } from './report-share-expiry';
import { ReportsService } from '../reports/reports.service';
import { assertWholeOrganization, loadReportAudience } from '../reports/report-audience';
import { ReportPdfService } from '../reports/report-pdf.service';
import { PasswordHealthService } from '../password-health/password-health.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';

const MAX_COMPARED_CAMPAIGNS = 10;

class CreateReportShareDto {
  @IsOptional() @IsIn([...SHARE_DURATIONS_DAYS]) expiresInDays?: ShareDurationDays;
}

@Controller('api/v1/campaigns')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard, FeatureGuard)
@RequireModule('SIMULATOR')
export class CampaignsController {
  constructor(
    private readonly campaignsService: CampaignsService,
    private readonly tenantService: TenantService,
    private readonly campaignQueue: CampaignQueueService,
    private readonly groupsService: GroupsService,
    private readonly audit: AuditService,
    private readonly analytics: CampaignAnalyticsService,
    private readonly reportShare: CampaignReportShareService,
    private readonly reportsService: ReportsService,
    private readonly reportPdfService: ReportPdfService,
    private readonly passwordHealth: PasswordHealthService,
    private readonly database: DatabaseService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  @Get()
  @RequirePermissions('campaigns.view')
  async listCampaigns(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.campaignsService.list(organizationId, await this.metricsScope(req.user!.sub, organizationId));
  }

  /** A membership limited to some groups sees each campaign's figures on its own people (and none below the threshold without individual view). */
  private async metricsScope(userId: string, organizationId: string) {
    const audience = await loadReportAudience(this.database, userId, organizationId);
    if (!audience.scope) return {};
    return { employeeIds: audience.scope.employeeIds, hideBelow: audience.canSeeIndividuals ? 0 : await this.privacy.minGroupSize(organizationId) };
  }

  /** Declared before the `:id` routes below so Express never mistakes "compare" for a campaign ID. */
  @Get('compare')
  @RequirePermissions('reports.view')
  async compareCampaigns(@Req() req: Request & { user?: AuthenticatedUser }, @Query('ids') ids?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const campaignIds = [...new Set((ids ?? '').split(',').map((id) => id.trim()).filter(Boolean))];
    const uuid = new LooseUuidPipe();
    campaignIds.forEach((id) => uuid.transform(id));
    // Said, never truncated silently: the page lets people pick up to 8.
    if (campaignIds.length > MAX_COMPARED_CAMPAIGNS) throw new BadRequestException(`Comparez au plus ${MAX_COMPARED_CAMPAIGNS} campagnes à la fois.`);
    // A membership limited to some groups compares those groups' people only (S5), exactly like the dashboard's comparison: it was
    // given the whole organisation's figures here.
    const audience = await loadReportAudience(this.database, req.user!.sub, organizationId);
    const rows = await this.analytics.compareCampaigns(organizationId, campaignIds, MAX_COMPARED_CAMPAIGNS, audience.scope?.employeeIds);
    if (!audience.scope || audience.canSeeIndividuals) return rows;
    // Same rule as the dashboard: a limited reader without individual view gets no campaign measured on fewer of its people than the
    // confidentiality threshold.
    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    return rows.filter((row) => row.kpis.targeted >= minGroupSize);
  }

  @Post()
  @RequirePermissions('campaigns.create')
  async createCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateCampaignDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    await this.assertReportMailAllowed(req.user!.sub, organizationId, body, null);
    const campaign = await this.campaignsService.create(organizationId, req.user!.sub, body);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'CAMPAIGN_CREATED',
      resourceType: 'campaign',
      resourceId: campaign.id,
    });
    return campaign;
  }

  /** Declared before `:id` so the prefill for the edit form is never read as a campaign. */
  @Get(':id/edit')
  @RequirePermissions('campaigns.edit')
  getCampaignForEdit(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.campaignsService.getEditSetup(this.tenantService.requireTenantId(req.user), id);
  }

  /** Edits a draft campaign (full setup, same validation as creation). Never creates a second campaign. */
  @Patch(':id')
  @RequirePermissions('campaigns.edit')
  async updateCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: CreateCampaignDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    await this.assertReportMailAllowed(req.user!.sub, organizationId, body, await this.campaignsService.reportMailSetting(organizationId, id));
    const campaign = await this.campaignsService.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_UPDATED', resourceType: 'campaign', resourceId: id });
    return campaign;
  }

  @Get(':id')
  @RequirePermissions('campaigns.view')
  async getCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.campaignsService.get(organizationId, id, await this.metricsScope(req.user!.sub, organizationId));
  }

  @Post(':id/duplicate')
  @RequirePermissions('campaigns.create')
  async duplicateCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // The copy keeps the report e-mail only for someone who may export reports (report-mail-permission.ts): otherwise it starts without one.
    const canMailReport = (await loadEffectivePermissions(this.database, req.user!.sub, organizationId)).includes('reports.export');
    const campaign = await this.campaignsService.duplicate(organizationId, id, req.user!.sub, { keepReportEmail: canMailReport });
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'CAMPAIGN_DUPLICATED',
      resourceType: 'campaign',
      resourceId: campaign.id,
      metadata: { sourceCampaignId: id },
    });
    return campaign;
  }

  /** E-mailing the PDF report is an export: setting or widening it takes reports.export (see report-mail-permission.ts). */
  private async assertReportMailAllowed(userId: string, organizationId: string, body: CreateCampaignDto, stored: { sendReportEmail: boolean; reportRecipients: string[] } | null) {
    if (!body.sendReportEmail && !stored?.sendReportEmail) return;
    const canExport = (await loadEffectivePermissions(this.database, userId, organizationId)).includes('reports.export');
    if (!reportMailChangeAllowed(canExport, { sendReportEmail: body.sendReportEmail ?? false, reportRecipients: body.reportRecipients ?? [] }, stored)) {
      throw new ForbiddenException(REPORT_MAIL_FORBIDDEN);
    }
  }

  @Get(':id/report')
  @RequirePermissions('reports.view')
  async getReport(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    // Limited to the reader's groups when their membership is (S5) — the same rule as the Reports page.
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.reportsService.getCampaignReport(organizationId, id, await loadReportAudience(this.database, req.user!.sub, organizationId));
  }

  /** The conclusions of the report (verdict, findings, recommendations, groups, cutoffs): the rules engine shared with the PDF, never a second copy in the page. */
  @Get(':id/report/analysis')
  @RequirePermissions('reports.view')
  async getReportAnalysis(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.reportsService.getCampaignAnalysis(organizationId, id, await loadReportAudience(this.database, req.user!.sub, organizationId));
  }

  /** Whether a public share link currently exists — never the raw token itself, which is never
   * recoverable once the create/rotate response that showed it has been closed. */
  @Get(':id/report/share')
  @RequirePermissions('reports.export')
  getReportShareStatus(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.reportShare.getStatus(this.tenantService.requireTenantId(req.user), id);
  }

  @Post(':id/report/share')
  @RequirePermissions('reports.export')
  async createReportShare(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: CreateReportShareDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // A public link shows the campaign's figures for the WHOLE organisation: not for a membership limited to some groups.
    assertWholeOrganization(await loadReportAudience(this.database, req.user!.sub, organizationId), 'Un lien de partage montre les résultats de toute l’organisation : il ne peut pas être créé avec un accès limité à certains groupes.');
    const days = body?.expiresInDays ?? DEFAULT_SHARE_DURATION_DAYS;
    const { token, createdAt, expiresAt } = await this.reportShare.createOrRotate(organizationId, id, days);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_REPORT_SHARE_CREATED', resourceType: 'campaign', resourceId: id, metadata: { expiresInDays: days, expiresAt: expiresAt.toISOString() } });
    const base = (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/$/, '');
    return { url: `${base}/r/${token}`, createdAt, expiresAt };
  }

  @Delete(':id/report/share')
  @RequirePermissions('reports.export')
  async revokeReportShare(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.reportShare.revoke(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_REPORT_SHARE_REVOKED', resourceType: 'campaign', resourceId: id });
    return result;
  }

  /** Anonymous, campaign-level distribution of the strength of values typed into the simulated page (hidden below 5 measurements). */
  @Get(':id/report/password-strength')
  @RequireFeature('password.health')
  @RequirePermissions('reports.view')
  async getPasswordStrength(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const result = await this.passwordHealth.campaignStrength(this.tenantService.requireTenantId(req.user), id);
    if (!result) throw new NotFoundException('Campagne introuvable.');
    return result;
  }

  @Get(':id/report/recipients')
  @RequirePermissions('reports.individual.view')
  async getReportRecipients(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Param('id', new LooseUuidPipe()) id: string,
    @Query('search') search?: string,
    @Query('badge') badge?: string,
    @Query('sort') sort?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.analytics.getRecipients(organizationId, id, {
      search,
      badge,
      sort,
      // A malformed number (?page=abc) falls back to the default instead of an empty page.
      page: Number.isFinite(Number(page)) ? Number(page) : undefined,
      pageSize: Number.isFinite(Number(pageSize)) ? Number(pageSize) : undefined,
      scopedIds,
    });
  }

  @Get(':id/report/recipients/:recipientId/timeline')
  @RequirePermissions('reports.individual.view')
  async getRecipientTimeline(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Param('id', new LooseUuidPipe()) id: string,
    @Param('recipientId', new LooseUuidPipe()) recipientId: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.analytics.getRecipientTimeline(organizationId, id, recipientId, scopedIds);
  }

  /** The recipients CSV is NOMINATIVE (name, address, behaviour of each person): it needs the very permission that shows those
   * rows on screen (reports.individual.view), on top of the right to export — otherwise "may export" would bypass "may not
   * see individual data". Recorded in the audit log, like the employee export: who extracted personal data, and when. */
  @Get(':id/report/export.csv')
  @RequirePermissions('reports.export', 'reports.individual.view')
  async exportReportCsv(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Res() res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const csv = await this.analytics.exportRecipientsCsv(organizationId, id, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_RECIPIENTS_EXPORTED_CSV', resourceType: 'campaign', resourceId: id, metadata: { scoped: scopedIds !== null } });
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="campaign-${id}-report.csv"`);
    res.send(csv);
  }

  /** The single-campaign counterpart to /reports/export.pdf — same ReportPdfService, same visual
   * design, scoped to one campaign via ReportsService.getCampaignOverview rather than a whole
   * period. Ownership is enforced inside getCampaignOverview (via CampaignAnalyticsService.getReport). */
  @Get(':id/report/export.pdf')
  @RequirePermissions('reports.export')
  async exportReportPdf(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Res() res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const overview = await this.reportsService.getCampaignOverview(organizationId, id, await loadReportAudience(this.database, req.user!.sub, organizationId));
    const pdf = await this.reportPdfService.generate(overview, organizationId);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="${this.reportPdfService.fileName(overview)}"`);
    res.send(pdf);
  }

  @Post(':id/launch')
  @RequirePermissions('campaigns.launch')
  async launchCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const { campaign, recipients, result } = await this.campaignQueue.launchCampaign(organizationId, id);

    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'CAMPAIGN_LAUNCHED',
      resourceType: 'campaign',
      resourceId: campaign.id,
      metadata: { recipientCount: recipients.length },
    });

    // Raw tracking tokens are never persisted (see CampaignsService.launch) and are never part of
    // the production API response — a real deployment (NODE_ENV=production) never sees this field.
    // Outside production it lets automated end-to-end tests exercise the real /t/:token and
    // /p/:token flow without a second, parallel "test mode" tracking mechanism.
    const devTrackingUrls = process.env.NODE_ENV !== 'production'
      ? recipients.map((r) => ({ recipientId: r.recipientId, trackingUrl: `${(process.env.API_URL ?? 'http://localhost:3001').replace(/\/$/, '')}/t/${r.rawToken}` }))
      : undefined;

    return {
      campaignId: campaign.id,
      status: campaign.status,
      recipients: recipients.length,
      ...result,
      ...(devTrackingUrls ? { _devTrackingUrls: devTrackingUrls } : {}),
    };
  }

  @Post(':id/pause')
  @RequirePermissions('campaigns.edit')
  async pauseCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const campaign = await this.campaignsService.pause(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_PAUSED', resourceType: 'campaign', resourceId: id });
    return campaign;
  }

  /** Sends to whoever was not reached before the pause; everyone else keeps the link they already have. */
  @Post(':id/resume')
  @RequirePermissions('campaigns.edit')
  async resumeCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.campaignQueue.resumeCampaign(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_RESUMED', resourceType: 'campaign', resourceId: id, metadata: { recipients: result.recipients } });
    return result;
  }

  @Delete(':id')
  @RequirePermissions('campaigns.delete')
  async deleteCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.campaignsService.delete(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_DELETED', resourceType: 'campaign', resourceId: id, metadata: { name: result.name, status: result.status, recipients: result.recipients, events: result.events } });
    return result;
  }

  @Post(':id/cancel')
  @RequirePermissions('campaigns.edit')
  async cancelCampaign(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const campaign = await this.campaignsService.cancel(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'CAMPAIGN_CANCELLED', resourceType: 'campaign', resourceId: id });
    return campaign;
  }
}
