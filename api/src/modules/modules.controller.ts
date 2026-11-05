import { Body, Controller, Get, Param, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { IsBoolean, IsIn } from 'class-validator';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { PRODUCT_MODULES, type ProductModule } from './product-modules';
import { ModulesService } from './modules.service';

class SetModuleLockDto {
  @IsIn(PRODUCT_MODULES)
  module!: ProductModule;

  @IsBoolean()
  locked!: boolean;
}

/** What the caller's own organization has locked — read by the navigation to show locked products. */
@Controller('api/v1/modules')
@UseGuards(JwtAuthGuard)
export class OrganizationModulesController {
  constructor(private readonly modules: ModulesService, private readonly tenant: TenantService) {}

  @Get()
  async mine(@Req() req: Request & { user?: AuthenticatedUser }) {
    return { locked: await this.modules.lockedFor(this.tenant.requireTenantId(req.user)) };
  }
}

/** Humely's own switch: which products a given organization may use. Not reachable from the tenant. */
@Controller('api/v1/admin/organizations')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminOrganizationModulesController {
  constructor(private readonly modules: ModulesService, private readonly audit: AuditService) {}

  @Get()
  list() {
    return this.modules.listOrganizations();
  }

  @Put(':id/modules')
  async setLock(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') organizationId: string, @Body() body: SetModuleLockDto) {
    const locked = await this.modules.setLocked(organizationId, body.module, body.locked, req.user!.sub);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: body.locked ? 'MODULE_LOCKED' : 'MODULE_UNLOCKED', resourceType: 'organization', resourceId: organizationId, metadata: { module: body.module } });
    return { locked };
  }
}
