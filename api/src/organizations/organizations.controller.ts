import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Patch, Post, Put, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { users } from '../db/schema';
import { loadScopedEmployeeIds } from '../employees/employee-scope';
import { deletionNameMatches } from './deletion-confirmation';
import { SecurityAlertsService } from './security-alerts.service';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, assertActiveSession, loadEffectivePermissions } from '../auth/permissions.guard';
import { InvitationsService } from '../users/invitations.service';
import { BrandService } from '../portfolio/brand.service';
import { PartnerWebhooksService } from '../partner/partner-webhooks.service';
import { AnyMember, AuthorizedInHandler, RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { CreateOrganizationDto, RequestDeletionDto, SecurityPolicyDto, SetLogoDto, UpdateOrganizationDto } from './dto';
import { OrganizationsService } from './organizations.service';
import { OrganizationDeletionService } from './organization-deletion.service';
import { OrganizationExportService } from './organization-export.service';

/** Member listing and role management now live in UsersController (/api/v1/users), which also
 * covers custom permissions — this controller keeps only organization-wide settings, plus the
 * multi-org (reseller) endpoints below (listing/creating organizations the caller belongs to). */
@Controller('api/v1/organizations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OrganizationsController {
  constructor(
    private readonly organizationsService: OrganizationsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly deletion: OrganizationDeletionService,
    private readonly exportService: OrganizationExportService,
    private readonly database: DatabaseService,
    private readonly alerts: SecurityAlertsService,
    private readonly invitations: InvitationsService,
    private readonly brand: BrandService,
    private readonly webhooks: PartnerWebhooksService,
  ) {}

  /** Every member reads the organisation's PROFILE (organizationsService.toProfile) — never the whole row: billing ids, other
   * modules' settings and the raw logo stay server-side (the logo is a cacheable URL). */
  @Get('me')
  @AnyMember('the organisation\'s name, logo and status: shown to every member in the header')
  getCurrent(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.organizationsService.getProfile(this.tenantService.requireTenantId(req.user));
  }

  /** Colleagues' profile photos (OrganizationsService.memberAvatars): any member, like the names they go with. */
  @Get('me/member-avatars')
  @AnyMember('colleagues\' photos, like the names they go with')
  memberAvatars(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.organizationsService.memberAvatars(this.tenantService.requireTenantId(req.user));
  }

  @Patch('me')
  @RequirePermissions('organization.settings.manage')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateOrganizationDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const { organization, changes } = await this.organizationsService.update(organizationId, body);
    // What changed, from → to: who moved the time zone (and so the cut of every report) can be found again.
    if (Object.keys(changes).length > 0) {
      await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { changes } });
    }
    return this.organizationsService.toProfile(organization);
  }

  /**
   * The organisation-wide MFA policy — a security decision, not an identity setting: OWNER only (re-read from the database,
   * never the JWT's role claim, same rule as the deletion request), its own audit action with from → to.
   */
  @Put('me/security-policy')
  @RequirePermissions('organization.settings.manage')
  async setSecurityPolicy(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SecurityPolicyDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const session = await assertActiveSession(this.database, req.user!.sub, organizationId);
    if (session.role !== 'OWNER') throw new ForbiddenException('Seul un propriétaire peut modifier la politique de sécurité de l’organisation.');
    const { organization, changed, from } = await this.organizationsService.setSecurityPolicy(organizationId, body.requireMfa);
    if (changed) {
      await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'MFA_POLICY_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { from, to: body.requireMfa } });
      // The other owners learn it at once (in the app and by e-mail): switching enforcement OFF is exactly what an attacker would do.
      await this.alerts.alert(organizationId, {
        audience: 'OWNERS', exceptUserId: req.user!.sub, type: 'SECURITY_POLICY_CHANGED', actorEmail: req.user!.email, link: '/settings/organization/security',
        title: body.requireMfa ? 'Double authentification rendue obligatoire' : 'Double authentification n’est plus obligatoire',
        lines: [body.requireMfa ? 'Chaque membre sans double authentification devra la configurer avant de continuer.' : 'Les membres peuvent de nouveau se connecter sans double authentification.'],
      });
    }
    return this.organizationsService.toProfile(organization);
  }

  /** Only members allowed to change organisation settings can set the logo; every member of the organisation sees it (GET me / mine). */
  @Put('me/logo')
  @RequirePermissions('organization.settings.manage')
  async setLogo(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SetLogoDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.organizationsService.setLogo(organizationId, body.dataUrl);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'ORGANIZATION_LOGO_CHANGED', resourceType: 'organization', resourceId: organizationId, metadata: { bytes: result.bytes } });
    return { logoUrl: result.logoUrl };
  }

  @Delete('me/logo')
  @HttpCode(200)
  @RequirePermissions('organization.settings.manage')
  async clearLogo(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.organizationsService.clearLogo(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'ORGANIZATION_LOGO_REMOVED', resourceType: 'organization', resourceId: organizationId });
    return result;
  }

  /** No @RequirePermissions here on purpose — permissions are organization-scoped and this route
   * spans every organization the caller belongs to, which isn't a fit for that per-tenant model.
   * Any authenticated account can call it; it only ever returns organizations it's an ACTIVE
   * member of. */
  @Get('mine')
  @AnyMember('the organisations of the caller\'s own account, read by user id')
  listMine(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.organizationsService.listMine(req.user!.sub);
  }

  /** Multi-org (reseller) account creating an additional organization it will own. Gated inside
   * the service on users.canCreateOrganizations, re-read fresh from the database — not a tenant
   * RBAC permission (there is no tenant yet at the point this is called), and not something an
   * OWNER can grant themselves: only a Humely platform admin sets that flag (AdminUsersController). */
  @Post()
  @AuthorizedInHandler('gated in the service on users.canCreateOrganizations, re-read from the database')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateOrganizationDto) {
    // The model is checked BEFORE anything is created: a model the caller does not own or administer is a 404, and nothing exists afterwards.
    const template = body.templateOrganizationId ? await this.organizationsService.loadTemplate(req.user!.sub, body.templateOrganizationId) : null;
    // A new client wears the cabinet's brand by default when the account chose one (and it is still theirs to present).
    const organization = await this.organizationsService.create(req.user!.sub, { name: body.name, country: body.country, timezone: body.timezone, template: template?.patch, brandOrganizationId: await this.brand.defaultFor(req.user!.sub) });
    await this.audit.record({
      organizationId: organization.id,
      actorEmail: req.user!.email,
      action: 'ORGANIZATION_CREATED',
      resourceType: 'organization',
      resourceId: organization.id,
      metadata: { createdByExistingUserId: req.user!.sub, ...(template ? { createdFromModel: body.templateOrganizationId, applied: template.applied } : {}) },
    });
    // The client's own owner, invited the usual way. The organisation exists whatever happens to the e-mail: its fate is reported, never thrown.
    let ownerInvitation: { email: string; status: string } | null = null;
    if (body.ownerEmail) {
      try {
        const actor = { sub: req.user!.sub, email: req.user!.email, role: 'OWNER' as const, permissions: await loadEffectivePermissions(this.database, req.user!.sub, organization.id) };
        const { results } = await this.invitations.invite(organization.id, actor, { emails: [body.ownerEmail], role: 'OWNER' });
        ownerInvitation = { email: body.ownerEmail, status: results[0]?.status ?? 'NOT_SENT' };
      } catch {
        ownerInvitation = { email: body.ownerEmail, status: 'NOT_SENT' };
      }
    }
    await this.webhooks.emit(req.user!.sub, 'organization.created', { organizationId: organization.id, name: organization.name, ownerInvitation });
    return { ...this.organizationsService.toProfile(organization), templateApplied: template?.applied ?? [], ownerInvitation };
  }

  /** Whose identity this organisation's employees are shown (a cabinet's white label, set by the reseller) — and the client's own way to take it off. */
  @Get('me/brand')
  @RequirePermissions('organization.settings.manage')
  clientBrand(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.brand.clientBrand(this.tenantService.requireTenantId(req.user));
  }

  @Delete('me/brand')
  @RequirePermissions('organization.settings.manage')
  clientBrandRemove(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.brand.clientRemove(this.tenantService.requireTenantId(req.user), req.user!.email);
  }

  /** The self-service "export my data" half of the right to portability/erasure — read-only, no grace
   * period needed, so it's available to the same permission as the other organization-settings actions
   * rather than restricted to OWNER like the deletion endpoints below. */
  /** Every employee and member of the organisation leaves in this file: it needs the employee-export permission too (a
   * revoked `employees.export` is never bypassed here), an access to the WHOLE organisation (a manager limited to some
   * groups would otherwise export everybody else), and it is recorded in the audit log. */
  @Get('me/export')
  @RequirePermissions('organization.settings.manage', 'employees.export')
  async export(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scoped = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    if (scoped !== null) throw new ForbiddenException('L’export complet est réservé aux membres qui ont accès à toute l’organisation.');
    const data = await this.exportService.exportOrganization(organizationId);
    await this.audit.record({
      organizationId, actorEmail: req.user!.email, action: 'ORGANIZATION_EXPORTED', resourceType: 'organization', resourceId: organizationId,
      metadata: { members: data.members.length, employees: data.employees.length, campaigns: data.campaigns.length, trainingAssignments: data.trainingAssignments.length },
    });
    return data;
  }

  @Get('me/deletion-request')
  @RequirePermissions('organization.settings.manage')
  getDeletionStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.deletion.getStatus(this.tenantService.requireTenantId(req.user));
  }

  /** OWNER only, deliberately not the broader `organization.settings.manage` permission an ADMIN could
   * also hold — the same reasoning permissions.ts already applies to `administration.*`: a decision this
   * size stays with the role actually accountable for the organization's existence, not something
   * delegable via a custom grant. Checked against a fresh database read (assertActiveSession), never
   * `req.user!.role` — that's the JWT's own claim from login/switch time, signed for up to 7 days, so a
   * since-demoted ex-OWNER must lose this power on their very next request, not keep it until their
   * token expires (docs/audits/permissions-audit.md §C SEC-4). */
  @Post('me/deletion-request')
  @AuthorizedInHandler('owner only, with the organisation name and the account password, checked in the handler')
  async requestDeletion(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: RequestDeletionDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const session = await assertActiveSession(this.database, req.user!.sub, organizationId);
    if (session.role !== 'OWNER') throw new ForbiddenException('Seul le propriétaire peut demander la suppression de l’organisation.');
    // Strong confirmation: the organisation's exact name, and the account's own password (a session left open is not enough).
    const organization = await this.organizationsService.getCurrent(organizationId);
    if (!deletionNameMatches(body.confirmName, organization.name)) throw new BadRequestException('Le nom saisi ne correspond pas au nom de l’organisation.');
    const [account] = await this.database.client.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, req.user!.sub));
    if (!account || !(await bcrypt.compare(body.password, account.passwordHash))) throw new UnauthorizedException('Mot de passe incorrect.');
    return this.deletion.requestDeletion(organizationId, req.user!.sub, req.user!.email);
  }

  @Delete('me/deletion-request')
  @HttpCode(200)
  @AuthorizedInHandler('owner only, checked in the handler')
  async cancelDeletion(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const session = await assertActiveSession(this.database, req.user!.sub, organizationId);
    if (session.role !== 'OWNER') throw new ForbiddenException('Seul le propriétaire peut annuler la demande de suppression.');
    await this.deletion.cancelDeletion(organizationId, req.user!.email);
    return { ok: true };
  }
}
