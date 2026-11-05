import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from './audit.service';

const toInt = (value?: string) => (value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined);

/** Read side of AuditService — "who changed what, for whom, and when" (docs/audits/permissions-audit.md
 * §G, action #6). Gated by its own dedicated permission (`administration.audit.view`), not bundled into
 * an existing one: consulting the organization's full history of privileged changes is a distinct,
 * sensitive capability from making those changes, and an OWNER may want to grant it to someone (an
 * auditor, a compliance lead) without also handing out `administration.roles.manage` or
 * `.permissions.manage`. Always scoped to the caller's own organization — never accepts one from the
 * client, and the service itself never returns another tenant's rows or the platform-scope ones. */
@Controller('api/v1/audit-log')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  @RequirePermissions('administration.audit.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }, @Query('page') page?: string, @Query('limit') limit?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.audit.list(organizationId, { page: toInt(page), limit: toInt(limit) });
  }
}
