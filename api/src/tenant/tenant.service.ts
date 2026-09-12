import { Injectable } from '@nestjs/common';

@Injectable()
export class TenantService {
  getCurrentTenantId(tenantId?: string) {
    return tenantId ?? process.env.DEFAULT_TENANT_ID ?? '00000000-0000-0000-0000-000000000001';
  }

  ensureAccess(tenantId: string, currentTenantId?: string) {
    const effectiveTenant = this.getCurrentTenantId(currentTenantId);
    return tenantId === effectiveTenant;
  }
}
