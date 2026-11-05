import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateDepartmentGroupsDto, CreateGroupDto, RenameGroupDto } from './dto';
import { GroupsService } from './groups.service';

@Controller('api/v1/groups')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class GroupsController {
  constructor(
    private readonly groupsService: GroupsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('groups.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.groupsService.list(this.tenantService.requireTenantId(req.user));
  }

  @Post()
  @RequirePermissions('groups.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateGroupDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const group = await this.groupsService.create(organizationId, body.name, body.employeeIds, body.departmentRule, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'GROUP_CREATED',
      resourceType: 'group',
      resourceId: group.id,
      metadata: { members: group.memberCount, ...(group.departmentRule ? { automatic: true } : {}) },
    });
    return group;
  }

  /** The departments found on people, with their automatic group if any — to offer "one group per department". */
  @Get('departments')
  @RequirePermissions('groups.view')
  departments(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.groupsService.departments(this.tenantService.requireTenantId(req.user));
  }

  /** Creates one automatic group per department given, in one step. */
  @Post('from-departments')
  @RequirePermissions('groups.create')
  async createFromDepartments(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateDepartmentGroupsDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.groupsService.createFromDepartments(organizationId, body.departments, req.user!.email);
    for (const group of result.created) {
      await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'GROUP_CREATED', resourceType: 'group', resourceId: group.id, metadata: { members: group.memberCount, automatic: true } });
    }
    return result;
  }

  @Patch(':id')
  @RequirePermissions('groups.edit')
  async rename(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: RenameGroupDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const group = await this.groupsService.rename(organizationId, id, body.name);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'GROUP_RENAMED', resourceType: 'group', resourceId: id });
    return group;
  }

  @Delete(':id')
  @RequirePermissions('groups.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.groupsService.delete(organizationId, id, req.user!.email);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'GROUP_DELETED',
      resourceType: 'group',
      resourceId: id,
    });
    return result;
  }
}
