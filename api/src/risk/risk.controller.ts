import { Body, Controller, Get, Param, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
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
import { SimulateDto } from './risk.dto';

type Req = Request & { user?: AuthenticatedUser };

const parsePeriod = (value?: string): RiskPeriodKey => ((value ?? '') in RISK_PERIODS ? (value as RiskPeriodKey) : '90d');
const toInt = (value?: string) => (value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined);
const SORTS = ['priority', 'score', 'name', 'lastAssessment'] as const;

/**
 * Human Risk API. The organisation ALWAYS comes from the authenticated session (TenantService) —
 * no endpoint accepts an organizationId, and none accepts a score: scores are only ever computed by the backend.
 */
@Controller('api/v1/risk')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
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
  ) {}

  private async canSeeIndividuals(req: Req, organizationId: string) {
    if (req.user!.isPlatformAdmin) return true;
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return permissions.includes('risk.individual.view');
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
    const overview = await this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: await this.canSeeIndividuals(req, organizationId) });
    // Post-phishing learning KPIs (counts only). Kept beside — never inside — the risk score.
    return { ...overview, learning: await this.learning.summarize(organizationId) };
  }

  @Get('trend')
  @RequirePermissions('risk.view')
  async trend(@Req() req: Req, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: false });
    return { period: o.period, series: o.series, markers: o.markers, hero: o.hero };
  }

  @Get('distribution')
  @RequirePermissions('risk.view')
  async distribution(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { distribution: o.distribution, state: o.state };
  }

  @Get('factors')
  @RequirePermissions('risk.view')
  async factors(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { topRiskDrivers: o.topRiskDrivers, positiveSignals: o.positiveSignals };
  }

  @Get('dimensions')
  @RequirePermissions('risk.view')
  async dimensions(@Req() req: Req, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const o = await this.query.getOverview(organizationId, { period: '90d', groupId, canSeeIndividuals: false });
    return { dimensions: o.dimensions };
  }

  @Get('recommendations')
  @RequirePermissions('risk.view')
  async listRecommendations(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const rows = await this.recommendations.listAllOpen(organizationId);
    return rows.map((r) => ({ id: r.id, groupId: r.groupId, scope: r.scope, ruleCode: r.ruleCode, title: r.title, description: r.description, reason: r.reason, priority: r.priority, action: r.action, expectedOutcome: r.expectedOutcome, createdAt: r.createdAt }));
  }

  /** Priority actions grouped by finding: how many people, how urgent, what to do. Aggregates only unless the viewer may see individuals. */
  @Get('action-center')
  @RequirePermissions('risk.view')
  async actionCenter(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.insights.actionCenter(organizationId, await this.canSeeIndividuals(req, organizationId));
  }

  @Get('simulator')
  @RequirePermissions('risk.view')
  simulatorOptions(@Req() req: Req) {
    return this.insights.simulatorOptions(this.tenantService.requireTenantId(req.user));
  }

  /** "What if": an estimate of the model on modified data, computed here from the organisation's own data — nothing comes from the client. */
  @Post('simulate')
  @RequirePermissions('risk.view')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  simulate(@Req() req: Req, @Body() body: SimulateDto) {
    return this.insights.simulate(this.tenantService.requireTenantId(req.user), body);
  }

  @Post('recommendations/:id/dismiss')
  @RequirePermissions('risk.manage')
  async dismiss(@Req() req: Req, @Param('id', LooseUuidPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.recommendations.dismiss(organizationId, id, req.user!.sub);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_RECOMMENDATION_DISMISSED', resourceType: 'risk_recommendation', resourceId: id });
    return result;
  }

  @Get('employees')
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
      sort: (SORTS as readonly string[]).includes(sort ?? '') ? (sort as EmployeeListFilters['sort']) : undefined,
    };
    // An Action Center item resolved to its people on the server; an unknown code simply matches nobody.
    if (rule !== undefined) filters.ids = /^[A-Z_]{3,60}$/.test(rule) ? await this.insights.employeeIdsFor(organizationId, rule) : [];
    filters.scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.query.listEmployees(organizationId, filters);
  }

  /** Consulting a named risk profile is auditable on its own, independently of any later export or
   * mutation — a behavioural score tied to one person's identity, see docs/audits/risque-humain-audit.md
   * §15.5. Logged only on a successful read: a lookup that 404s (wrong id, wrong organization) never
   * reaches this line, so it is never recorded as having been "viewed". */
  @Get('employees/:employeeId')
  @RequirePermissions('risk.individual.view')
  async employee(@Req() req: Req, @Param('employeeId', LooseUuidPipe) employeeId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.query.getEmployee(organizationId, employeeId, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'RISK_INDIVIDUAL_SCORE_VIEWED', resourceType: 'employee', resourceId: employeeId });
    return result;
  }

  @Get('groups')
  @RequirePermissions('risk.view')
  groups(@Req() req: Req) {
    return this.query.listGroups(this.tenantService.requireTenantId(req.user));
  }

  @Get('groups/:groupId')
  @RequirePermissions('risk.view')
  async group(@Req() req: Req, @Param('groupId', LooseUuidPipe) groupId: string, @Query('period') period?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.query.getGroup(organizationId, groupId, parsePeriod(period), await this.canSeeIndividuals(req, organizationId));
  }

  @Get('interventions')
  @RequirePermissions('risk.view')
  async interventions(@Req() req: Req) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.query.listInterventions(organizationId, await this.canSeeIndividuals(req, organizationId));
  }

  @Get('model')
  @RequirePermissions('risk.view')
  model(@Req() req: Req) {
    return this.query.model(this.tenantService.requireTenantId(req.user));
  }

  /** Exactly the aggregate dashboard — same `getOverview` call, same `canSeeIndividuals: false` the
   * dashboard itself uses for its own trend/distribution/factors/dimensions routes — so a suppressed
   * group or a confidentiality-gated field can never appear here just because the export took a
   * different code path than the screen it mirrors. Gated by `risk.view` only: this never includes a
   * named employee, so `risk.individual.view` is never required or checked. */
  @Get('export.csv')
  @RequirePermissions('risk.view')
  async exportCsv(@Req() req: Req, @Res() res: Response, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const overview = (await this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: false })) as RiskExportOverview;
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="risque-humain${groupId ? '-groupe' : ''}.csv"`);
    res.send(buildRiskExportCsv(overview));
  }

  @Get('export.pdf')
  @RequirePermissions('risk.view')
  async exportPdfReport(@Req() req: Req, @Res() res: Response, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const [overview, organization] = await Promise.all([
      this.query.getOverview(organizationId, { period: parsePeriod(period), groupId, canSeeIndividuals: false }),
      this.organizations.getCurrent(organizationId),
    ]);
    const pdf = await this.exportPdf.generate(overview as RiskExportOverview, organization.name);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="risque-humain${groupId ? '-groupe' : ''}.pdf"`);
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
