import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import type { AuthenticatedUser } from '../tenant/tenant.service';
import { BrandCabinetDto, BrandDefaultDto, BulkBrandDto, ActivateOfferDto, AlertRuleDto, AlertRuleToggleDto, AssistantDto, DailyDto, ShareDto, BulkInviteDto, BulkRemoveDto, BulkSettingsDto, BulkStatusDto, DigestDto, LibraryPushDto, OffboardDto, PrivateMetaDto, ReportScopeDto, StatusDto } from './dto';
import { cleanSections } from '../organizations/organization-template';
import { PortfolioBulkService } from './portfolio-bulk.service';
import { parseScope } from './portfolio-scope';
import { BrandService } from './brand.service';
import { ClientShareService } from './client-share.service';
import { PartnerOfferService } from './partner-offer.service';
import { PortfolioActivityService } from './portfolio-activity.service';
import { PortfolioAlertsService } from './portfolio-alerts.service';
import { PortfolioInsightsService } from './portfolio-insights.service';
import { PortfolioLibraryService } from './portfolio-library.service';
import { PortfolioReportService } from './portfolio-report.service';
import { PortfolioTeamService } from './portfolio-team.service';
import { PortfolioService } from './portfolio.service';

type Req_ = Request & { user?: AuthenticatedUser };
/** A grouped action is a PREVIEW unless the request says `dryRun: false` in so many words: a forgotten field never does the real thing. */
const isPreview = (body: { dryRun?: boolean }) => body.dryRun !== false;
const actorOf = (req: Req_) => ({ sub: req.user!.sub, email: req.user!.email });
/** A grouped action touches many organisations and may send e-mail: its own, stricter ceiling on top of the global one. */
const BULK_LIMIT = { default: { limit: 30, ttl: 60_000 } };

/**
 * The reseller's portfolio. Like `GET /organizations/mine`, these routes span every organisation of the CALLER (so no single-organisation
 * permission fits): each one starts from the caller's own active memberships, and each section is gated by their permissions in the
 * organisation concerned (PortfolioService). The organisation id in a path is only ever looked up among those memberships.
 *
 * Order matters: the fixed paths (`ids`, `quick`, `team`, `bulk/…`, `report…`, `digest`, `library…`) come BEFORE `:id`, which would otherwise take them.
 */
@Controller('api/v1/portfolio')
@UseGuards(JwtAuthGuard)
export class PortfolioController {
  constructor(
    private readonly portfolio: PortfolioService,
    private readonly bulk: PortfolioBulkService,
    private readonly team: PortfolioTeamService,
    private readonly reports: PortfolioReportService,
    private readonly library: PortfolioLibraryService,
    private readonly brand: BrandService,
    private readonly offer: PartnerOfferService,
    private readonly alerts: PortfolioAlertsService,
    private readonly activity: PortfolioActivityService,
    private readonly insights: PortfolioInsightsService,
    private readonly shares: ClientShareService,
  ) {}

  @Get()
  list(@Req() req: Req_, @Query() query: Record<string, string | undefined>) {
    return this.portfolio.list(req.user!.sub, query);
  }

  /** The ids of every client matching the same filters as the list (for "select all N results"). */
  @Get('ids')
  ids(@Req() req: Req_, @Query() query: Record<string, string | undefined>) {
    return this.portfolio.ids(req.user!.sub, query);
  }

  /** The command palette: pinned, recent and matching clients. */
  @Get('quick')
  quick(@Req() req: Req_, @Query('search') search?: string) {
    return this.portfolio.quick(req.user!.sub, search);
  }

  @Get('subscriptions')
  subscriptions(@Req() req: Req_, @Query() query: Record<string, string | undefined>) {
    return this.portfolio.subscriptions(req.user!.sub, parseScope({ ids: query.ids, tag: query.tag }));
  }

  // ── The cabinet's team ──────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Get('team')
  matrix(@Req() req: Req_, @Query() query: Record<string, string | undefined>) {
    const clientIds = query.clientIds ? query.clientIds.split(',').filter(Boolean) : undefined;
    return this.team.matrix(req.user!.sub, { search: query.search, clientSearch: query.clientSearch, clientIds, tag: query.tag, page: query.page && /^\d{1,6}$/.test(query.page) ? Number(query.page) : 1 });
  }

  @Get('team/:userId')
  person(@Req() req: Req_, @Param('userId', new LooseUuidPipe()) userId: string) {
    return this.team.personDetail(req.user!.sub, userId);
  }

