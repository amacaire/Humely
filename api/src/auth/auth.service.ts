import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { users } from '../db/schema';
import { TenantService } from '../tenant/tenant.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly tenantService: TenantService,
    private readonly database: DatabaseService,
  ) {}

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const fallbackUser = {
      id: 'user-1',
      email: 'clara@phishaware.fr',
      name: 'Clara Dupont',
      passwordHash: '$2b$10$YyTzJl867WlXqVvDW0c67u.nZE.vaqPFiYZfBqrrSXg4mQ2qGfRrG',
      role: 'admin',
      organizationId: this.tenantService.getCurrentTenantId(process.env.DEFAULT_TENANT_ID),
    };
    const storedUser = this.database.enabled
      ? (await this.database.client.select().from(users).where(eq(users.email, normalizedEmail)))[0]
      : fallbackUser;

    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new UnauthorizedException('Email ou mot de passe invalide');
    }

    const tenantId = storedUser.organizationId;
    const user = {
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      role: storedUser.role,
      tenantId,
      permissions: this.permissionsForRole(storedUser.role),
    };

    return {
      accessToken: this.jwtService.sign({
        sub: user.id,
        email: user.email,
        role: user.role,
        tenantId: user.tenantId,
      }),
      user,
    };
  }

  getProfileFromToken(token: string) {
    const payload = this.jwtService.verify(token);

    return {
      id: payload.sub,
      email: payload.email,
      role: payload.role,
      tenantId: payload.tenantId,
      permissions: this.permissionsForRole(payload.role),
    };
  }

  private permissionsForRole(role: string) {
    if (role === 'viewer') {
      return ['campaigns:read', 'employees:read'];
    }

    return ['campaigns:read', 'campaigns:write', 'employees:read', 'employees:write'];
  }
}
