import { Controller, Get, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import type { Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { loadEffectivePermissions, PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { DatabaseService } from '../db/database.service';
import { loadScopedEmployeeIds } from '../employees/employee-scope';
import { OrganizationsService } from '../organizations/organizations.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { LooseUuidPipe } from './loose-uuid.pipe';
import { RISK_PERIODS, RiskQueryService, type EmployeeListFilters, type RiskPeriodKey } from './risk-query.service';
import { LearningService } from '../learning/learning.service';
import { RiskQueueService } from './risk-queue.service';
import { RiskRecommendationService } from './risk-recommendation.service';
import { RiskInsightsService } from './risk-insights.service';
import { RiskExportPdfService } from './risk-export-pdf.service';
import { buildRiskExportCsv, type RiskExportOverview } from './risk-export';
import { EntitlementsService } from '../commercial/entitlements.service';
import { toLiteOverview, toLiteTrend } from './overview-lite';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { individualAccessOf, type IndividualAccess } from './individual-access';

type Req = Request & { user?: AuthenticatedUser };

const parsePeriod = (value?: string): RiskPeriodKey => ((value ?? '') in RISK_PERIODS ? (value as RiskPeriodKey) : '90d');
const toInt = (value?: string) => (value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined);
const SORTS = ['priority', 'score', 'name', 'lastAssessment'] as const;

/**
 * Human Risk API. The organisation ALWAYS comes from the authenticated session (TenantService) —
 * no endpoint accepts an organizationId, and none accepts a score: scores are only ever computed by the backend.
 */
@Controller('api/v1/risk')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard, FeatureGuard)
@RequireModule('RISK')
export class RiskController {
  constructor(
    private readonly query: RiskQueryService,
    private readonly queue: RiskQueueService,
    private readonly recommendations: RiskRecommendationService,
    private readonly tenantService: TenantService,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly learning: LearningService,
    private readonly insights: RiskInsightsService,
    private readonly organizations: OrganizationsService,
    private readonly exportPdf: RiskExportPdfService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private async canSeeIndividuals(req: Req, organizationId: string) {
    if (req.user!.isPlatformAdmin) return true;
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return permissions.includes('risk.individual.view');
  }

  /** The individual permission AND the group scope of the membership: what this reader may learn about named people (individual-access.ts). */
  private async individualAccess(req: Req, organizationId: string): Promise<IndividualAccess> {
    const isPlatformAdmin = Boolean(req.user!.isPlatformAdmin);
    const permissions = isPlatformAdmin ? [] : await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return individualAccessOf({ hasIndividualPermission: permissions.includes('risk.individual.view'), isPlatformAdmin, scopedIds: await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId) });
  }

  @Get()
  @RequirePermissions('risk.view')
  async summary(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const overview = await this.query.getOverview(organizationId, { period: '90d', canSeeIndividuals: false });
    return { state: overview.state, hero: overview.hero, model: overview.model, calculatedAt: overview.calculatedAt, executiveSummary: overview.executiveSummary, minGroupSize: overview.minGroupSize };
  }

  @Get('overview')
  @RequirePermissions('risk.view')
  async overview(@Req() req: Req, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // Without `risk.detail` (Essentiel) the organisation gets the global score and its trend only; looking at one group is part of the detail.
    const detail = await this.entitlements.can(organizationId, 'risk.detail', { write: false });
    if (!detail && groupId) await this.entitlements.assertFeature(organizationId, 'risk.detail', { write: false });
    const overview = await this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: detail && (await this.canSeeIndividuals(req, organizationId)) });
    if (!detail) return toLiteOverview(overview);
    // Post-phishing learning KPIs (counts only). Kept beside — never inside — the risk score.
    return { ...overview, learning: await this.learning.summarize(organizationId) };
  }

  @Get('trend')
  @RequirePermissions('risk.view')
  async trend(@Req() req: Req, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const detail = await this.entitlements.can(organizationId, 'risk.detail', { write: false });
    if (!detail && groupId) await this.entitlements.assertFeature(organizationId, 'risk.detail', { write: false });
    const o = await this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: false });
    if (!detail) return toLiteTrend({ period: o.period, series: o.series, markers: o.markers, hero: o.hero });
    return { period: o.period, series: o.series, markers: o.markers, hero: o.hero };
  }

  @Get('distribution')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async distribution(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { distribution: o.distribution, state: o.state };
  }

  @Get('factors')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async factors(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { topRiskDrivers: o.topRiskDrivers, positiveSignals: o.positiveSignals };
  }

  @Get('dimensions')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async dimensions(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { dimensions: o.dimensions };
  }

  @Get('recommendations')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async listRecommendations(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const rows = await this.recommendations.listAllOpen(organizationId);
    return rows.map((r) => ({ id: r.id, groupId: r.groupId, scope: r.scope, ruleCode: r.ruleCode, title: r.title, description: r.description, reason: r.reason, priority: r.priority, action: r.action, expectedOutcome: r.expectedOutcome, createdAt: r.createdAt }));
  }

  /** Priority actions grouped by finding: how many people, how urgent, what to do. Aggregates only unless the viewer may see individuals. */
  @Get('action-center')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async actionCenter(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // A member limited to some groups keeps « Voir les personnes » (their list is scoped), but not exact small counts about the whole organisation.
    const access = await this.individualAccess(req, organizationId);
    return this.insights.actionCenter(organizationId, access.canSeeIndividuals, access.exactCounts);
  }

  @Post('recommendations/:id/dismiss')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.manage')
  async dismiss(@Req() req: Req, @Param('id', LooseUuidPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.recommendations.dismiss(organizationId, id, req.user!.sub);
    // The action centre and the dashboard are cached for five minutes: without this, the finding that was just set aside would stay on screen.
    await this.insights.invalidate(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_RECOMMENDATION_DISMISSED', resourceType: 'risk_recommendation', resourceId: id });
    return result;
  }

  @Get('employees')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.individual.view')
  async employees(
    @Req() req: Req,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('level') level?: string,
    @Query('trend') trend?: string,
    @Query('groupId', new LooseUuidPipe(true)) groupId?: string,
    @Query('dimension') dimension?: string,
    @Query('behavior') behavior?: string,
    @Query('support') support?: string,
    @Query('reliability') reliability?: string,
    @Query('sort') sort?: string,
    @Query('rule') rule?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const filters: EmployeeListFilters = {
      page: toInt(page),
      limit: toInt(limit),
      search,
      level: ['VERY_LOW', 'LOW', 'MODERATE', 'HIGH', 'VERY_HIGH', 'UNMEASURED'].includes(level ?? '') ? level : undefined,
      trend: ['IMPROVING', 'STABLE', 'DETERIORATING', 'INSUFFICIENT_DATA'].includes(trend ?? '') ? trend : undefined,
      groupId,
      dimension,
      behavior,
      support,
      reliability: reliability === 'LOW' ? 'LOW' : undefined,
      sort: (SORTS as readonly string[]).includes(sort ?? '') ? (sort as EmployeeListFilters['sort']) : undefined,
    };
    // An Action Center item resolved to its people on the server; an unknown code simply matches nobody.
    if (rule !== undefined) filters.ids = /^[A-Z_]{3,60}$/.test(rule) ? await this.insights.employeeIdsFor(organizationId, rule) : [];
    filters.scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.query.listEmployees(organizationId, filters);
    // Opening the people list is a consultation of named scores: it is recorded, whatever the filters. The record holds who, when, what scope and how many results —
    // never a name, a score or the text of a search (only that one was typed).
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'RISK_INDIVIDUAL_LIST_VIEWED',
      resourceType: 'risk_individual_list',
      metadata: { resultCount: result.items.length, total: result.total, page: result.page, filters: { level, trend, support, reliability: filters.reliability, behavior, groupId, rule, search: Boolean(search) }, scoped: filters.scopedIds !== null },
    });
    // A member limited to some groups reads THEIR people; the figures of the dashboards stay those of the whole organisation (protected by the threshold).
    // The screen says so, from this flag.
    return { ...result, limitedToGroups: filters.scopedIds !== null };
  }

  /** Consulting a named risk profile is auditable on its own, independently of any later export or
   * mutation — a behavioural score tied to one person's identity, see docs/audits/risque-humain-audit.md
   * §15.5. Logged only on a successful read: a lookup that 404s (wrong id, wrong organization) never
   * reaches this line, so it is never recorded as having been "viewed". */
  @Get('employees/:employeeId')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.individual.view')
  async employee(@Req() req: Req, @Param('employeeId', LooseUuidPipe) employeeId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.query.getEmployee(organizationId, employeeId, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_INDIVIDUAL_SCORE_VIEWED', resourceType: 'employee', resourceId: employeeId });
    return result;
  }

  @Get('groups')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  groups(@Req() req: Req) {
    return this.query.listGroups(this.tenantService.requireTenantId(req.user));
  }

  /** The maturity of each group over time (groups that may be shown today only; no count, no name). Declared before `groups/:groupId` so « history » is never read as an id. */
  @Get('groups/history')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  groupsHistory(@Req() req: Req, @Query('period') period?: string) {
    return this.query.getGroupsHistory(this.tenantService.requireTenantId(req.user), parsePeriod(period));
  }

  @Get('groups/:groupId')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async group(@Req() req: Req, @Param('groupId', LooseUuidPipe) groupId: string, @Query('period') period?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.query.getGroup(organizationId, groupId, parsePeriod(period), await this.canSeeIndividuals(req, organizationId));
  }

  @Get('model')
  @RequirePermissions('risk.view')
  model(@Req() req: Req) {
    return this.query.model(this.tenantService.requireTenantId(req.user));
  }

  /**
   * « Rapport direction »: the aggregate view, nothing else. Built from the very same payloads the screens use — `canSeeIndividuals` is false for EVERYBODY here, so
   * a suppressed organisation or group, a count that would single people out, a person's name or score can never reach a report, whatever the reader may see on screen.
   * Gated by `risk.view` (never `risk.individual.view`: there is no individual data to protect behind it). Every export is recorded.
   */
  private async reportPayload(organizationId: string, period: RiskPeriodKey, groupId?: string): Promise<RiskExportOverview> {
    const overview = (groupId ? await this.query.getGroup(organizationId, groupId, period, false) : await this.query.getOverview(organizationId, { period, canSeeIndividuals: false })) as Record<string, unknown> & { group?: { name: string } };
    const center = groupId ? null : await this.insights.actionCenter(organizationId, false);
    return {
      ...(overview as unknown as RiskExportOverview),
      groupName: overview.group?.name ?? null,
      actions: (center?.items ?? []).slice(0, 3).map((item) => ({
        title: item.title,
        reason: item.reason,
        expectedOutcome: item.expectedOutcome,
        howToKnow: item.howToKnow,
        affectedText: item.affected === null ? null : `${item.affected} personne${item.affected > 1 ? 's' : ''}`,
      })),
      effects: center?.effects ?? null,
    };
  }

  @Get('export.csv')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async exportCsv(@Req() req: Req, @Res() res: Response, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const report = await this.reportPayload(organizationId, parsePeriod(period), groupId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_REPORT_EXPORTED', resourceType: 'risk_report', metadata: { format: 'csv', period: parsePeriod(period), groupId: groupId ?? null } });
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="rapport-direction${groupId ? '-groupe' : ''}.csv"`);
    res.send(buildRiskExportCsv(report));
  }

  @Get('export.pdf')
  @RequireFeature('risk.detail')
  @RequirePermissions('risk.view')
  async exportPdfReport(@Req() req: Req, @Res() res: Response, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const [report, organization] = await Promise.all([this.reportPayload(organizationId, parsePeriod(period), groupId), this.organizations.getCurrent(organizationId)]);
    const pdf = await this.exportPdf.generate(report, organization.name);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_REPORT_EXPORTED', resourceType: 'risk_report', metadata: { format: 'pdf', period: parsePeriod(period), groupId: groupId ?? null } });
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="${this.exportPdf.fileName(report, organization.name)}"`);
    res.send(pdf);
  }

  @Post('recalculate')
  @RequirePermissions('risk.manage')
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  async recalculate(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_RECALCULATION_REQUESTED', resourceType: 'organization', resourceId: organizationId });
    const queued = await this.queue.requestManual(organizationId, req.user!.email);
    return { accepted: true, mode: queued.mode };
  }
}