  /** The departure of a colleague (preview with `dryRun`). */
  @Post('team/:userId/offboard')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  offboard(@Req() req: Req_, @Param('userId', new LooseUuidPipe()) userId: string, @Body() body: OffboardDto) {
    return this.team.offboard(actorOf(req), userId, isPreview(body), body.organizationIds);
  }

  // ── Grouped actions ─────────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Post('bulk/invite')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  bulkInvite(@Req() req: Req_, @Body() body: BulkInviteDto) {
    return this.bulk.invite(actorOf(req), body, isPreview(body));
  }

  @Post('bulk/remove')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  bulkRemove(@Req() req: Req_, @Body() body: BulkRemoveDto) {
    return this.bulk.removeMember(actorOf(req), body, isPreview(body));
  }

  @Post('bulk/status')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  bulkStatus(@Req() req: Req_, @Body() body: BulkStatusDto) {
    return this.bulk.setStatus(actorOf(req), body, isPreview(body));
  }

  @Post('bulk/settings')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  bulkSettings(@Req() req: Req_, @Body() body: BulkSettingsDto) {
    return this.bulk.applySettings(actorOf(req), { organizationIds: body.organizationIds, sourceOrganizationId: body.sourceOrganizationId, sections: cleanSections(body.sections) }, isPreview(body));
  }

  // ── Consolidated report ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Post('report')
  @HttpCode(200)
  report(@Req() req: Req_, @Body() body: ReportScopeDto) {
    return this.reports.overview(req.user!.sub, body.ids, body.tag ?? null);
  }

  @Post('report/csv')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async reportCsv(@Req() req: Req_, @Body() body: ReportScopeDto, @Res() res: Response) {
    const file = await this.reports.csv(req.user!.sub, req.user!.email, body.ids, body.tag ?? null);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.set('X-Report-Clients', String(file.count));
    res.set('X-Report-Excluded', String(file.excluded));
    res.send(file.body);
  }

  @Post('report/pdf')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async reportPdf(@Req() req: Req_, @Body() body: ReportScopeDto, @Res() res: Response) {
    const file = await this.reports.pdf(req.user!.sub, req.user!.email, body.ids, body.tag ?? null);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="${file.fileName}"`);
    res.set('X-Report-Clients', String(file.count));
    res.set('X-Report-Excluded', String(file.excluded));
    res.send(file.body);
  }

  @Get('digest')
  digest(@Req() req: Req_) {
    return this.reports.digestPreference(req.user!.sub);
  }

  @Put('digest')
  setDigest(@Req() req: Req_, @Body() body: DigestDto) {
    return this.reports.setDigest(req.user!.sub, body.enabled);
  }

  /** The summary, to the caller's own address, now. */
  @Post('digest/send-now')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  sendDigestNow(@Req() req: Req_) {
    return this.reports.sendNow(req.user!.sub);
  }

  // ── The library ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Get('library')
  libraryList(@Req() req: Req_, @Query('sourceOrganizationId', new LooseUuidPipe()) sourceOrganizationId: string) {
    return this.library.list(req.user!.sub, sourceOrganizationId);
  }

  /** Which clients of the scope hold a copy of each item of a library (read from the memory of what was pushed; only the caller's own clients). */
  @Get('library/distribution')
  libraryDistribution(@Req() req: Req_, @Query('sourceOrganizationId', new LooseUuidPipe()) sourceOrganizationId: string, @Query() query: Record<string, string | undefined>) {
    return this.library.distribution(req.user!.sub, sourceOrganizationId, parseScope({ ids: query.ids, tag: query.tag }));
  }

  @Post('library/push')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  libraryPush(@Req() req: Req_, @Body() body: LibraryPushDto) {
    return this.library.push(actorOf(req), body, isPreview(body));
  }

  // ── The cabinet's brand ─────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Get('brand')
  brandGet(@Req() req: Req_) { return this.brand.get(req.user!.sub); }

  @Put('brand/default')
  brandDefault(@Req() req: Req_, @Body() body: BrandDefaultDto) { return this.brand.setDefault(req.user!.sub, { brandOrganizationId: body.brandOrganizationId ?? null, applyToNewClients: body.applyToNewClients !== false }); }

  @Put('brand/cabinet/:id')
  brandCabinet(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Body() body: BrandCabinetDto) { return this.brand.saveSender(req.user!.sub, req.user!.email, id, body.senderName); }

  @Post('bulk/brand')
  @HttpCode(200)
  @Throttle(BULK_LIMIT)
  bulkBrand(@Req() req: Req_, @Body() body: BulkBrandDto) { return this.bulk.setBrand(actorOf(req), { organizationIds: body.organizationIds, brandOrganizationId: body.brandOrganizationId ?? null }, isPreview(body)); }

  // ── Partner offer, self-service activation, statement ───────────────────────────────────────────────────────────────────────────

  @Get('offer')
  offerGet(@Req() req: Req_) { return this.offer.forAccount(req.user!.sub); }

  @Post('offer/activate')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  offerActivate(@Req() req: Req_, @Body() body: ActivateOfferDto) { return this.offer.activate(req.user!.sub, req.user!.email, body.termsVersion); }

  @Post('offer/deactivate')
  @HttpCode(200)
  offerDeactivate(@Req() req: Req_) { return this.offer.deactivate(req.user!.sub, req.user!.email); }

  @Get('statement')
  statement(@Req() req: Req_) { return this.offer.statement(req.user!.sub); }

  // ── Alerts and the daily summary ────────────────────────────────────────────────────────────────────────────────────────────────

  @Get('alerts')
  async alertsGet(@Req() req: Req_) { const [rules, open, daily] = await Promise.all([this.alerts.rules(req.user!.sub), this.alerts.open(req.user!.sub), this.alerts.dailyPreference(req.user!.sub)]); return { rules, open, daily }; }

  @Post('alerts/rules')
  alertRuleCreate(@Req() req: Req_, @Body() body: AlertRuleDto) { return this.alerts.createRule(req.user!.sub, body); }

  @Patch('alerts/rules/:ruleId')
  alertRuleToggle(@Req() req: Req_, @Param('ruleId', new LooseUuidPipe()) ruleId: string, @Body() body: AlertRuleToggleDto) { return this.alerts.setRuleEnabled(req.user!.sub, ruleId, body.enabled); }

  @Delete('alerts/rules/:ruleId')
  @HttpCode(200)
  alertRuleDelete(@Req() req: Req_, @Param('ruleId', new LooseUuidPipe()) ruleId: string) { return this.alerts.deleteRule(req.user!.sub, ruleId); }

  @Post('alerts/evaluate')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async alertsEvaluate(@Req() req: Req_) { const changed = await this.alerts.evaluate(req.user!.sub); return { ...changed, open: await this.alerts.open(req.user!.sub) }; }

  @Put('alerts/daily')
  alertsDaily(@Req() req: Req_, @Body() body: DailyDto) { return this.alerts.setDaily(req.user!.sub, body.enabled); }

  @Post('alerts/daily/send-now')
  @HttpCode(200)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  alertsDailyNow(@Req() req: Req_) { return this.alerts.sendDaily(req.user!.sub); }

  // ── My actions, across my clients ───────────────────────────────────────────────────────────────────────────────────────────────

  @Get('activity')
  activityGet(@Req() req: Req_, @Query() q: Record<string, string | undefined>) {
    return this.activity.list(req.user!.sub, req.user!.email, { page: q.page && /^\d{1,6}$/.test(q.page) ? Number(q.page) : 1, pageSize: q.pageSize && /^\d{1,3}$/.test(q.pageSize) ? Number(q.pageSize) : 25, kind: q.kind, search: q.search });
  }

  // ── Comparison and the analysis assistant ───────────────────────────────────────────────────────────────────────────────────────

  @Get('benchmark')
  benchmark(@Req() req: Req_) { return this.insights.benchmark(req.user!.sub); }

  @Post('assistant')
  @HttpCode(200)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  assistant(@Req() req: Req_, @Body() body: AssistantDto) { return this.insights.ask(req.user!.sub, body.question); }

  // ── One client ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  @Get(':id')
  detail(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) {
    return this.portfolio.detail(req.user!.sub, id);
  }

  @Get(':id/shares')
  sharesList(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) { return this.shares.list(req.user!.sub, id); }

  @Post(':id/shares')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  sharesCreate(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Body() body: ShareDto) { return this.shares.create(req.user!.sub, req.user!.email, id, body); }

  @Delete(':id/shares/:shareId')
  @HttpCode(200)
  sharesRevoke(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Param('shareId', new LooseUuidPipe()) shareId: string) { return this.shares.revoke(req.user!.sub, req.user!.email, id, shareId); }

  @Put(':id/private')
  savePrivate(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Body() body: PrivateMetaDto) {
    return this.portfolio.savePrivate(req.user!.sub, id, body);
  }

  @Patch(':id/status')
  changeStatus(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string, @Body() body: StatusDto) {
    return this.portfolio.changeStatus(req.user!.sub, req.user!.email, id, body.status);
  }

  @Post(':id/leave')
  @HttpCode(200)
  leave(@Req() req: Req_, @Param('id', new LooseUuidPipe()) id: string) {
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: [] as string[] };
    return this.portfolio.leave(actor, id, req.user!.tenantId);
  }
}
