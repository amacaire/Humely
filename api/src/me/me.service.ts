import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { reencodeAvatar } from '../common/avatar-image';
import { customRoles, organizationMembers, userNotificationPreferences, userPreferences, userProductTours, users } from '../db/schema';
import { ALL_PERMISSION_KEYS, effectivePermissions, type Role } from '../auth/permissions';
import { SaveMyTourDto, UpdateMeDto, UpdateMyNotificationPreferencesDto, UpdateMyPreferencesDto } from './dto';
import { stepToStore, tourView } from './product-tour';
import { fullName } from '../users/person-name';
import { AuditService } from '../audit/audit.service';

const DEFAULT_PREFERENCES: { theme: 'SYSTEM' | 'LIGHT' | 'DARK'; language: 'fr' | 'en' } = { theme: 'SYSTEM', language: 'fr' };
const DEFAULT_NOTIFICATION_PREFERENCES = { campaignCompleted: true, realPhishingReport: true, programApprovalNeeded: true };


/**
 * Everything scoped to the AUTHENTICATED USER ALONE — never an organization. Every method here
 * takes only a `userId` (from the JWT's `sub`, via JwtAuthGuard — see MeController), never a body
 * field: nobody can act on someone else's account by passing a different id, because there is no
 * id parameter to pass. See docs/architecture/settings.md for the personal/organization/platform
 * scope split this module is one half of.
 */
