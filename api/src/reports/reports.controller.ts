import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { assertWholeOrganization, loadReportAudience } from './report-audience';
import { DatabaseService } from '../db/database.service';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { CreateReportSnapshotDto } from './dto';
import { ReportPeriod, ReportsService } from './reports.service';
import { ReportPdfService } from './report-pdf.service';
import { ReportSnapshotsService } from './report-snapshots.service';
import { ReportDeliveryService } from './report-delivery.service';
import { AuditService } from '../audit/audit.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';

const VALID_PERIODS = new Set<ReportPeriod>(['7d', '30d', '90d', '180d', '1y']);

@Controller('api/v1/reports')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
export class ReportsController {
  constructor(
    private readonly reportsService: ReportsService,
    private readonly pdfService: ReportPdfService,
    private readonly snapshotsService: ReportSnapshotsService,
    private readonly deliveryService: ReportDeliveryService,
    private readonly audit: AuditService,
    private readonly tenantService: TenantService,
    private readonly database: DatabaseService,
  ) {}

  /** Who the report is for: their groups only when their membership is limited to some (S5), and whether a population under
   * the confidentiality threshold may still be shown to them (reports.individual.view). */
  private audience(req: Request & { user?: AuthenticatedUser }, organizationId: string) {
    return loadReportAudience(this.database, req.user!.sub, organizationId);
  }

  /** The archive holds frozen reports of the WHOLE organisation (generated for no one in particular): not for a membership
   * limited to some groups, who would otherwise read every other group's figures in them. */
  private async assertArchiveAllowed(req: Request & { user?: AuthenticatedUser }, organizationId: string) {
    assertWholeOrganization(await this.audience(req, organizationId), 'Les rapports archivés portent sur toute l’organisation : ils ne sont pas accessibles avec un accès limité à certains groupes.');
  }

  private parseFilters(period?: string, campaignIds?: string, groupId?: string, status?: string) {
    return {
      period: (period && VALID_PERIODS.has(period as ReportPeriod) ? period : '30d') as ReportPeriod,
      campaignIds: campaignIds ? campaignIds.split(',').map((id) => id.trim()).filter(Boolean) : undefined,
      groupId: groupId || undefined,
      status: status || undefined,
    };
  }

  @Get('overview')
  @RequirePermissions('reports.view')
  async getOverview(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('period') period?: string,
    @Query('campaignIds') campaignIds?: string,
    @Query('groupId') groupId?: string,
    @Query('status') status?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.reportsService.getOverview(organizationId, this.parseFilters(period, campaignIds, groupId, status), await this.audience(req, organizationId));
  }

  /** Generated from the exact same ReportsService.getOverview() the page itself renders, so the
   * downloaded PDF can never show different numbers than what the user was just looking at. */
  @Get('export.pdf')
  @RequirePermissions('reports.export')
  async exportPdf(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Res() res: Response,
    @Query('period') period?: string,
    @Query('campaignIds') campaignIds?: string,
    @Query('groupId') groupId?: string,
    @Query('status') status?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const overview = await this.reportsService.getOverview(organizationId, this.parseFilters(period, campaignIds, groupId, status), await this.audience(req, organizationId));
    const pdf = await this.pdfService.generate(overview, organizationId);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="${this.pdfService.fileName(overview)}"`);
    res.send(pdf);
  }

  // --- archive: named, frozen monthly/quarterly reports ("Rapports" → "Archives des rapports") ------------------------------

  @Get('snapshots')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.view')
  async listSnapshots(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    return this.deliveryService.listWithDelivery(organizationId);
  }

  /** The schedule as it really is: switched on or not, to how many people, when the next report comes, and how the last one went. Readable without the archive feature (it says so). */
  @Get('schedule')
  @RequirePermissions('reports.view')
  async getSchedule(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    return this.deliveryService.getSchedule(organizationId);
  }

  @Post('snapshots')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.export')
  async createSnapshot(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateReportSnapshotDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    return this.snapshotsService.create(organizationId, req.user!.sub, body);
  }

  @Get('snapshots/:id')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.view')
  async getSnapshot(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    const row = await this.snapshotsService.get(organizationId, id);
    return { id: row.id, name: row.name, periodType: row.periodType, periodFrom: row.periodFrom, periodTo: row.periodTo, emailedAt: row.emailedAt, createdAt: row.createdAt, overview: row.overview };
  }

  @Get('snapshots/:id/export.pdf')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.export')
  async exportSnapshotPdf(@Req() req: Request & { user?: AuthenticatedUser }, @Res() res: Response, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    const row = await this.snapshotsService.get(organizationId, id);
    const pdf = await this.pdfService.generate(row.overview as Parameters<ReportPdfService['generate']>[0], organizationId, { snapshot: { id: row.id, name: row.name, createdAt: row.createdAt } });
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="${this.pdfService.fileName(row.overview as Parameters<ReportPdfService['generate']>[0], { snapshot: { id: row.id, name: row.name, createdAt: row.createdAt } })}"`);
    res.send(pdf);
  }

  /** Who received this report, and the attempts behind it — names the addresses, so it is for those who may manage the sending. */
  @Get('snapshots/:id/deliveries')
  @RequireFeature('reports.archive')
  @RequirePermissions('organization.settings.manage')
  async getDeliveries(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    return this.deliveryService.detail(organizationId, id);
  }

  /** « Renvoyer »: tries again only the recipients who have not received the report (never mails someone twice). */
  @Post('snapshots/:id/resend')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.export')
  async resendSnapshot(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    const result = await this.deliveryService.resend(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'REPORT_RESENT', resourceType: 'report_snapshot', resourceId: id, metadata: { sent: result.sent, failed: result.failed } });
    return result;
  }

  @Delete('snapshots/:id')
  @RequireFeature('reports.archive')
  @RequirePermissions('reports.export')
  async removeSnapshot(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.assertArchiveAllowed(req, organizationId);
    return this.snapshotsService.remove(organizationId, id);
  }
}
