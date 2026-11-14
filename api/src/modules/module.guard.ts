import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { TenantService, type AuthenticatedUser } from '../tenant/tenant.service';
import { MODULE_KEY, type ProductModule } from './product-modules';
import { ModulesService } from './modules.service';
import { SAFE_METHODS } from '../commercial/feature.guard';

@Injectable()
export class ModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenant: TenantService,
    private readonly modules: ModulesService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<ProductModule | undefined>(MODULE_KEY, [context.getHandler(), context.getClass()]);
    if (!required) return true;
    const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser; method?: string }>();
    // Reads keep working while the data is merely consultable (READ_ONLY); every other method is an action.
    await this.modules.assertEnabled(this.tenant.requireTenantId(request.user), required, { write: !SAFE_METHODS.has(request.method ?? 'GET') });
    return true;
  }
}
