import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { AuthenticatedUser } from '../tenant/tenant.service';

/** Gates the Humely-staff admin surface (system template/category management) — distinct from the
 * tenant-scoped OWNER/ADMIN/ANALYST roles, which never grant cross-organization access. */
@Injectable()
export class PlatformAdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
    if (!request.user?.isPlatformAdmin) {
      throw new ForbiddenException("Réservé à l'équipe Humely.");
    }
    return true;
  }
}
