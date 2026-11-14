import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantService, type AuthenticatedUser } from '../tenant/tenant.service';
import type { Feature } from './catalog';
import { EntitlementsService } from './entitlements.service';

export const FEATURE_KEY = 'requiredFeature';
/** Requests that only read: they keep working while the data is merely consultable (READ_ONLY). */
export const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/** Declares the paid feature an endpoint (or a whole controller) belongs to. Enforced on every request by FeatureGuard: a direct API call is refused exactly like the button that was hidden. */
export const RequireFeature = (feature: Feature) => SetMetadata(FEATURE_KEY, feature);

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantService,
    private readonly entitlements: EntitlementsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<Feature | undefined>(FEATURE_KEY, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; method?: string }>();
    await this.entitlements.assertFeature(this.tenant.requireTenantId(request.user), required, { write: !SAFE_METHODS.has(request.method ?? 'GET') });
    return true;
  }
}
