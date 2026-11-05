import { countryForTimeZone, isTimeZone } from '../common/geo';
import { fullName, splitFullName } from '../users/person-name';
import { ConflictException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { AppException } from '../common/app-exception';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { and, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers, organizations, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { generateUniqueSlug } from '../organizations/slug';
import { ALL_PERMISSION_KEYS, effectivePermissions, type Role } from './permissions';
import { sanitizeRequestedPlan } from './requested-plan';
import { computeTrialEndsAt } from '../modules/subscription-access';
import {
  consumeBackupCode,
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateTotpSecret,
  generateTotpUri,
  verifyTotpCode,
} from './mfa';
import QRCode from 'qrcode';
import { RiskQueueService } from '../risk/risk-queue.service';
import { ADMIN_SESSION_CLAIM, adminRequiresMfa, adminSessionTtl, decideAdminLogin } from './admin-session';

type Membership = { organizationId: string; role: Role; grants: string[]; revokes: string[]; customRolePermissions?: string[] };
type StoredUser = typeof users.$inferSelect;
const MFA_CHALLENGE_TTL = '5m';
/** Compared against when the admin sign-in has no such account, so both answers take the same time. Not a credential. */
const TIMING_DUMMY_HASH = bcrypt.hashSync('no-account-timing-equaliser', 10);

/** Time zone from the browser when it is a real IANA zone, and the country it most likely means; otherwise the defaults. */
function signupLocation(timeZone: string | undefined): { timezone?: string; country?: string } {
  if (!isTimeZone(timeZone)) return {};
  const country = countryForTimeZone(timeZone);
  return { timezone: timeZone, ...(country ? { country } : {}) };
}

@Injectable()
export class AuthService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly riskQueue: RiskQueueService,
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
    if (!storedUser.isActive) {
      throw new UnauthorizedException('Ce compte a été désactivé.');
    }

    if (storedUser.mfaEnabled) {
      return { mfaRequired: true, mfaToken: this.signMfaChallenge(storedUser.id) };
    }

    // Log in to the user's home organization by default — unchanged behavior for every
    // single-org account. A multi-org account switches afterwards via switchOrganization().
    const membership = await this.resolveMembership(storedUser);

    const [homeOrg] = await this.database.client
      .select({ requireMfa: organizations.requireMfa })
      .from(organizations)
      .where(eq(organizations.id, membership.organizationId));
    if (homeOrg?.requireMfa) {
      return { mfaSetupRequired: true, mfaToken: this.signMfaChallenge(storedUser.id) };
    }

    this.riskQueue.refreshOnSignIn(membership.organizationId);
    await this.markEntered(storedUser.id, membership.organizationId);
    return this.buildSession(storedUser, membership);
  }

  /**
   * Sign-in of the platform-administration console (POST /auth/admin/login) — the only way to get a session that opens
   * /api/v1/admin/* (see admin-session.ts). Same password check as login(), restricted to active platform admins; every
   * refusal is the same generic 401, and every attempt on an existing account is audited (never the password). With MFA on
   * the account, the existing second step (/auth/mfa/verify) completes it and keeps it an admin session.
   */
  async adminLogin(email: string, password: string) {
    const normalizedEmail = email.trim().toLowerCase();
    const denied = () => new UnauthorizedException('Identifiants invalides ou accès non autorisé.');
    if (!this.database.enabled) throw denied();

    const [storedUser] = await this.database.client.select().from(users).where(eq(users.email, normalizedEmail));
    // Compared even without an account, so the answer takes the same time either way.
    const passwordOk = await bcrypt.compare(password, storedUser?.passwordHash ?? TIMING_DUMMY_HASH);
    let homeRequiresMfa = false;
    if (storedUser && passwordOk) {
      const [homeOrg] = await this.database.client.select({ requireMfa: organizations.requireMfa }).from(organizations).where(eq(organizations.id, storedUser.organizationId));
      homeRequiresMfa = Boolean(homeOrg?.requireMfa);
    }
    const decision = decideAdminLogin({
      passwordOk: Boolean(storedUser) && passwordOk,
      isActive: Boolean(storedUser?.isActive),
      isPlatformAdmin: Boolean(storedUser?.isPlatformAdmin),
      mfaEnabled: Boolean(storedUser?.mfaEnabled),
      mfaRequired: adminRequiresMfa() || homeRequiresMfa,
    });

    if (decision === 'DENIED' || !storedUser) {
      if (storedUser) await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_FAILED');
      throw denied();
    }
    if (decision === 'MFA_SETUP_REQUIRED') {
      await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_FAILED', { reason: 'MFA_NOT_ENROLLED' });
      throw new AppException('MFA_SETUP_REQUIRED', 'La console d’administration exige la double authentification : activez-la depuis les paramètres de votre compte, puis reconnectez-vous.', HttpStatus.FORBIDDEN);
    }
    if (decision === 'MFA_REQUIRED') {
      return { mfaRequired: true, mfaToken: this.signMfaChallenge(storedUser.id, true) };
    }
    const membership = await this.resolveMembership(storedUser);
    await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_SUCCEEDED');
    return this.buildSession(storedUser, membership, { admin: true });
  }

  private async auditAdminLogin(storedUser: StoredUser, action: 'ADMIN_LOGIN_SUCCEEDED' | 'ADMIN_LOGIN_FAILED', metadata?: Record<string, unknown>) {
    await this.audit.record({ organizationId: storedUser.organizationId, actorEmail: storedUser.email, action, resourceType: 'user', resourceId: storedUser.id, metadata });
  }

  /** Completes a login that returned { mfaRequired, mfaToken } — the second step, after the
   * employee enters the code from their authenticator app (or a backup code). */
  async verifyMfaLogin(mfaToken: string, code: string) {
    const { userId, admin } = this.readMfaChallenge(mfaToken);
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !storedUser.isActive || !storedUser.mfaEnabled) {
      throw new UnauthorizedException('Session de connexion invalide.');
    }
    // An admin challenge is honoured only while the account is still a platform admin (re-read, never the challenge's word).
    if (admin && !storedUser.isPlatformAdmin) {
      await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_FAILED');
      throw new UnauthorizedException('Identifiants invalides ou accès non autorisé.');
    }

    const result = await this.verifyMfaCode(storedUser, code);
    if (!result.valid) {
      if (admin) await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_FAILED', { reason: 'MFA_CODE_INVALID' });
      throw new UnauthorizedException('Code invalide.');
    }
    if (result.consumedBackupCodes) {
      await this.database.client.update(users).set({ mfaBackupCodes: result.consumedBackupCodes }).where(eq(users.id, storedUser.id));
    }

    const membership = await this.resolveMembership(storedUser);
    if (admin) {
      await this.auditAdminLogin(storedUser, 'ADMIN_LOGIN_SUCCEEDED', { mfa: true });
      return this.buildSession(storedUser, membership, { admin: true });
    }
    this.riskQueue.refreshOnSignIn(membership.organizationId);
    await this.markEntered(storedUser.id, membership.organizationId);
    return this.buildSession(storedUser, membership);
  }

  /** Step 1 of enrollment — generates a fresh secret and stores it (encrypted), but leaves
   * mfaEnabled false until the caller proves they actually configured it via mfaEnable(). Accepts
   * either a full session or an mfaSetupRequired challenge token (MfaSetupGuard covers both). */
  async mfaSetup(userId: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser) throw new UnauthorizedException();

    const secret = generateTotpSecret();
    await this.database.client.update(users).set({ mfaSecret: encryptTotpSecret(secret), mfaEnabled: false }).where(eq(users.id, userId));

    const uri = generateTotpUri(secret, storedUser.email);
    const qrCodeDataUrl = await QRCode.toDataURL(uri);
    return { secret, qrCodeDataUrl };
  }

  /** Step 2 — proves the secret from mfaSetup() was actually configured correctly before turning
   * enforcement on, so nobody locks themselves out from a botched QR scan. Issues backup codes at
   * the same time, shown to the caller exactly once. */
  async mfaEnable(userId: string, code: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser?.mfaSecret) {
      throw new ConflictException("Aucune configuration MFA en attente — appelez d'abord /auth/mfa/setup.");
    }

    const valid = await verifyTotpCode(decryptTotpSecret(storedUser.mfaSecret), code);
    if (!valid) {
      throw new UnauthorizedException('Code invalide.');
    }

    const { plain, hashed } = await generateBackupCodes();
    await this.database.client.update(users).set({ mfaEnabled: true, mfaBackupCodes: hashed }).where(eq(users.id, userId));

    await this.audit.record({
      organizationId: storedUser.organizationId,
      actorEmail: storedUser.email,
      action: 'MFA_ENABLED',
      resourceType: 'user',
      resourceId: userId,
    });

    return { backupCodes: plain };
  }

  /** Full session required (not the setup challenge token) — disabling MFA is not something an
   * unauthenticated-but-mfa-pending caller should ever be able to do to someone else's account,
   * and re-proving both the password and a current code guards against a hijacked session doing
   * it to a legitimate user's. */
  async mfaDisable(userId: string, password: string, code: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new UnauthorizedException('Mot de passe invalide.');
    }
    if (!storedUser.mfaEnabled) {
      throw new ConflictException("La MFA n'est pas activée sur ce compte.");
    }
    // Turning MFA off is refused while an organisation of this account requires it: the account would be locked out of it at once.
    const enforcing = await this.database.client
      .select({ name: organizations.name })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE'), eq(organizations.requireMfa, true)));
    if (enforcing.length > 0) {
      throw new ConflictException(`La double authentification est exigée par ${enforcing.map((o) => `« ${o.name} »`).join(', ')} : elle ne peut pas être désactivée.`);
    }
    const result = await this.verifyMfaCode(storedUser, code);
    if (!result.valid) {
      throw new UnauthorizedException('Code invalide.');
    }

    await this.database.client.update(users).set({ mfaEnabled: false, mfaSecret: null, mfaBackupCodes: [] }).where(eq(users.id, userId));
    await this.audit.record({ organizationId: storedUser.organizationId, actorEmail: storedUser.email, action: 'MFA_DISABLED', resourceType: 'user', resourceId: userId });
    return { success: true };
  }

  async mfaRegenerateBackupCodes(userId: string, password: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !(await bcrypt.compare(password, storedUser.passwordHash))) {
      throw new UnauthorizedException('Mot de passe invalide.');
    }
    if (!storedUser.mfaEnabled) {
      throw new ConflictException("La MFA n'est pas activée sur ce compte.");
    }

    const { plain, hashed } = await generateBackupCodes();
    await this.database.client.update(users).set({ mfaBackupCodes: hashed }).where(eq(users.id, userId));
    await this.audit.record({ organizationId: storedUser.organizationId, actorEmail: storedUser.email, action: 'MFA_BACKUP_CODES_REGENERATED', resourceType: 'user', resourceId: userId });
    return { backupCodes: plain };
  }

  private async verifyMfaCode(storedUser: StoredUser, code: string): Promise<{ valid: boolean; consumedBackupCodes?: string[] }> {
    if (storedUser.mfaSecret) {
      const totpOk = await verifyTotpCode(decryptTotpSecret(storedUser.mfaSecret), code);
      if (totpOk) return { valid: true };
    }
    const remaining = await consumeBackupCode(code, (storedUser.mfaBackupCodes as string[]) ?? []);
    if (remaining) return { valid: true, consumedBackupCodes: remaining };
    return { valid: false };
  }

  /** `admin`: the challenge of an admin sign-in — its second step then issues an admin session. */
  private signMfaChallenge(userId: string, admin = false): string {
    return this.jwtService.sign({ sub: userId, mfaPending: true, ...(admin ? { [ADMIN_SESSION_CLAIM]: true } : {}) }, { expiresIn: MFA_CHALLENGE_TTL });
  }

  private readMfaChallenge(token: string): { userId: string; admin: boolean } {
    let payload: { sub?: string; mfaPending?: boolean; [ADMIN_SESSION_CLAIM]?: boolean };
    try {
      payload = this.jwtService.verify(token);
    } catch {
      throw new UnauthorizedException('Session de connexion expirée, reconnectez-vous.');
    }
    if (!payload.mfaPending || !payload.sub) {
      throw new UnauthorizedException('Jeton de connexion invalide.');
    }
    return { userId: payload.sub, admin: payload[ADMIN_SESSION_CLAIM] === true };
  }

  async signup(input: { email: string; password: string; name: string; organizationName: string; plan?: string; employees?: number; billing?: string; timezone?: string }) {
    if (!this.database.enabled) {
      throw new ConflictException('Le service est momentanément indisponible.');
    }
    const requestedPlan = sanitizeRequestedPlan(input);

    const normalizedEmail = input.email.trim().toLowerCase();
    const [existing] = await this.database.client
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail));

    if (existing) {
      throw new ConflictException('Un compte existe déjà avec cet email.');
    }

    const slug = await generateUniqueSlug(this.database, input.organizationName);
    const passwordHash = await bcrypt.hash(input.password, 10);

    // Organization + owner user + their membership row are created atomically: a failure partway
    // through (e.g. the membership insert) must never leave an organization with no owner able to
    // log into it, or a user row pointing at an organization that doesn't fully exist.
    const { organization, user } = await this.database.client.transaction(async (tx) => {
      const [organization] = await tx.insert(organizations).values({ name: input.organizationName.replace(/\s+/g, ' ').trim(), slug, trialEndsAt: computeTrialEndsAt(), ...signupLocation(input.timezone), ...(requestedPlan ? { requestedPlan } : {}) }).returning();
      const [user] = await tx
        .insert(users)
        .values({
          organizationId: organization.id,
          email: normalizedEmail,
          // One field at signup: split once, then each part is the person's to correct in their profile.
          ...(() => { const parts = splitFullName(input.name); return { ...parts, name: fullName(parts.firstName, parts.lastName) }; })(),
          passwordHash,
          role: 'OWNER',
        })
        .returning();
      await tx.insert(organizationMembers).values({ organizationId: organization.id, userId: user.id, role: 'OWNER' });
      return { organization, user };
    });

    await this.audit.record({
      organizationId: organization.id,
      actorEmail: normalizedEmail,
      action: 'ORGANIZATION_CREATED',
      resourceType: 'organization',
      resourceId: organization.id,
    });

    return this.buildSession(user, { organizationId: organization.id, role: 'OWNER', grants: [], revokes: [] });
  }

  /** Re-issues a session scoped to a different organization the caller is an ACTIVE member of.
   * The requested organizationId is never trusted on its own — it's a request, checked against a
   * real membership row before being honored, exactly like the tenant-ownership checks used
   * everywhere else in this product (a mismatch reads as "not found," never "forbidden," so it
   * never confirms whether the organization exists). */
  /** `admin`: the caller's session is a platform-administration one — the new session stays one (same short lifetime). */
  async switchOrganization(userId: string, organizationId: string, admin = false) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !storedUser.isActive) {
      throw new UnauthorizedException('Ce compte est introuvable ou désactivé.');
    }

    const membership = await this.requireMembership(userId, organizationId);
    // The target organisation's MFA policy applies here too (not only at login): no session in an organisation that requires
    // MFA for an account without it. The next sign-in lands in that organisation and starts the enrollment (mfaSetupRequired).
    const [target] = await this.database.client.select({ requireMfa: organizations.requireMfa }).from(organizations).where(eq(organizations.id, organizationId));
    if (target?.requireMfa && !storedUser.mfaEnabled) {
      throw new AppException('MFA_SETUP_REQUIRED', 'Cette organisation exige la double authentification (MFA). Reconnectez-vous pour la configurer.', HttpStatus.FORBIDDEN);
    }
    // Remember the choice (only once the switch is allowed): the next login returns to this organisation. The enrollment case above
    // used to record it first, so a refused switch still moved "the organisation I last worked in".
    await this.database.client.update(users).set({ lastOrganizationId: organizationId }).where(eq(users.id, userId));
    // Entering an organisation counts as signing in to it: its risk scores are refreshed the same way.
    this.riskQueue.refreshOnSignIn(membership.organizationId);
    await this.markEntered(storedUser.id, membership.organizationId);
    // An admin session stays one only while the account is still a platform admin (re-read above with the user row).
    return this.buildSession(storedUser, membership, { admin: admin && storedUser.isPlatformAdmin });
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

  /** Used by GET /auth/me — deliberately re-reads the user row (and the membership for the
   * session's current organization, which may not be the home org after a switch) instead of
   * trusting the JWT payload, so a role change, a permission grant/revoke, or a deactivation is
   * reflected the moment the frontend next calls this (not only after the 7-day token expires). */
  async getProfileFromToken(token: string) {
    const payload = this.jwtService.verify(token);
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, payload.sub));
    if (!storedUser || !storedUser.isActive) {
      throw new UnauthorizedException('Ce compte est introuvable ou désactivé.');
    }

    const membership = await this.requireMembership(storedUser.id, payload.tenantId ?? storedUser.organizationId);
    return this.toUserResponse(storedUser, membership);
  }

  /** The last organisation the user worked in, when they are still an active member of it; otherwise the home organisation. */
  private async resolveMembership(storedUser: StoredUser): Promise<Membership> {
    if (storedUser.lastOrganizationId && storedUser.lastOrganizationId !== storedUser.organizationId) {
      const [last] = await this.database.client
        .select({ role: organizationMembers.role, grants: organizationMembers.permissionGrants, revokes: organizationMembers.permissionRevokes, customRoleId: organizationMembers.customRoleId, customRolePermissions: customRoles.permissions })
        .from(organizationMembers)
        .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
        .where(and(eq(organizationMembers.userId, storedUser.id), eq(organizationMembers.organizationId, storedUser.lastOrganizationId), eq(organizationMembers.status, 'ACTIVE')));
      if (last) return { organizationId: storedUser.lastOrganizationId, role: last.role as Role, grants: last.grants as string[], revokes: last.revokes as string[], customRolePermissions: last.customRoleId ? (last.customRolePermissions as string[]) : undefined };
    }
    // The home organisation, or — when the person was taken out of it (UsersService.remove) — any organisation they still belong to.
    const [home] = await this.database.client.select({ id: organizationMembers.id }).from(organizationMembers)
      .where(and(eq(organizationMembers.userId, storedUser.id), eq(organizationMembers.organizationId, storedUser.organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (home) return this.requireMembership(storedUser.id, storedUser.organizationId);
    const [other] = await this.database.client.select({ organizationId: organizationMembers.organizationId }).from(organizationMembers)
      .where(and(eq(organizationMembers.userId, storedUser.id), eq(organizationMembers.status, 'ACTIVE')))
      .orderBy(organizationMembers.createdAt)
      .limit(1);
    if (!other) throw new UnauthorizedException('Ce compte n’a plus accès à aucune organisation. Demandez une invitation à un administrateur.');
    return this.requireMembership(storedUser.id, other.organizationId);
  }

  // Grants/revokes come from THIS membership row, not a global users column — a multi-org account
  // can hold different custom permissions in each organization it belongs to
  // (docs/audits/permissions-audit.md §J action #13). The custom role, if any, is joined live
  // (docs/audits/permissions-audit.md §J action #16).
  private async requireMembership(userId: string, organizationId: string): Promise<Membership> {
    const [membership] = await this.database.client
      .select({ role: organizationMembers.role, grants: organizationMembers.permissionGrants, revokes: organizationMembers.permissionRevokes, customRoleId: organizationMembers.customRoleId, customRolePermissions: customRoles.permissions })
      .from(organizationMembers)
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(
        and(
          eq(organizationMembers.userId, userId),
          eq(organizationMembers.organizationId, organizationId),
          eq(organizationMembers.status, 'ACTIVE'),
        ),
      );
    if (!membership) {
      throw new NotFoundException('Organisation introuvable.');
    }
    return { organizationId, role: membership.role as Role, grants: membership.grants as string[], revokes: membership.revokes as string[], customRolePermissions: membership.customRoleId ? (membership.customRolePermissions as string[]) : undefined };
  }

  private toUserResponse(storedUser: typeof users.$inferSelect, membership: Membership) {
    return {
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      firstName: storedUser.firstName,
      lastName: storedUser.lastName,
      role: membership.role,
      tenantId: membership.organizationId,
      isPlatformAdmin: storedUser.isPlatformAdmin,
      canCreateOrganizations: storedUser.canCreateOrganizations,
      mfaEnabled: storedUser.mfaEnabled,
      // No photo in the session (login, /auth/me, switch): it made every app load and the browser's stored session 20 to 40
      // times heavier (1.4 KB → 29–60 KB measured). The app reads photos from GET /organizations/me/member-avatars, cached.
      permissions: storedUser.isPlatformAdmin
        ? ALL_PERMISSION_KEYS
        : effectivePermissions(membership.role, membership.grants, membership.revokes, membership.customRolePermissions),
    };
  }

  /** `admin`: a platform-administration session — `adm` claim, short lifetime (admin-session.ts). Set only by adminLogin(), the
   * admin MFA step and switchOrganization() from an admin session; never from anything the client sends. */
  /** "Last entered" of this membership (portfolio's recent clients and command palette). Best effort: a failure here never blocks a sign-in. */
  private async markEntered(userId: string, organizationId: string) {
    try {
      await this.database.client.update(organizationMembers).set({ lastAccessedAt: new Date() }).where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId)));
    } catch { /* recorded nowhere else: the palette just shows an older "recent" */ }
  }

  private buildSession(storedUser: typeof users.$inferSelect, membership: Membership, options: { admin?: boolean } = {}) {
    const user = this.toUserResponse(storedUser, membership);
    const claims = { sub: user.id, email: user.email, name: user.name, role: user.role, tenantId: user.tenantId, isPlatformAdmin: user.isPlatformAdmin };

    return {
      accessToken: options.admin
        ? this.jwtService.sign({ ...claims, [ADMIN_SESSION_CLAIM]: true }, { expiresIn: adminSessionTtl() as never })
        : this.jwtService.sign(claims),
      user,
    };
  }

}
