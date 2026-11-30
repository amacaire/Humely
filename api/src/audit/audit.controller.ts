import { Controller, Get, Header, Query, Req, Res, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import type { Response } from 'express';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from './audit.service';
import { parseAuditFilters } from './audit-filters';

const toInt = (value?: string) => (value !== undefined && value !== '' && Number.isFinite(Number(value)) ? Number(value) : undefined);

/** Read side of AuditService — "who changed what, for whom, and when" (docs/audits/permissions-audit.md
 * §G, action #6). Gated by its own dedicated permission (`administration.audit.view`), not bundled into
 * an existing one: consulting the organization's full history of privileged changes is a distinct,
 * sensitive capability from making those changes, and an OWNER may want to grant it to someone (an
 * auditor, a compliance lead) without also handing out `administration.roles.manage` or
 * `.permissions.manage`. Always scoped to the caller's own organization — never accepts one from the
 * client, and the service itself never returns another tenant's rows or the platform-scope ones. */
@Controller('api/v1/audit-log')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
export class AuditController {
  constructor(
    private readonly audit: AuditService,
    private readonly tenantService: TenantService,
  ) {}

  @Get()
  @RequirePermissions('administration.audit.view')
  list(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('actor') actor?: string,
    @Query('actions') actions?: string,
    @Query('q') q?: string,
    @Query('qActions') qActions?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('automatic') automatic?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.audit.list(organizationId, { page: toInt(page), limit: toInt(limit), filters: parseAuditFilters({ actor, actions, q, qActions, from, to, automatic }) });
  }

  /** Entreprise only (`audit.export`). The export is itself recorded in the log it exports: who took a copy of the history, and when (and whether it was filtered). */
  @Get('export.csv')
  @RequireFeature('audit.export')
  @RequirePermissions('administration.audit.view')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Res({ passthrough: true }) res: Response,
    @Query('actor') actor?: string,
    @Query('actions') actions?: string,
    @Query('q') q?: string,
    @Query('qActions') qActions?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('automatic') automatic?: string,
  ) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // Same filters as the list, same reading: no parameter = the whole log (the former behaviour); with some = exactly what the screen shows.
    const { csv, rows, truncated, filtered } = await this.audit.exportCsv(organizationId, parseAuditFilters({ actor, actions, q, qActions, from, to, automatic }));
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'AUDIT_LOG_EXPORTED', resourceType: 'organization', resourceId: organizationId, metadata: { rows, truncated, filtered } });
    res.setHeader('Content-Disposition', `attachment; filename="journal-audit-${new Date().toISOString().slice(0, 10)}.csv"`);
    return csv;
  }
}
