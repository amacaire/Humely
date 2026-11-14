import { CanActivate, ExecutionContext, ForbiddenException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { isSessionRevoked } from './session-revocation';
import { Reflector } from '@nestjs/core';
import { and, eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers, organizations, users } from '../db/schema';
import { effectivePermissions, ALL_PERMISSION_KEYS, type Role } from './permissions';
import { decidePermissionAccess } from './permissions-guard-rules';
import { PERMISSIONS_KEY, PERMISSION_EXEMPT_KEY } from './require-permissions.decorator';
import type { AuthenticatedUser } from '../tenant/tenant.service';

/** Enforces @RequirePermissions() by re-reading the user's active status (from `users`) and role +
 * grants/revokes (from `organization_members`, scoped to the JWT's current organization — a
 * multi-org/reseller account can hold a different role AND different custom permissions per
 * organization) on every request — deliberately never from the JWT, which is signed once at
 * login/switch and can live for days. A permission or role change, an account deactivation, or
 * being removed from this particular organization must all take effect on the caller's very next
 * request, not after their token expires or they log back in. */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    const exemption = this.reflector.getAllAndOverride<unknown>(PERMISSION_EXEMPT_KEY, [context.getHandler(), context.getClass()]);

    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; activeSession?: Awaited<ReturnType<typeof assertActiveSession>> }>();
    const authUser = request.user;
    if (!authUser) throw new UnauthorizedException();

    // Cross-tenant Humely staff bypass the org-scoped permission model entirely — unrelated axis.
    // Re-read from the database on every call, never trusted from the JWT claim alone: this is the
    // single highest-privilege flag in the system (cross-tenant access to every organization), so a
    // revocation must take effect on the caller's very next request, not after the token's
    // remaining 7-day lifetime (docs/audits/permissions-audit.md §C SEC-3).
    // JwtAuthGuard (always first) already read it for this very request: reused, not queried again (2 queries saved on every call).
    const session = request.activeSession ?? await assertActiveSession(this.database, authUser.sub, authUser.tenantId);
    const decision = decidePermissionAccess(required, session, Boolean(exemption));
    if (decision.allowed) return true;

    // A route nobody declared a right for: refused, and said loudly — it is a bug to fix (route-authorization.spec.ts catches it before it ships).
    if (decision.undeclared) {
      this.logger.error(`Route without a declared permission refused: ${context.getClass().name}.${context.getHandler().name} — add @RequirePermissions(...), @AnyMember(...) or @AuthorizedInHandler(...)`);
      throw new ForbiddenException('Vous n’avez pas les droits nécessaires.');
    }

    // Only the sensitive `administration.*` family is logged here — a routine denial on an
    // ordinary business permission (e.g. campaigns.create) is expected RBAC friction, not a
    // privilege-escalation signal worth keeping forever (docs/audits/permissions-audit.md §C SEC-8).
    if (decision.shouldLogDenial) {
      await this.audit.record({
        organizationId: authUser.tenantId ?? null,
        actorEmail: authUser.email,
        action: 'SENSITIVE_PERMISSION_DENIED',
        resourceType: 'route',
        resourceId: `${context.getClass().name}.${context.getHandler().name}`.slice(0, 60),
        metadata: { missing: decision.missing },
      });
    }
    throw new ForbiddenException('Vous n’avez pas les droits nécessaires.');
  }
}

/**
 * The two checks every authenticated request must pass, independently of whether it requires any
 * specific permission: the account itself hasn't been deactivated, and — when `organizationId` is given
 * — membership in it is still active. This is the single place both of those are checked: JwtAuthGuard
 * calls it on EVERY authenticated request (so a deactivation or removal takes effect on the very next
 * request even on a route with no @RequirePermissions at all, e.g. `me`, `notifications`, `modules`), and
 * loadEffectivePermissions below reuses it as its own first step rather than re-querying `users` itself.
 * `organizationId` is optional because a bare session-validity check (JwtAuthGuard, before any tenant is
 * necessarily known) doesn't always have one to check against. `role` is null unless `organizationId` was
 * given and a membership was found for it. `isPlatformAdmin` is read fresh here too (not from the
 * JWT) for the same reason: it's the single highest-privilege flag in the system, so every caller —
 * JwtAuthGuard, PermissionsGuard, loadEffectivePermissions — gets an up-to-date value for free.
 */
