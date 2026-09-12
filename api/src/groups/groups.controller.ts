import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateGroupDto } from './dto';
import { GroupsService } from './groups.service';

@Controller('api/v1/groups')
@UseGuards(JwtAuthGuard, RolesGuard)
export class GroupsController {
  constructor(
    private readonly groupsService: GroupsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.groupsService.list(this.tenantService.requireTenantId(req.user));
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateGroupDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const group = await this.groupsService.create(organizationId, body.name);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'GROUP_CREATED',
      resourceType: 'group',
      resourceId: group.id,
    });
    return group;
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.groupsService.delete(organizationId, id);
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
