import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { loadScopedGroupIds } from '../employees/employee-scope';
import type { AuthenticatedUser } from '../tenant/tenant.service';

/**
 * Actions that act on the WHOLE organisation, whatever a member's groups: connecting, importing from, synchronising or disconnecting its directory
 * (Microsoft 365, Google Workspace — they add, restore and change people), e-mailing the Cyber League recap to everyone. A member whose access is
 * limited to some groups may hold the permission these routes ask for (ADMIN holds `organization.settings.manage` and `gamification.manage` by
 * default), so the permission alone let them act on people outside their groups (audits of 2026-12-11). These routes now also need access to the
 * whole organisation. Runs after JwtAuthGuard; the scope is re-read from the membership, never taken from the token.
 */
@Injectable()
export class WholeOrganizationGuard implements CanActivate {
  constructor(private readonly database: DatabaseService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>().user;
    if (!user?.tenantId) return true; // JwtAuthGuard / the controller already refuse a request without an organisation.
    if (user.isPlatformAdmin) return true;
    const scoped = await loadScopedGroupIds(this.database, user.sub, user.tenantId);
    if (scoped !== null) throw new ForbiddenException('Votre accès est limité à certains groupes : cette action concerne toute l’organisation et demande un accès à toute l’organisation.');
    return true;
  }
}
