import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { GroupsService } from '../groups/groups.service';
import { loadScopedEmployeeIds } from './employee-scope';
import { auditDetails } from './history/employee-history-rules';
import { BulkSetStatusDto, BulkEmployeeIdsDto, BulkUpdateGroupsDto, CreateEmployeeDto, ImportEmployeesDto, UpdateEmployeeDto } from './dto';
import { EmployeePortalService } from './employee-portal.service';
import { EmployeesService } from './employees.service';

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
  ) {}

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
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const isPaginated = page !== undefined || limit !== undefined;
    const result = await this.employeesService.list(organizationId, {
      search,
      status: parsedStatus,
      groupId: groupId || undefined,
      sort: sort === 'recent' || sort === 'email' ? sort : 'name',
      page: page !== undefined ? Number(page) : undefined,
      limit: limit !== undefined ? Number(limit) : undefined,
      scopedIds,
    });

    if (!isPaginated) {
      // Historical shape, relied on by the campaign recipient picker and the org settings GDPR
      // tool: no query params in ⇒ every active employee out, unfiltered, unpaginated.
      return { data: result.items, meta: { page: 1, limit: result.items.length, total: result.total } };
    }
    return {
      items: result.items,
      total: result.total,
      page: Math.max(1, Number(page ?? 1)),
      pageSize: Math.min(200, Math.max(1, Number(limit ?? 25))),
    };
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
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const ids = await this.employeesService.listIds(organizationId, { search, status: parsedStatus, groupId: groupId || undefined, scopedIds });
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
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsedStatus = status === 'ACTIVE' || status === 'INACTIVE' || status === 'ARCHIVED' ? status : undefined;
    const csv = await this.employeesService.exportCsv(organizationId, {
      ids: ids ? ids.split(',').filter(Boolean) : undefined,
      search,
      status: parsedStatus,
      groupId: groupId || undefined,
      scopedIds,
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
    const employee = await this.employeesService.create({ organizationId, ...body, actorEmail: req.user!.email });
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
    const job = await this.employeesService.importCsv(organizationId, req.user!.sub, body.csv, req.user!.email);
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

  @Get('import/:jobId')
  @RequirePermissions('employees.view')
  getImportJob(@Req() req: Request & { user?: AuthenticatedUser }, @Param('jobId') jobId: string) {
    return this.employeesService.getImportJob(this.tenantService.requireTenantId(req.user), jobId);
  }

  @Get(':id')
  @RequirePermissions('employees.view')
  async getEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.employeesService.get(organizationId, id, scopedIds);
  }

  @Get(':id/history')
  @RequirePermissions('employees.view')
  async getEmployeeHistory(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.employeesService.getHistory(organizationId, id, scopedIds);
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
    @Param('id') id: string,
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
  async deleteEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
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
  async exportEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const data = await this.employeesService.exportData(organizationId, id, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_EXPORTED', resourceType: 'employee', resourceId: id });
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
  async eraseEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.employeesService.eraseData(organizationId, id, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_ERASED', resourceType: 'employee', resourceId: id });
    return result;
  }
}
