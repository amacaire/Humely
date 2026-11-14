import { Body, Controller, Get, Delete, HttpCode, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { RequirePermissions, AnyMember } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { UsersService } from './users.service';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { AcceptInvitationDto, CreateInvitationsDto, UpdateUserDto, SetDistributorAccessDto, SetMultiTenantAccessDto, ChangeUserEmailDto } from './dto';
import { InvitationsService } from './invitations.service';

@Controller('api/v1/users')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly invitations: InvitationsService,
    private readonly tenantService: TenantService,
    private readonly database: DatabaseService,
  ) {}

  /** Who is acting, with their permissions read afresh (never the JWT's). */
  private async actorOf(req: Request & { user?: AuthenticatedUser }, organizationId: string) {
    return { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
  }

  /** No permission gate: every authenticated user needs this to render a create/edit form. */
  @Get('permission-catalog')
  @AnyMember('the static list of permission names the roles editor displays; it holds no data of the organisation')
  getCatalog() {
    return this.usersService.getPermissionCatalog();
  }

  @Get()
  @RequirePermissions('users.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }, @Query('limit') limit?: string, @Query('offset') offset?: string, @Query('search') search?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // No paging parameter: the plain list (unchanged for every existing screen). Any of them: one page and the total.
    if (limit === undefined && offset === undefined && search === undefined) return this.usersService.list(organizationId);
    const toNumber = (value?: string) => (value !== undefined && /^\d{1,6}$/.test(value) ? Number(value) : undefined);
    return this.usersService.list(organizationId, { limit: toNumber(limit), offset: toNumber(offset), search: search?.slice(0, 100) });
  }

  // Invitations — declared BEFORE the `:id` routes so "invitations" is never read as a member id.

  @Get('invitations')
  @RequirePermissions('users.view')
  listInvitations(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.invitations.list(this.tenantService.requireTenantId(req.user));
  }

  /** Adding people is inviting them: one or several addresses, one access level, an e-mail with a one-time link (no password is ever typed here). */
  @Post('invitations')
  @RequirePermissions('users.create')
  async invite(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateInvitationsDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.invitations.invite(organizationId, await this.actorOf(req, organizationId), body);
  }

  @Post('invitations/:id/resend')
  @HttpCode(200)
  @RequirePermissions('users.create')
  async resendInvitation(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.invitations.resend(organizationId, await this.actorOf(req, organizationId), id);
  }

  @Delete('invitations/:id')
  @HttpCode(200)
  @RequirePermissions('users.create')
  async revokeInvitation(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.invitations.revoke(organizationId, await this.actorOf(req, organizationId), id);
  }

  @Get(':id')
  @RequirePermissions('users.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.usersService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Patch(':id')
  @RequirePermissions('users.edit')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: UpdateUserDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
    return this.usersService.update(organizationId, actor, id, body);
  }

  /** Corrects a member's sign-in address (UsersService.changeEmail): the actor re-types their own password. */
  @Patch(':id/email')
  @RequirePermissions('users.edit')
  async changeEmail(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: ChangeUserEmailDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const actor = { sub: req.user!.sub, email: req.user!.email, role: req.user!.role, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organizationId) };
    return this.usersService.changeEmail(organizationId, actor, id, body);
  }

  /** Takes the member out of THIS organisation (their membership only — see UsersService.remove). */
  @Delete(':id')
  @RequirePermissions('users.delete')
  async remove(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.usersService.remove(organizationId, await this.actorOf(req, organizationId), id);
  }
}

/** Platform-only: grants/revokes the multi-tenant/reseller entitlement (users.canCreateOrganizations).
 * Never settable by a tenant OWNER — only Humely staff decide who's on that offer. Kept minimal and
 * single-purpose rather than a general cross-tenant user-management surface, matching how narrowly
 * scoped the other Admin*Controllers are (AdminScenariosController, etc.). */
@Controller('api/v1/admin/users')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminUsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  findByEmail(@Query('email') email: string) {
    return this.usersService.adminFindByEmail(email);
  }

  /** Declared before the `:id` routes. The accounts on the reseller offer, optionally filtered. */
  @Get('resellers')
  listResellers(@Query('search') search?: string) {
    return this.usersService.adminListResellers(search);
  }

  @Get(':id/organizations')
  organizationsOf(@Param('id', new LooseUuidPipe()) id: string) {
    return this.usersService.adminOrganizationsOf(id);
  }

  @Get(':id/multi-tenant-history')
  history(@Param('id', new LooseUuidPipe()) id: string) {
    return this.usersService.adminResellerHistory(id);
  }

  /** The distributor status (sees the AGGREGATE counters of resellers who accept the link): like the reseller offer, only the platform grants it. */
  @Patch(':id/distributor-access')
  async setDistributorAccess(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: SetDistributorAccessDto) {
    const updated = await this.usersService.adminSetCanDistribute(id, body.canDistribute);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: body.canDistribute ? 'DISTRIBUTOR_ACCESS_GRANTED' : 'DISTRIBUTOR_ACCESS_REVOKED', resourceType: 'user', resourceId: id });
    return updated;
  }

  @Patch(':id/multi-tenant-access')
  async setMultiTenantAccess(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: SetMultiTenantAccessDto) {
    const updated = await this.usersService.adminSetCanCreateOrganizations(id, body.canCreateOrganizations);
    await this.audit.record({
      organizationId: null,
      actorEmail: req.user!.email,
      action: body.canCreateOrganizations ? 'MULTI_TENANT_ACCESS_GRANTED' : 'MULTI_TENANT_ACCESS_REVOKED',
      resourceType: 'user',
      resourceId: id,
    });
    return updated;
  }
}

/**
 * The two public calls behind the e-mail link — no session, the link is the secret (a 32-byte random token, only its hash stored).
 * Throttled hard: accepting an existing account's invitation needs its password, which must not be guessable through this door.
 */
@Controller('api/v1/public/invitations')
export class PublicInvitationsController {
  constructor(private readonly invitations: InvitationsService) {}

  @Get(':token')
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  preview(@Param('token') token: string) {
    return this.invitations.preview(token);
  }

  @Post(':token/accept')
  @HttpCode(200)
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  accept(@Param('token') token: string, @Body() body: AcceptInvitationDto) {
    return this.invitations.accept(token, body);
  }
}
