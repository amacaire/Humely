import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { isAdminSession } from './admin-session';

/** Gates the Humely-staff admin surface (system template/category management) — distinct from the
 * tenant-scoped OWNER/ADMIN/ANALYST roles, which never grant cross-organization access. Re-reads
 * `isPlatformAdmin` from the database on every call rather than trusting the JWT claim alone: this
 * is the single highest-privilege flag in the system (cross-tenant access to every organization),
 * so a revocation must take effect on the very next request, not after the token's remaining
 * 7-day lifetime (docs/audits/permissions-audit.md §C SEC-3). */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!request.user) throw new ForbiddenException("Réservé à l'équipe Humely.");

    // The console's own session only (POST /auth/admin/login, admin-session.ts): the everyday SaaS token of the very same
    // account — long-lived, stored by the SaaS origin — no longer opens this surface. Refused and audited like any other attempt.
    if (!isAdminSession(request.user)) {
      await this.audit.record({
        organizationId: request.user.tenantId ?? null,
        actorEmail: request.user.email,
        action: 'PLATFORM_ADMIN_SESSION_REQUIRED',
        resourceType: 'route',
        resourceId: `${context.getClass().name}.${context.getHandler().name}`.slice(0, 60),
      });
      throw new ForbiddenException('Connectez-vous à la console d’administration pour accéder à cette page.');
    }

    const [row] = await this.database.client.select({ isPlatformAdmin: users.isPlatformAdmin }).from(users).where(eq(users.id, request.user.sub));
    if (!row?.isPlatformAdmin) {
      // Reaching a cross-tenant, Humely-staff-only route without the flag is inherently a
      // privilege-escalation-relevant signal, regardless of intent — logged every time, unlike
      // routine permission denials (docs/audits/permissions-audit.md §C SEC-8). `organizationId` is
      // whichever tenant the caller's own token is scoped to (null for a token with none in play),
      // not a claim about the platform-admin surface itself, which has no single organization.
      await this.audit.record({
        organizationId: request.user.tenantId ?? null,
        actorEmail: request.user.email,
        action: 'PLATFORM_ADMIN_ACCESS_DENIED',
        resourceType: 'route',
        resourceId: `${context.getClass().name}.${context.getHandler().name}`.slice(0, 60),
      });
      throw new ForbiddenException("Réservé à l'équipe Humely.");
    }
    return true;
  }
}
