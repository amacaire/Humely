import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService } from '../tenant/tenant.service';
import { EmployeesService } from './employees.service';

@Controller('api/v1/employees')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmployeesController {
  constructor(
    private readonly employeesService: EmployeesService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  async listEmployees(@Req() req: Request & { user?: any }, @Query('page') page = '1', @Query('limit') limit = '50') {
    const organizationId = this.tenantService.getCurrentTenantId(req.user?.tenantId);
    const data = await this.employeesService.listPersisted(organizationId);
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
  @Roles('admin', 'security_manager')
  createEmployee(@Req() req: Request & { user?: any }, @Body() body: { email: string; firstName: string; lastName: string; groupIds?: string[] }) {
    return this.employeesService.createPersisted({
      organizationId: this.tenantService.getCurrentTenantId(req.user?.tenantId),
      email: body.email,
      firstName: body.firstName,
      lastName: body.lastName,
      groupIds: body.groupIds ?? [],
    });
  }

  @Get(':id')
  getEmployee(@Param('id') id: string) {
    return {
      id,
      email: 'alice@example.com',
      firstName: 'Alice',
      lastName: 'Martin',
      status: 'ACTIVE',
    };
  }

  @Patch(':id')
  updateEmployee(@Param('id') id: string, @Body() body: Record<string, unknown>) {
    return {
      id,
      ...body,
      status: 'ACTIVE',
    };
  }

  @Delete(':id')
  deleteEmployee(@Param('id') id: string) {
    return { id, deleted: true };
  }
}