@Injectable()
export class MeService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
  ) {}

  /** A change of one's name or photo — what colleagues see — written to the audit log of EVERY organisation the account is an
   * active member of (an account is shared: each organisation's managers see the change that concerns them). */
  private async auditProfileChange(userId: string, actorEmail: string, changes: Record<string, { from: string | null; to: string | null }>) {
    if (Object.keys(changes).length === 0) return;
    const memberships = await this.database.client
      .select({ organizationId: organizationMembers.organizationId })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')));
    for (const { organizationId } of memberships) {
      await this.audit.record({ organizationId, actorEmail, action: 'PROFILE_UPDATED', resourceType: 'user', resourceId: userId, metadata: { changes } });
    }
  }

  /** The same shape AuthService.login()/`/auth/me` already return — this is the same profile, just
   * reachable at the more conventional `/me`, for the current organization context in the token. */
  async getProfile(userId: string, organizationId: string) {
    const [storedUser] = await this.database.client.select().from(users).where(eq(users.id, userId));
    if (!storedUser || !storedUser.isActive) {
      throw new NotFoundException('Compte introuvable.');
    }
    const [membership] = await this.database.client
      .select({ role: organizationMembers.role, grants: organizationMembers.permissionGrants, revokes: organizationMembers.permissionRevokes, customRoleId: organizationMembers.customRoleId, customRolePermissions: customRoles.permissions })
      .from(organizationMembers)
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (!membership) {
      throw new NotFoundException('Organisation introuvable.');
    }
    const role = membership.role as Role;
    return {
      id: storedUser.id,
      email: storedUser.email,
      name: storedUser.name,
      // Stored as typed (never re-split from `name`): "Marie Claire" stays the first name.
      firstName: storedUser.firstName,
      lastName: storedUser.lastName,
      role,
      tenantId: organizationId,
      isPlatformAdmin: storedUser.isPlatformAdmin,
      canCreateOrganizations: storedUser.canCreateOrganizations,
      mfaEnabled: storedUser.mfaEnabled,
      avatarDataUrl: storedUser.avatarDataUrl,
      createdAt: storedUser.createdAt,
      permissions: storedUser.isPlatformAdmin ? ALL_PERMISSION_KEYS : effectivePermissions(role, membership.grants as string[], membership.revokes as string[], membership.customRoleId ? (membership.customRolePermissions as string[]) : undefined),
    };
  }

  /** Each part is stored as typed (the DTO trimmed it and refused an empty first name); the one not sent keeps its stored
   * value. `name`, what every screen displays, is recomposed from the two. */
  async updateProfile(userId: string, input: UpdateMeDto, actorEmail: string) {
    const [current] = await this.database.client.select({ id: users.id, name: users.name, firstName: users.firstName, lastName: users.lastName }).from(users).where(eq(users.id, userId));
    if (!current) throw new NotFoundException('Compte introuvable.');
    if (input.firstName === undefined && input.lastName === undefined) return current;
    const firstName = input.firstName ?? current.firstName;
    const lastName = input.lastName ?? current.lastName;
    const [updated] = await this.database.client
      .update(users)
      .set({ firstName, lastName, name: fullName(firstName, lastName) })
      .where(eq(users.id, userId))
      .returning({ id: users.id, name: users.name, firstName: users.firstName, lastName: users.lastName });
    if (!updated) throw new NotFoundException('Compte introuvable.');
    const changes: Record<string, { from: string | null; to: string | null }> = {};
    if (firstName !== current.firstName) changes.firstName = { from: current.firstName || null, to: firstName || null };
    if (lastName !== current.lastName) changes.lastName = { from: current.lastName || null, to: lastName || null };
    await this.auditProfileChange(userId, actorEmail, changes);
    return updated;
  }

  /** Sets the personal avatar. Colleagues see it (OrganizationsService.memberAvatars), so it is never stored as uploaded: checked
   * like the organisation logo (common/small-image.ts), then decoded and re-encoded as a fresh 256 × 256 WebP
   * (common/avatar-image.ts). Throws 400 with a readable reason otherwise. */
  async setAvatar(userId: string, dataUrl: unknown, actorEmail: string) {
    const image = await reencodeAvatar(dataUrl);
    if (!image.ok) throw new BadRequestException(image.error);
    const [before] = await this.database.client.select({ avatar: users.avatarDataUrl }).from(users).where(eq(users.id, userId));
    const [updated] = await this.database.client.update(users).set({ avatarDataUrl: image.dataUrl }).where(eq(users.id, userId)).returning({ id: users.id });
    if (!updated) throw new NotFoundException('Compte introuvable.');
    // The log says THAT the photo changed, never carries the image itself.
    await this.auditProfileChange(userId, actorEmail, { avatar: { from: before?.avatar ? 'photo' : null, to: 'nouvelle photo' } });
    return { avatarDataUrl: image.dataUrl };
  }

  /** Back to the initials avatar. */
  async clearAvatar(userId: string, actorEmail: string) {
    const [before] = await this.database.client.select({ avatar: users.avatarDataUrl }).from(users).where(eq(users.id, userId));
    const [updated] = await this.database.client.update(users).set({ avatarDataUrl: null }).where(eq(users.id, userId)).returning({ id: users.id });
    if (!updated) throw new NotFoundException('Compte introuvable.');
    if (before?.avatar) await this.auditProfileChange(userId, actorEmail, { avatar: { from: 'photo', to: null } });
    return { avatarDataUrl: null };
  }

  async getPreferences(userId: string) {
    const [row] = await this.database.client.select().from(userPreferences).where(eq(userPreferences.userId, userId));
    return row ? { theme: row.theme, language: row.language === 'en' ? ('en' as const) : ('fr' as const) } : DEFAULT_PREFERENCES;
  }

  async updatePreferences(userId: string, input: UpdateMyPreferencesDto) {
    const values = { ...DEFAULT_PREFERENCES, ...(await this.getPreferences(userId)), ...input, userId };
    const [row] = await this.database.client
      .insert(userPreferences)
      .values(values)
      .onConflictDoUpdate({ target: userPreferences.userId, set: { theme: values.theme, language: values.language, updatedAt: new Date() } })
      .returning();
    return { theme: row.theme, language: row.language === 'en' ? ('en' as const) : ('fr' as const) };
  }

  async getTour(userId: string) {
    const [row] = await this.database.client.select({ status: userProductTours.status, stepId: userProductTours.stepId }).from(userProductTours).where(eq(userProductTours.userId, userId));
    return tourView(row);
  }

  /** Written as the person moves through the tour. Without `restart`, a finished tour stays finished: the write is dropped. */
  async saveTour(userId: string, input: SaveMyTourDto) {
    const now = new Date();
    const values = { userId, status: input.status, stepId: stepToStore(input.status, input.stepId), completedAt: input.status === 'COMPLETED' ? now : null, updatedAt: now };
    await this.database.client
      .insert(userProductTours)
      .values({ ...values, startedAt: now })
      .onConflictDoUpdate({
        target: userProductTours.userId,
        set: { status: values.status, stepId: values.stepId, completedAt: values.completedAt, updatedAt: now, ...(input.restart ? { startedAt: now } : {}) },
        setWhere: input.restart ? undefined : or(ne(userProductTours.status, 'COMPLETED'), sql`${input.status} = 'COMPLETED'`),
      });
    return this.getTour(userId);
  }

  async getNotificationPreferences(userId: string) {
    const [row] = await this.database.client.select().from(userNotificationPreferences).where(eq(userNotificationPreferences.userId, userId));
    return row
      ? { campaignCompleted: row.campaignCompleted, realPhishingReport: row.realPhishingReport, programApprovalNeeded: row.programApprovalNeeded }
      : DEFAULT_NOTIFICATION_PREFERENCES;
  }

  async updateNotificationPreferences(userId: string, input: UpdateMyNotificationPreferencesDto) {
    const values = { ...DEFAULT_NOTIFICATION_PREFERENCES, ...(await this.getNotificationPreferences(userId)), ...input, userId };
    const [row] = await this.database.client
      .insert(userNotificationPreferences)
      .values(values)
      .onConflictDoUpdate({
        target: userNotificationPreferences.userId,
        set: { campaignCompleted: values.campaignCompleted, realPhishingReport: values.realPhishingReport, programApprovalNeeded: values.programApprovalNeeded, updatedAt: new Date() },
      })
      .returning();
    return { campaignCompleted: row.campaignCompleted, realPhishingReport: row.realPhishingReport, programApprovalNeeded: row.programApprovalNeeded };
  }
}
