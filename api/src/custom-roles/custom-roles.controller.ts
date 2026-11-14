import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { DatabaseService } from '../db/database.service';
import { CustomRolesService } from './custom-roles.service';
import { CreateCustomRoleDto, UpdateCustomRoleDto } from './dto';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';

@Controller('api/v1/custom-roles')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
export class CustomRolesController {
  constructor(
    private readonly customRolesService: CustomRolesService,
    private readonly tenantService: TenantService,
    private readonly database: DatabaseService,
  ) {}

  // Listing is kept to the low bar of `users.view` — anyone who can see the users list needs to
  // see which named roles exist to understand someone's access; the authority to actually define
  // or assign one is checked separately, at write time, bounded by the actor's own scope.
  @Get()
  @RequirePermissions('users.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.customRolesService.list(this.tenantService.requireTenantId(req.user));
  }

  @Post()
  @RequireFeature('roles.custom')
  @RequirePermissions('administration.permissions.manage')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateCustomRoleDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
    return this.customRolesService.create(organizationId, actor, body);
  }

  @Patch(':id')
  @RequireFeature('roles.custom')
  @RequirePermissions('administration.permissions.manage')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: UpdateCustomRoleDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
    return this.customRolesService.update(organizationId, actor, id, body);
  }

  @Delete(':id')
  @RequireFeature('roles.custom')
  @RequirePermissions('administration.permissions.manage')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
    return this.customRolesService.delete(organizationId, actor, id);
  }
}
