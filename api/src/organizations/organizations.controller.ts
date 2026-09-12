import { Body, Controller, Get, Param, Patch, Req, UseGuards } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { UpdateOrganizationDto } from '../onboarding/dto';
import { OrganizationsService } from './organizations.service';

class UpdateRoleDto {
  @IsIn(['OWNER', 'ADMIN', 'ANALYST'])
  role!: 'OWNER' | 'ADMIN' | 'ANALYST';
}

@Controller('api/v1/organizations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get('me')
  getCurrent(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.organizationsService.getCurrent(this.tenantService.requireTenantId(req.user));
  }

  @Patch('me')
  @Roles('OWNER', 'ADMIN')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateOrganizationDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const organization = await this.organizationsService.update(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId });
    return organization;
  }

  @Get('members')
  listMembers(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.organizationsService.listMembers(this.tenantService.requireTenantId(req.user));
  }

  @Patch('members/:id/role')
  @Roles('OWNER')
  async updateMemberRole(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Param('id') id: string,
    @Body() body: UpdateRoleDto,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const member = await this.organizationsService.updateMemberRole(organizationId, id, body.role, req.user!.sub);
    await this.audit.record({
      organizationId,
      actorEmail: req.user!.email,
      action: 'MEMBER_ROLE_CHANGED',
      resourceType: 'user',
      resourceId: id,
      metadata: { role: body.role },
    });
    return member;
  }
}
