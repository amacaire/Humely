import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { GroupsService } from '../groups/groups.service';
import { CreateEmployeeDto, ImportEmployeesDto, UpdateEmployeeDto } from './dto';
import { EmployeesService } from './employees.service';

@Controller('api/v1/employees')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly groupsService: GroupsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  async listEmployees(@Req() req: Request & { user?: AuthenticatedUser }, @Query('page') page = '1', @Query('limit') limit = '50') {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const data = await this.employeesService.list(organizationId);
    return {
      data,
      meta: {
        page: Number(page),
        limit: Number(limit),
        total: data.length,
      },
    };
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async createEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmployeeDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    const employee = await this.employeesService.create({ organizationId, ...body });
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_CREATED',
      resourceType: 'employee',
      resourceId: employee.id,
    });
    return employee;
  }

  @Post('import')
  @Roles('OWNER', 'ADMIN')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async importEmployees(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: ImportEmployeesDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const job = await this.employeesService.importCsv(organizationId, req.user!.sub, body.csv);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_IMPORTED',
      resourceType: 'import_job',
      resourceId: job.id,
      metadata: { successCount: job.successCount, failureCount: job.failureCount },
    });
    return job;
  }

  @Get('import/:jobId')
  getImportJob(@Req() req: Request & { user?: AuthenticatedUser }, @Param('jobId') jobId: string) {
    return this.employeesService.getImportJob(this.tenantService.requireTenantId(req.user), jobId);
  }

  @Get(':id')
  getEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.employeesService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Get(':id/history')
  getEmployeeHistory(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.employeesService.getHistory(this.tenantService.requireTenantId(req.user), id);
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  async updateEmployee(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Param('id') id: string,
    @Body() body: UpdateEmployeeDto,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.groupIds?.length) {
      await this.groupsService.assertOwnership(organizationId, body.groupIds);
    }
    const employee = await this.employeesService.update(organizationId, id, body);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_UPDATED',
      resourceType: 'employee',
      resourceId: id,
    });
    return employee;
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async deleteEmployee(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.employeesService.softDelete(organizationId, id);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'EMPLOYEE_DELETED',
      resourceType: 'employee',
      resourceId: id,
    });
    return result;
  }

  @Get(':id/export')
  @Roles('OWNER', 'ADMIN')
  async exportEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const data = await this.employeesService.exportData(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_EXPORTED', resourceType: 'employee', resourceId: id });
    return data;
  }

  @Post(':id/erase')
  @Roles('OWNER', 'ADMIN')
  async eraseEmployeeData(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.employeesService.eraseData(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMPLOYEE_DATA_ERASED', resourceType: 'employee', resourceId: id });
    return result;
  }
}