export async function assertActiveSession(database: DatabaseService, userId: string, organizationId?: string | null, issuedAtSeconds?: number): Promise<{ grants: string[]; revokes: string[]; role: Role | null; isPlatformAdmin: boolean; customRolePermissions?: string[]; mfaEnabled: boolean; organizationRequiresMfa: boolean; email: string }> {
  const [userRow] = await database.client
    .select({ isActive: users.isActive, isPlatformAdmin: users.isPlatformAdmin, mfaEnabled: users.mfaEnabled, email: users.email, sessionsValidAfter: users.sessionsValidAfter })
    .from(users)
    .where(eq(users.id, userId));
  if (!userRow || !userRow.isActive) {
    throw new ForbiddenException('Ce compte est désactivé.');
  }
  // `issuedAtSeconds` (the token's `iat`, given by JwtAuthGuard): a session opened before the address was corrected or the
  // password reset is over — 401, so the app sends the person back to sign in.
  if (isSessionRevoked(issuedAtSeconds, userRow.sessionsValidAfter)) {
    throw new UnauthorizedException({ code: 'SESSION_REVOKED', message: 'Votre session a pris fin (adresse de connexion ou mot de passe modifié). Reconnectez-vous.' });
  }

  let role: Role | null = null;
  let grants: string[] = [];
  let revokes: string[] = [];
  let customRolePermissions: string[] | undefined;
  let organizationRequiresMfa = false;
  if (organizationId) {
    // Grants/revokes come from THIS membership row, not a global users column — a multi-org
    // account can hold different custom permissions in each organization it belongs to
    // (docs/audits/permissions-audit.md §J action #13). The custom role, if any, is joined live
    // (never denormalized) so an edit to its definition takes effect on the holder's very next
    // request too, same discipline as every other permission source here (§J action #16).
    const [membership] = await database.client
      .select({
        role: organizationMembers.role,
        grants: organizationMembers.permissionGrants,
        revokes: organizationMembers.permissionRevokes,
        customRoleId: organizationMembers.customRoleId,
        customRolePermissions: customRoles.permissions,
        // Read with the membership (same query): the organisation's MFA policy, enforced on every request by JwtAuthGuard.
        requireMfa: organizations.requireMfa,
      })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (!membership) {
      throw new ForbiddenException('Vous n’êtes plus membre de cette organisation.');
    }
    role = membership.role as Role;
    grants = membership.grants as string[];
    revokes = membership.revokes as string[];
    if (membership.customRoleId) customRolePermissions = membership.customRolePermissions as string[];
    organizationRequiresMfa = membership.requireMfa;
  }

  return { grants, revokes, role, isPlatformAdmin: userRow.isPlatformAdmin, customRolePermissions, mfaEnabled: userRow.mfaEnabled, organizationRequiresMfa, email: userRow.email };
}

/** Small helper for services/controllers that need a user's full effective permission set for a
 * given organization outside the guard (e.g. to return it alongside a profile, or to conditionally
 * gate a sub-action). Role comes from that organization's membership row — never `users.role`
 * directly, which only reflects the user's home organization and would be wrong for a multi-org
 * account acting in a different one. Throws the same "account deactivated" / "not a member of this
 * organization" errors the guard itself would, so callers get identical behavior. */
export async function loadEffectivePermissions(database: DatabaseService, userId: string, organizationId: string): Promise<string[]> {
  const { grants, revokes, role, customRolePermissions } = await assertActiveSession(database, userId, organizationId);
  return effectivePermissions(role!, grants, revokes, customRolePermissions);
}

export { ALL_PERMISSION_KEYS };
