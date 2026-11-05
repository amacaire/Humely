import { Body, Controller, ForbiddenException, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, assertActiveSession } from '../auth/permissions.guard';
import { DatabaseService } from '../db/database.service';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { BillingService } from './billing.service';
import { CreateCheckoutSessionDto } from './dto';

const MANAGE = 'organization.settings.manage';

/** Tenant-facing billing endpoints. Read (getStatus) is open to any authenticated member, same as the rest of /organizations/me.
 * Starting a checkout or opening the Stripe portal (where the subscription can be cancelled and the card changed) is the OWNER's
 * decision, like deleting the organisation: MANAGE is necessary but no longer enough — an ADMIN holds it by default. The role is
 * re-read from the database (never the token's claim, which can be days old). */
@Controller('api/v1/billing')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class BillingController {
  constructor(
    private readonly billing: BillingService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  private async assertOwner(req: Request & { user?: AuthenticatedUser }, organizationId: string) {
    const session = await assertActiveSession(this.database, req.user!.sub, organizationId);
    if (session.role !== 'OWNER') throw new ForbiddenException('L’abonnement et la facturation sont réservés au propriétaire de l’organisation.');
  }

  @Get('me')
  getStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.billing.getStatus(this.tenant.requireTenantId(req.user));
  }

  @Post('checkout')
  @RequirePermissions(MANAGE)
  async checkout(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateCheckoutSessionDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    const result = await this.billing.createCheckoutSession(organizationId, req.user!.email, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'BILLING_CHECKOUT_STARTED', resourceType: 'organization', resourceId: organizationId, metadata: { plan: body.plan, employees: body.employees, billing: body.billing } });
    return result;
  }

  @Post('portal')
  @RequirePermissions(MANAGE)
  async portal(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    return this.billing.createPortalSession(organizationId);
  }
}
