import { Injectable, UnauthorizedException } from '@nestjs/common';

export type AuthenticatedUser = {
  sub: string;
  email: string;
  name?: string;
  role: 'OWNER' | 'ADMIN' | 'ANALYST';
  tenantId: string;
  isPlatformAdmin?: boolean;
};

@Injectable()
export class TenantService {
  requireTenantId(user?: AuthenticatedUser): string {
    if (!user?.tenantId) {
      throw new UnauthorizedException('Contexte organisation manquant.');
    }
    return user.tenantId;
  }
}
