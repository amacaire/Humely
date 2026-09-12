import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  async login(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();

    if (!this.database.enabled) {
      throw new UnauthorizedException('Email ou mot de passe invalide');
    }

    const [storedUser] = await this.database.client
      .select()
      .from(users)
      .where(eq(users.email, normalizedEmail));

    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new UnauthorizedException('Email ou mot de passe invalide');
    }

    return this.buildSession(storedUser);
  }

  async signup(input: { email: string; password: string; name: string; organizationName: string }) {
    if (!this.database.enabled) {
      throw new ConflictException('Le service est momentanément indisponible.');
    }

    const normalizedEmail = input.email.trim().toLowerCase();
    const [existing] = await this.database.client
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail));

    if (existing) {
      throw new ConflictException('Un compte existe déjà avec cet email.');
    }

    const slug = await this.uniqueSlug(input.organizationName);
    const [organization] = await this.database.client
      .insert(organizations)
      .values({ name: input.organizationName, slug })
      .returning();

    const passwordHash = await bcrypt.hash(input.password, 10);
    const [user] = await this.database.client
      .insert(users)
      .values({
        organizationId: organization.id,
        email: normalizedEmail,
        name: input.name,
        passwordHash,
        role: 'OWNER',
      })
      .returning();

    await this.audit.record({
      organizationId: organization.id,
      actorEmail: normalizedEmail,
      action: 'ORGANIZATION_CREATED',
      resourceType: 'organization',
      resourceId: organization.id,
    });

    return this.buildSession(user);
  }

  async changePassword(userId: string, currentPassword: string, newPassword: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !(await bcrypt.compare(currentPassword, storedUser.passwordHash))) {
      throw new UnauthorizedException('Mot de passe actuel invalide.');
    }

    const passwordHash = await bcrypt.hash(newPassword, 10);
    await this.database.client.update(users).set({ passwordHash }).where(eq(users.id, userId));

    await this.audit.record({
      organizationId: storedUser.organizationId,
      actorEmail: storedUser.email,
      action: 'PASSWORD_CHANGED',
      resourceType: 'user',
      resourceId: userId,
    });

    return { success: true };
  }

  getProfileFromToken(token: string) {
    const payload = this.jwtService.verify(token);

    return {
      id: payload.sub,
      email: payload.email,
      name: payload.name,
      role: payload.role,
      tenantId: payload.tenantId,
      isPlatformAdmin: Boolean(payload.isPlatformAdmin),
      permissions: this.permissionsForRole(payload.role),
    };
  }

  private buildSession(storedUser: typeof users.$inferSelect) {
    const user = {
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      role: storedUser.role,
      tenantId: storedUser.organizationId,
      isPlatformAdmin: storedUser.isPlatformAdmin,
      permissions: this.permissionsForRole(storedUser.role),
    };

    return {
      accessToken: this.jwtService.sign({
        sub: user.id,
        email: user.email,
        name: user.name,
        role: user.role,
        tenantId: user.tenantId,
        isPlatformAdmin: user.isPlatformAdmin,
      }),
      user,
    };
  }

  private async uniqueSlug(name: string) {
    const base = name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '')
      .slice(0, 80) || 'organisation';

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const candidate = attempt === 0 ? base : `${base}-${randomUUID().slice(0, 6)}`;
      const [existing] = await this.database.client
        .select({ id: organizations.id })
        .from(organizations)
        .where(eq(organizations.slug, candidate));
      if (!existing) return candidate;
    }

    return `${base}-${randomUUID().slice(0, 8)}`;
  }

  private permissionsForRole(role: string) {
    if (role === 'ANALYST') {
      return ['campaigns:read', 'employees:read', 'training:read'];
    }
    if (role === 'ADMIN') {
      return [
        'campaigns:read',
        'campaigns:write',
        'employees:read',
        'employees:write',
        'training:read',
        'training:write',
      ];
    }

    return [
      'campaigns:read',
      'campaigns:write',
      'employees:read',
      'employees:write',
      'training:read',
      'training:write',
      'billing:read',
      'billing:write',
      'members:write',
    ];
  }
}
