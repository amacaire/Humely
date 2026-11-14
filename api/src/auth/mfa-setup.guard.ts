import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Request } from 'express';

/** Used only on POST /auth/mfa/setup and /auth/mfa/enable — deliberately accepts EITHER a normal
 * full session token OR an mfaSetupRequired challenge token (the one JwtAuthGuard rejects
 * everywhere else), because org-enforced MFA (organizations.requireMfa) must let a user configure
 * their authenticator app before they have a real session at all. Both call sites only need a
 * trustworthy `sub` — proving TOTP possession is what actually gates anything sensitive
 * (mfaEnable() itself verifies a code), not this guard. */
@Injectable()
export class MfaSetupGuard implements CanActivate {
  constructor(private readonly jwtService: JwtService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request & { user?: any }>();
    const header = request.headers.authorization;

    if (!header || !header.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing bearer token');
    }

    try {
      const payload = await this.jwtService.verifyAsync(header.slice(7));
      if (payload.fileGrant) throw new UnauthorizedException(); // a course-file grant is not a session of any kind
      request.user = payload;
      return true;
    } catch {
      throw new UnauthorizedException('Invalid or expired token');
    }
  }
}
