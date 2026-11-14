import { CanActivate, ConflictException, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';
import { DatabaseService } from '../db/database.service';
import { assertActiveSession } from './permissions.guard';
import { EXPECTED_TENANT_HEADER, TENANT_MISMATCH_MESSAGE, expectedTenantFrom, tenantMismatch } from './tenant-expectation';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly database: DatabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: any; activeSession?: unknown }>();
    const header = request.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }

    const token = header.slice(7);

    let payload: any;
    try {
      payload = await this.jwtService.verifyAsync(token);
      // An MFA challenge token (issued by AuthService.login() while a code is still owed) is
      // structurally a valid JWT signed with the same secret, but must never work as a real
      // session — checked here, once, centrally, rather than trusting every route individually to
      // reject it. The only routes that accept this token type use MfaSetupGuard instead.
      // Same for a course-file grant (training/course-file.service.ts): signed with the same key, valid only to open one file.
      if (payload.mfaPending || payload.fileGrant) {
        throw new UnauthorizedException();
      }
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }

    // The tab's tenant lock (auth/tenant-expectation.ts): a tab that still shows organisation A while another tab moved the session to B must
    // not act on B. Checked before any database work — nothing is read or written for a request that is about to be refused.
    if (tenantMismatch(expectedTenantFrom(request.headers[EXPECTED_TENANT_HEADER]), payload.tenantId)) {
      throw new ConflictException({ code: 'TENANT_MISMATCH', message: TENANT_MISMATCH_MESSAGE });
    }

    // Re-checked on every single authenticated request, not just permission-gated ones (see
    // assertActiveSession's own doc comment) — a JWT is valid for up to 7 days, so this is what makes a
    // deactivated account or a removal from an organization take effect on the very next request
    // instead of silently waiting out the token's remaining lifetime. A thrown ForbiddenException here
    // propagates as a real 403, the same status code PermissionsGuard already used for this condition.
    // `tenantId` may be null (e.g. a platform admin token with no organization in play) — assertActiveSession
    // skips the membership half of the check in that case and only verifies the account is still active.
    const session = await assertActiveSession(this.database, payload.sub, payload.tenantId ?? null, payload.iat);

    // The organisation's MFA policy holds for sessions ALREADY open too, not only at the next login: a member without MFA in an
    // organisation that requires it is sent back to sign in, where the enrollment flow starts (AuthService.login →
    // mfaSetupRequired). Without this, a 7-day token issued before the policy was switched on would keep working.
    if (session.organizationRequiresMfa && !session.mfaEnabled) {
      throw new UnauthorizedException({ code: 'MFA_SETUP_REQUIRED', message: 'Votre organisation exige la double authentification (MFA). Reconnectez-vous pour la configurer.' });
    }

    // Overwritten with the freshly-read value rather than left as the JWT's own (up to 7-day-old)
    // claim — every downstream reader of `request.user.isPlatformAdmin` (PermissionsGuard,
    // PlatformAdminGuard, and a couple of controllers with their own inline bypass) gets a
    // revocation-safe value for free, with no extra query (docs/audits/permissions-audit.md §C SEC-3).
    payload.isPlatformAdmin = session.isPlatformAdmin;
    // Same for the sign-in address: it can be corrected (UsersService.changeEmail) while a token is open, and it is what the
    // audit log records as the author — never the token's old copy.
    payload.email = session.email;

    request.user = payload;
    // The same request is about to go through PermissionsGuard, which needs exactly this (account, membership, grants): handed over
    // rather than read a second time. Per request, never cached across requests — a revocation still takes effect on the very next one.
    request.activeSession = session;
    return true;
  }
}
