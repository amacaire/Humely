import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { TenantService, type AuthenticatedUser } from '../tenant/tenant.service';
import { ModulesService } from './modules.service';
import { SAFE_METHODS } from '../commercial/feature.guard';

/**
 * Paid features outside the three product modules (the Cyber League): an organisation whose trial is over without an active
 * subscription gets the same 402 SUBSCRIPTION_REQUIRED as a locked module (modules.service.ts#assertProductAccess).
 */
@Injectable()
export class SubscriptionGuard implements CanActivate {
  constructor(
    private readonly tenant: TenantService,
    private readonly modules: ModulesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; method?: string }>();
    await this.modules.assertProductAccess(this.tenant.requireTenantId(request.user), 'la Cyber League', { write: !SAFE_METHODS.has(request.method ?? 'GET') });
    return true;
  }
}
