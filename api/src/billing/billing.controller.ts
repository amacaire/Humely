import { Body, Controller, ForbiddenException, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, assertActiveSession } from '../auth/permissions.guard';
import { DatabaseService } from '../db/database.service';
import { AnyMember, RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { BillingService } from './billing.service';
import { CancelSubscriptionDto, ChangeSubscriptionDto, CreateCheckoutSessionDto, QuoteQueryDto } from './dto';

const MANAGE = 'organization.settings.manage';

/** Tenant-facing billing endpoints. Reading (status, entitlements, seats, quote) is open to any authenticated member, same as the rest of /organizations/me.
 * Subscribing, changing the subscription, cancelling and opening the Stripe portal are the OWNER's decision, like deleting the organisation: MANAGE is
 * necessary but not enough — an ADMIN holds it by default. The role is re-read from the database (never the token's claim, which can be days old). */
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
  @RequirePermissions(MANAGE)
  getStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.billing.getStatus(this.tenant.requireTenantId(req.user));
  }

  /** What this organisation may use right now, and why: modules, features, trial, seat headroom, quotas. The interface reflects it; the server enforces it. */
  @Get('entitlements')
  @AnyMember('every member\'s menus, locks and banners follow what the offer includes; no price, invoice or card is in it')
  entitlements(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.billing.entitlementsView(this.tenant.requireTenantId(req.user));
  }

  @Get('quote')
  @RequirePermissions(MANAGE)
  quote(@Req() req: Request & { user?: AuthenticatedUser }, @Query() query: QuoteQueryDto) {
    return this.billing.quoteFor(this.tenant.requireTenantId(req.user), query);
  }

  @Get('seats')
  @RequirePermissions(MANAGE)
  seats(@Req() req: Request & { user?: AuthenticatedUser }, @Query('add') add?: string) {
    return this.billing.seatImpact(this.tenant.requireTenantId(req.user), Math.max(0, Math.min(10_000, Number(add) || 0)));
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

  @Post('subscription')
  @RequirePermissions(MANAGE)
  async change(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: ChangeSubscriptionDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    return this.billing.changeSubscription(organizationId, req.user!.email, body);
  }

  /** The owner drops the change that was waiting for the renewal: the current offer simply continues. */
  @Post('subscription/pending-change/cancel')
  @RequirePermissions(MANAGE)
  async cancelPending(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    return this.billing.cancelPendingChange(organizationId, req.user!.email);
  }

  @Post('subscription/cancel')
  @RequirePermissions(MANAGE)
  async cancel(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CancelSubscriptionDto) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    return this.billing.setCancelAtPeriodEnd(organizationId, req.user!.email, body.atPeriodEnd);
  }

  @Post('portal')
  @RequirePermissions(MANAGE)
  async portal(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenant.requireTenantId(req.user);
    await this.assertOwner(req, organizationId);
    return this.billing.createPortalSession(organizationId);
  }
}
