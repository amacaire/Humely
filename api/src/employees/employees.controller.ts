import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { GroupsService } from '../groups/groups.service';
import { ModulesService } from '../modules/modules.service';
import { EmployeeLearningService } from './employee-learning.service';
import { TRAINING_SEGMENTS, isSegmentId, type SegmentId } from './learning-sql';
import { loadScopedEmployeeIds, loadScopedGroupIds, resolveScopedEmployeeIds } from './employee-scope';
import { auditDetails } from './history/employee-history-rules';
import { BulkSetStatusDto, BulkEmployeeIdsDto, BulkUpdateGroupsDto, CreateEmployeeDto, ImportEmployeesDto, UpdateEmployeeDto } from './dto';
import { EmployeePortalService } from './employee-portal.service';
import { EmployeesService } from './employees.service';
import { QueryParamError, parseGroupFilter as parseGroup, parseIdList as parseIds, positiveInt } from './query-params';

/** The query-string checks of query-params.ts, answered as a 400. */
const asBadRequest = <A, R>(check: (value: A) => R) => (value: A): R => {
  try {
    return check(value);
  } catch (error) {
    if (error instanceof QueryParamError) throw new BadRequestException(error.message);
    throw error;
  }
};
const parseGroupFilter = asBadRequest(parseGroup);
const parseIdList = asBadRequest(parseIds);

