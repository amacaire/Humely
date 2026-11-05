import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import type { Request } from 'express';
import { bearerKey } from './partner-keys';
import { PartnerKeysService, type PartnerPrincipal } from './partner-keys.service';

export type PartnerRequest = Request & { partner?: PartnerPrincipal };

/** `Authorization: Bearer hk_live_…`. One answer for every way a key can be unusable (absent, malformed, unknown, revoked, expired, account no longer a reseller). */
@Injectable()
export class PartnerApiGuard implements CanActivate {
  constructor(private readonly keys: PartnerKeysService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<PartnerRequest>();
    const key = bearerKey(req.headers.authorization);
    const principal = key ? await this.keys.resolve(key) : null;
    if (!principal) throw new UnauthorizedException({ code: 'INVALID_API_KEY', message: 'Clé d’API absente ou invalide.' });
    req.partner = principal;
    return true;
  }
}