@Controller('api/v1/employees')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly groupsService: GroupsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
    private readonly portal: EmployeePortalService,
    private readonly learning: EmployeeLearningService,
    private readonly modules: ModulesService,
  ) {}

  /** Training data reaches this module only for someone who may read training, in an organisation whose training module is on: `employees.view` alone never carries it. */
  private async mayReadTraining(userId: string, organizationId: string): Promise<boolean> {
    if (!(await loadEffectivePermissions(this.database, userId, organizationId)).includes('training.view')) return false;
    try {
      await this.modules.assertEnabled(organizationId, 'TRAINING', { write: false });
      return true;
    } catch {
      return false;
    }
  }

  /** The group scope of the reader's membership: their groups, and the people of those groups (both null = the whole organisation). */
  private async scopeOf(req: Request & { user?: AuthenticatedUser }, organizationId: string) {
    const scopedGroupIds = await loadScopedGroupIds(this.database, req.user!.sub, organizationId);
    return { scopedGroupIds, scopedIds: await resolveScopedEmployeeIds(this.database, scopedGroupIds) };
  }

  /** A segment query string → a segment (unknown values are ignored, a training segment without training access is a 403). */
  private async segmentFrom(raw: string | undefined, userId: string, organizationId: string): Promise<SegmentId | undefined> {
    if (!isSegmentId(raw)) return undefined;
    if ((TRAINING_SEGMENTS as readonly string[]).includes(raw) && !(await this.mayReadTraining(userId, organizationId))) throw new ForbiddenException('Vous n’avez pas accès aux informations de formation.');
    return raw;
  }

  @Get()
  @RequirePermissions('employees.view')
  async listEmployees(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('groupId') groupId?: string,
    @Query('sort') sort?: string,
    @Query('department') department?: string,
    @Query('segment') segment?: string,
    @Query('include') include?: string,
    @Query('ids') ids?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const isPaginated = page !== undefined || limit !== undefined;
    const parsedSegment = await this.segmentFrom(segment, req.user!.sub, organizationId);
    // The training column is opt-in (`include=learning`) and only for a reader of training; the sort by lateness is training data too.
    const wantsLearning = isPaginated && (include === 'learning' || sort === 'overdue');
    const mayLearn = wantsLearning ? await this.mayReadTraining(req.user!.sub, organizationId) : false;
    // An unreadable page or size falls back to the defaults (it used to answer a page « null »).
    const pageNumber = positiveInt(page, 1);
    const pageSize = positiveInt(limit, 25, 200);
    const result = await this.employeesService.list(organizationId, {
      search,
      status: parsedStatus,
      groupId: parseGroupFilter(groupId),
      department: department || undefined,
      segment: parsedSegment,
      // Optional list of people (comma-separated ids, 200 at most): names for a selection the screen only holds ids of. A malformed id is a 400.
      ids: parseIdList(ids)?.slice(0, 200),
      sort: (['recent', 'email', 'name_desc', 'department', 'status'] as const).find((v) => v === sort) ?? (sort === 'overdue' && mayLearn ? 'overdue' : 'name'),
      page: isPaginated ? pageNumber : undefined,
      limit: isPaginated ? pageSize : undefined,
      scopedIds,
      withLearning: mayLearn && include === 'learning',
    });

    if (!isPaginated) {
      // Historical shape, relied on by the campaign recipient picker and the org settings GDPR
      // tool: no query params in ⇒ every active employee out, unfiltered, unpaginated.
      return { data: result.items, meta: { page: 1, limit: result.items.length, total: result.total } };
    }
    return {
      items: result.items,
      total: result.total,
      page: pageNumber,
      pageSize,
      // Whether training columns are present at all (permission and module): the screen shows them, or says nothing, accordingly.
      learningAvailable: mayLearn,
    };
  }

  /** The work-queue counters (see EmployeesService.segmentCounts). Training counters are null for someone who may not read training. */
  @Get('segments')
  @RequirePermissions('employees.view')
  async segments(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('search') search?: string,
    @Query('groupId') groupId?: string,
    @Query('department') department?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const training = await this.mayReadTraining(req.user!.sub, organizationId);
    return { training, counts: await this.employeesService.segmentCounts(organizationId, { search, groupId: parseGroupFilter(groupId), department: department || undefined, scopedIds }, training) };
  }

  /** The departments in use, for the list's filter. */
  @Get('departments')
  @RequirePermissions('employees.view')
  async departments(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.employeesService.departments(organizationId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
  }

  @Get('stats')
  @RequirePermissions('employees.view')
  async getStats(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.employeesService.getStats(organizationId, scopedIds);
  }

  @Get('ids')
  @RequirePermissions('employees.view')
  async listIds(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('groupId') groupId?: string,
    @Query('department') department?: string,
    @Query('segment') segment?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const ids = await this.employeesService.listIds(organizationId, { search, status: parsedStatus, groupId: parseGroupFilter(groupId), department: department || undefined, segment: await this.segmentFrom(segment, req.user!.sub, organizationId), scopedIds });
    return { ids, total: ids.length };
  }

  @Get('export.csv')
  @RequirePermissions('employees.export')
  async exportCsv(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Res() res: Response,
    @Query('ids') ids?: string,
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('groupId') groupId?: string,
    @Query('department') department?: string,
    @Query('segment') segment?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const csv = await this.employeesService.exportCsv(organizationId, {
      ids: parseIdList(ids),
      search,
      status: parsedStatus,
      groupId: parseGroupFilter(groupId),
      department: department || undefined,
      segment: await this.segmentFrom(segment, req.user!.sub, organizationId),
      scopedIds,
      // Course figures join the export only for someone who may read training (employees.export alone never carries them).
      withLearning: await this.mayReadTraining(req.user!.sub, organizationId),
    });
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEES_EXPORTED_CSV', resourceType: 'employee' });
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="employes-${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(csv);
  }

  @Post('bulk/status')
  @RequirePermissions('employees.edit')
  async bulkSetStatus(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: BulkSetStatusDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.bulkSetStatus(organizationId, body.employeeIds, body.status, scopedIds, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_BULK_STATUS_UPDATED',
      resourceType: 'employee',
      // Who actually changed (ids, never names: the audit log outlives a GDPR erasure), not only how many were selected.
      metadata: { count: body.employeeIds.length, changed: result.changedIds.length, employeeIds: result.changedIds, status: { to: body.status } },
    });
    return { updated: result.updated };
  }

  @Post('bulk/groups')
  @RequirePermissions('employees.edit')
  async bulkUpdateGroups(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: BulkUpdateGroupsDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const groupIds = [...(body.addGroupIds ?? []), ...(body.removeGroupIds ?? [])];
    if (groupIds.length > 0) {
      await this.groupsService.assertOwnership(organizationId, groupIds);
    }
    const result = await this.employeesService.bulkUpdateGroups(organizationId, body.employeeIds, body.addGroupIds ?? [], body.removeGroupIds ?? [], scopedIds, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_BULK_GROUPS_UPDATED',
      resourceType: 'employee',
      metadata: { count: body.employeeIds.length, changed: result.changedIds.length, employeeIds: result.changedIds, addGroupIds: body.addGroupIds, removeGroupIds: body.removeGroupIds, groupsAdded: result.groupsAdded, groupsRemoved: result.groupsRemoved },
    });
    return { updated: result.updated };
  }

  /** Archived (deleted) people back into the list, in one go. Same permission as adding someone: it puts them back in campaigns. */
  @Post('bulk/restore')
  @RequirePermissions('employees.create')
  async bulkRestore(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: BulkEmployeeIdsDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.restore(organizationId, body.employeeIds, scopedIds, req.user!.email);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_BULK_RESTORED', resourceType: 'employee', metadata: { count: result.restored, employeeIds: result.restoredIds, wereInactive: result.wereInactive, status: { to: 'ACTIVE' } } });
    return { restored: result.restored };
  }

  @Post(':id/restore')
  @RequirePermissions('employees.create')
  async restoreEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.restore(organizationId, [id], scopedIds, req.user!.email);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_RESTORED', resourceType: 'employee', resourceId: id, metadata: { status: { to: 'ACTIVE' }, wasInactive: result.wereInactive > 0 } });
    return { restored: result.restored };
  }

  @Post('bulk/delete')
  @RequirePermissions('employees.delete')
  async bulkDelete(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: BulkEmployeeIdsDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.bulkSoftDelete(organizationId, body.employeeIds, scopedIds, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_BULK_DELETED',
      resourceType: 'employee',
      metadata: { count: body.employeeIds.length, employeeIds: result.deletedIds, wereActive: result.wereActive, archived: true },
    });
    return { deleted: result.deleted };
  }

  @Post()
  @RequirePermissions('employees.create')
  async createEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmployeeDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    const access = await this.scopeOf(req, organizationId);
    const employee = await this.employeesService.create({ organizationId, ...body, actorEmail: req.user!.email, ...access });
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      // Adding the address of a deleted person restores them (EmployeesService.create): say so in the log.
      action: employee.restored ? 'EMPLOYEE_RESTORED' : 'EMPLOYEE_CREATED',
      resourceType: 'employee',
      resourceId: employee.id,
      // Fields filled in (names only — values are in the person's history), and the groups given, by name.
      metadata: { fields: (['firstName', 'lastName', 'email', 'department'] as const).filter((f) => Boolean(body[f])), groups: employee.groups.map((g) => g.name), status: { to: employee.status } },
    });
    return employee;
  }

  @Post('import')
  @RequirePermissions('employees.create')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async importEmployees(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: ImportEmployeesDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // A member limited to some groups imports for their groups: a line naming someone outside them is skipped, a new person lands in one of
    // their groups or the line is refused (import-plan.ts, OUT_OF_SCOPE / NO_GROUP_IN_SCOPE).
    const job = await this.employeesService.importCsv(organizationId, req.user!.sub, body.csv, req.user!.email, { expectedInvitations: body.expectedInvitations, access: await this.scopeOf(req, organizationId) });
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_IMPORTED',
      resourceType: 'import_job',
      resourceId: job.id,
      metadata: { successCount: job.successCount, failureCount: job.failureCount, ...job.breakdown },
    });
    const { breakdown: _breakdown, ...publicJob } = job;
    void _breakdown;
    return publicJob;
  }

  /** What importing this file would do — nothing is written and nobody is e-mailed. Same permission as the import itself. */
  @Post('import/preview')
  @HttpCode(200)
  @RequirePermissions('employees.create')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  async previewImport(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: ImportEmployeesDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.employeesService.previewImport(organizationId, body.csv, await this.scopeOf(req, organizationId));
  }

  /** Where a new person added by this reader must land: their groups when their access is limited to some (the add dialog preselects them). */
  @Get('placement')
  @RequirePermissions('employees.create')
  async placement(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.employeesService.placement(organizationId, (await this.scopeOf(req, organizationId)).scopedGroupIds);
  }

  /** The mandatory courses every new (or restored) person is handed — shown where people are added, so the e-mail is never a surprise. */
  @Get('arrival-courses')
  @RequirePermissions('employees.create')
  arrivalCourses(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.employeesService.arrivalCourses(this.tenantService.requireTenantId(req.user));
  }

  @Get('import/:jobId')
  @RequirePermissions('employees.view')
  getImportJob(@Req() req: Request & { user?: AuthenticatedUser }, @Param('jobId', ParseUUIDPipe) jobId: string) {
    return this.employeesService.getImportJob(this.tenantService.requireTenantId(req.user), jobId);
  }

  @Get(':id')
  @RequirePermissions('employees.view')
  async getEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.employeesService.get(organizationId, id, scopedIds);
  }

  @Get(':id/history')
  @RequirePermissions('employees.view')
  async getEmployeeHistory(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    // Holding `employees.view` does not give a person's simulation outcomes (who clicked what) nor their course results: those keep the
    // permission of the module they come from, exactly as in the campaign and training reports. What is withheld is said, not faked as empty.
    const effective = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const access = { campaigns: effective.includes('campaigns.results.view'), trainings: effective.includes('training.view') };
    return { ...(await this.employeesService.getHistory(organizationId, id, scopedIds, access)), access };
  }

  /** The Formations tab: every Studio course of the person with its dates, deadline, origin and invitation state. Needs `training.view` on top of `employees.view`. */
  @Get(':id/trainings')
  @RequirePermissions('employees.view', 'training.view')
  async employeeTrainings(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (!(await this.mayReadTraining(req.user!.sub, organizationId))) throw new ForbiddenException('Le module Formation n’est pas disponible pour votre organisation.');
    // The directory entry first: unknown, archived, other organisation or outside the member's groups are all the same 404.
    await this.employeesService.get(organizationId, id, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    return this.learning.trainingsOf(organizationId, id);
  }

  /** What changed on this person, when and by whom (fiche, import, Microsoft Entra, automatic groups) — newest first. */
  @Get(':id/events')
  @RequirePermissions('employees.view')
  async employeeEvents(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string, @Query('offset') offset?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsed = Number(offset);
    return this.employeesService.listHistory(organizationId, id, scopedIds, Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
  }

  @Patch(':id')
  @RequirePermissions('employees.edit')
  async updateEmployee(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateEmployeeDto,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    const { employee, changes } = await this.employeesService.update(organizationId, id, body, scopedIds, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_UPDATED',
      resourceType: 'employee',
      resourceId: id,
      // What really changed: status and groups with before/after, personal fields by name only (see auditDetails).
      metadata: auditDetails(changes),
    });
    return employee;
  }

  @Delete(':id')
  @RequirePermissions('employees.delete')
  async deleteEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.softDelete(organizationId, id, scopedIds, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_DELETED',
      resourceType: 'employee',
      resourceId: id,
      metadata: { ...auditDetails(result.changes), archived: true },
    });
    return { id: result.id, deleted: result.deleted };
  }

  @Get(':id/export')
  @RequirePermissions('employees.export')
  async exportEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    // Same rule as the history tab: simulation results and course results keep the permission of their own module.
    const effective = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const include = { campaigns: effective.includes('campaigns.results.view'), trainings: effective.includes('training.view') };
    const data = await this.employeesService.exportData(organizationId, id, scopedIds, include);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_EXPORTED', resourceType: 'employee', resourceId: id, metadata: { withheld: data.withheld } });
    return data;
  }

  /** Removes an unsuitable photo without having to ask the person. */
  @Delete(':id/avatar')
  @RequirePermissions('employees.edit')
  async removeEmployeeAvatar(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.employeesService.get(organizationId, id, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    const result = await this.portal.clearAvatar(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_AVATAR_REMOVED', resourceType: 'employee', resourceId: id });
    return result;
  }

  /** Cuts every "Mon espace" link of this person, when one has leaked. They can ask for a new one with their own address. */
  @Post(':id/portal-links/revoke')
  @HttpCode(200)
  @RequirePermissions('employees.edit')
  async revokeEmployeePortalLinks(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.employeesService.get(organizationId, id, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    const result = await this.portal.revokeAllLinks(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_PORTAL_LINKS_REVOKED', resourceType: 'employee', resourceId: id, metadata: { count: result.revoked } });
    return result;
  }

  @Post(':id/erase')
  @RequirePermissions('employees.delete')
  async eraseEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.eraseData(organizationId, id, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_ERASED', resourceType: 'employee', resourceId: id });
    return result;
  }
}
