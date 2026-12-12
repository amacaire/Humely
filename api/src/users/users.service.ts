import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { and, desc, eq, ilike, inArray, isNull, ne, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { auditLogs, customRoles, groups, organizationMembers, organizations, users } from '../db/schema';
import { AuditService } from '../audit/audit.service';
import { PERMISSION_CATALOG, ROLE_DEFAULT_PERMISSIONS, effectivePermissions, isValidPermissionKey, type Role } from '../auth/permissions';
import { ChangeUserEmailDto, UpdateUserDto } from './dto';
import { SecurityAlertsService } from '../organizations/security-alerts.service';
import { accountTakeoverViolation, customRoleAssignmentViolation, elevatedRemovalViolation, hierarchyViolation, lastOwnerViolation, permissionEditViolation, roleChangeViolation, sameScope, scopeAssignmentViolation, selfTargetViolation } from './user-authorization-rules';
import type { ActingUser } from './user-authorization-rules';
import { loadScopedGroupIds } from '../employees/employee-scope';
import { fullName } from './person-name';
import { subscriptionState } from '../portfolio/portfolio-rules';

export type { ActingUser };

/** One unpaged request never returns more members than this. */
export const MAX_MEMBERS_LISTED = 1000;

/** A user's search text is matched literally: LIKE's own wildcards are escaped. */
const escapeLike = (value: string) => value.replace(/[\\%_]/g, (c) => `\\${c}`);

type Tx = Parameters<Parameters<DatabaseService['client']['transaction']>[0]>[0];

type MemberRow = {
  id: string;
  email: string;
  name: string;
  firstName: string;
  lastName: string;
  role: string;
  permissionGrants: unknown;
  permissionRevokes: unknown;
  customRoleId: string | null;
  customRolePermissions: unknown;
  scopedGroupIds: unknown;
  createdAt: Date;
};

const MEMBER_COLUMNS = {
  id: users.id,
  email: users.email,
  name: users.name,
  firstName: users.firstName,
  lastName: users.lastName,
  role: organizationMembers.role,
  permissionGrants: organizationMembers.permissionGrants,
  permissionRevokes: organizationMembers.permissionRevokes,
  customRoleId: organizationMembers.customRoleId,
  // The custom role's own permission set — joined live, never denormalized, so editing a role's
  // definition (CustomRolesService) is reflected for every holder on their very next request,
  // same "always re-read fresh" discipline as the rest of this permission model
  // (docs/audits/permissions-audit.md §J action #16).
  customRolePermissions: customRoles.permissions,
  scopedGroupIds: organizationMembers.scopedGroupIds,
  createdAt: users.createdAt,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly securityAlerts: SecurityAlertsService,
  ) {}

  getPermissionCatalog() {
    return { catalog: PERMISSION_CATALOG, roleDefaults: ROLE_DEFAULT_PERMISSIONS };
  }

  // --- Platform-scope (used only by AdminUsersController, PlatformAdminGuard) ---

  async adminFindByEmail(email: string) {
    const normalized = (email ?? '').trim().toLowerCase();
    if (!normalized) return [];
    const rows = await this.database.client
      .select({ id: users.id, email: users.email, name: users.name, canCreateOrganizations: users.canCreateOrganizations, isActive: users.isActive })
      .from(users)
      .where(eq(users.email, normalized));
    return rows;
  }

  /** The accounts on the reseller offer (`can_create_organizations`), with how many organisations each belongs to. Optional search on name or address. */
  async adminListResellers(search?: string) {
    const term = (search ?? '').trim().toLowerCase().slice(0, 100);
    const rows = await this.database.client
      .select({ id: users.id, email: users.email, name: users.name, isActive: users.isActive, createdAt: users.createdAt, isPlatformAdmin: users.isPlatformAdmin, selfService: users.resellerActivatedAt })
      .from(users)
      .where(and(eq(users.canCreateOrganizations, true), term ? or(ilike(users.email, `%${escapeLike(term)}%`), ilike(users.name, `%${escapeLike(term)}%`)) : undefined))
      .orderBy(users.email)
      .limit(200);
    if (rows.length === 0) return [];
    const counts = await this.database.client
      .select({ userId: organizationMembers.userId, value: sql<number>`count(*)::int` })
      .from(organizationMembers)
      .where(and(inArray(organizationMembers.userId, rows.map((r) => r.id)), eq(organizationMembers.status, 'ACTIVE')))
      .groupBy(organizationMembers.userId);
    const byUser = new Map(counts.map((c) => [c.userId, Number(c.value)]));
    return rows.map(({ selfService, ...r }) => ({ ...r, createdAt: r.createdAt.toISOString(), organizationCount: byUser.get(r.id) ?? 0, activatedBySelf: Boolean(selfService) }));
  }

  /** The organisations one account belongs to (name, role, status, age, commercial state) — what the platform team looks at before granting or withdrawing the offer. */
  async adminOrganizationsOf(userId: string) {
    const [account] = await this.database.client.select({ id: users.id }).from(users).where(eq(users.id, userId));
    if (!account) throw new NotFoundException('Utilisateur introuvable.');
    const rows = await this.database.client
      .select({ id: organizations.id, name: organizations.name, status: organizations.status, createdAt: organizations.createdAt, role: organizationMembers.role, trialEndsAt: organizations.trialEndsAt, subscriptionStatus: organizations.subscriptionStatus, deletionRequestedAt: organizations.deletionRequestedAt })
      .from(organizationMembers)
      .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')))
      .orderBy(organizations.name)
      .limit(500);
    return rows.map((r) => ({ id: r.id, name: r.name, status: r.status, role: r.role, createdAt: r.createdAt.toISOString(), subscription: subscriptionState({ subscriptionStatus: r.subscriptionStatus, trialEndsAt: r.trialEndsAt }), deletionRequested: Boolean(r.deletionRequestedAt) }));
  }

  /** Who granted or withdrew the offer for this account, and when (the platform-level audit entries, newest first). */
  async adminResellerHistory(userId: string) {
    const rows = await this.database.client
      .select({ action: auditLogs.action, actorEmail: auditLogs.actorEmail, createdAt: auditLogs.createdAt })
      .from(auditLogs)
      .where(and(isNull(auditLogs.organizationId), eq(auditLogs.resourceType, 'user'), eq(auditLogs.resourceId, userId), inArray(auditLogs.action, ['MULTI_TENANT_ACCESS_GRANTED', 'MULTI_TENANT_ACCESS_REVOKED'])))
      .orderBy(desc(auditLogs.createdAt))
      .limit(50);
    return rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() }));
  }

  async adminSetCanCreateOrganizations(userId: string, canCreateOrganizations: boolean) {
    const [updated] = await this.database.client
      .update(users)
      .set({ canCreateOrganizations })
      .where(eq(users.id, userId))
      .returning({ id: users.id, email: users.email, canCreateOrganizations: users.canCreateOrganizations });
    if (!updated) throw new NotFoundException('Utilisateur introuvable.');
    return updated;
  }

  // Membership-driven, not users.organizationId: a multi-org (reseller) account must show up as a
  // member of every organization it actually belongs to, not only the one it was first created in.
  // A single-org account has exactly one ACTIVE membership row, so this is identical in practice to
  // filtering by users.organizationId for every account created before that model existed.
  /**
   * The organisation's members. Without options: everyone, up to MAX_MEMBERS_LISTED (the screens filter in the browser; a hard ceiling
   * keeps one request bounded whatever the organisation's size). With `limit` / `offset` / `search` (name or address): one page, plus the
   * total — for a client that wants to page through hundreds of members.
   */
  async list(organizationId: string): Promise<ReturnType<UsersService['toResponse']>[]>;
  async list(organizationId: string, options: { limit?: number; offset?: number; search?: string }): Promise<{ items: ReturnType<UsersService['toResponse']>[]; total: number; limit: number; offset: number }>;
  async list(organizationId: string, options?: { limit?: number; offset?: number; search?: string }) {
    const paged = options !== undefined;
    const term = options?.search?.trim().toLowerCase() ?? '';
    const limit = paged ? Math.min(MAX_MEMBERS_LISTED, Math.max(1, options?.limit ?? 50)) : MAX_MEMBERS_LISTED;
    const offset = paged ? Math.max(0, options?.offset ?? 0) : 0;
    const where = and(
      eq(organizationMembers.organizationId, organizationId),
      eq(organizationMembers.status, 'ACTIVE'),
      // `%` and `_` typed by the user are plain characters here, not wildcards.
      term ? or(ilike(users.name, `%${escapeLike(term)}%`), ilike(users.email, `%${escapeLike(term)}%`)) : undefined,
    );
    const rows = await this.database.client
      .select(MEMBER_COLUMNS)
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(where)
      .orderBy(users.createdAt, users.id)
      .limit(limit)
      .offset(offset);
    const items = rows.map((row) => this.toResponse(row));
    if (!paged) return items;
    const [totalRow] = await this.database.client
      .select({ value: sql<number>`count(*)` })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(where);
    return { items, total: Number(totalRow?.value ?? 0), limit, offset };
  }

  async get(organizationId: string, id: string) {
    const row = await this.findOrThrow(organizationId, id);
    return this.toResponse(row);
  }

  /**
   * Everything "may this actor hand out this access?" in one place, shared by the invitation flow: the role (OWNER/ADMIN need
   * `administration.roles.manage`), the per-person adjustments (`administration.permissions.manage`, and never beyond the actor's own
   * scope), the custom role, and the group scope. Returns the scope the new member gets: a scoped actor who names none must not mint an
   * unrestricted account, so the member inherits the actor's own.
   */
  async prepareAccessGrant(organizationId: string, actor: ActingUser, input: { role: Role; permissionGrants?: string[]; permissionRevokes?: string[]; customRoleId?: string | null; scopedGroupIds?: string[] | null }): Promise<{ scopedGroupIds: string[] | null }> {
    // An unknown key is a malformed request (400) before it is a question of authority (403).
    this.assertValidKeys(input.permissionGrants, input.permissionRevokes);
    await this.assertRoleChangeAllowed(organizationId, actor, input.role);
    await this.assertPermissionEditAllowed(organizationId, actor, input.permissionGrants, input.permissionRevokes);
    await this.assertCustomRoleAssignmentAllowed(organizationId, actor, input.role, input.customRoleId);
    const creatorScope = await loadScopedGroupIds(this.database, actor.sub, organizationId);
    const scopedGroupIds = input.scopedGroupIds !== undefined ? input.scopedGroupIds : creatorScope;
    if (input.scopedGroupIds !== undefined) await this.assertScopeAssignmentAllowed(organizationId, actor, input.scopedGroupIds);
    return { scopedGroupIds };
  }

  async update(organizationId: string, actor: ActingUser, id: string, input: UpdateUserDto) {
    const existing = await this.findOrThrow(organizationId, id);
    if (id !== actor.sub) await this.assertOutranks(organizationId, actor, existing);

    const changingRole = input.role !== undefined && input.role !== existing.role;
    const changingCustomRole = input.customRoleId !== undefined && input.customRoleId !== existing.customRoleId;
    const changingScope = input.scopedGroupIds !== undefined && !sameScope(input.scopedGroupIds, existing.scopedGroupIds as string[] | null);
    const changingPermissions = input.permissionGrants !== undefined || input.permissionRevokes !== undefined || changingCustomRole || changingScope;

    const selfViolation = selfTargetViolation(actor.sub, id, changingRole, false, changingPermissions);
    if (selfViolation) {
      await this.recordDenial(organizationId, actor, id, 'SELF_MODIFICATION_DENIED', { attemptedRole: changingRole ? input.role : undefined, attemptedPermissionChange: changingPermissions || undefined });
      throw new ForbiddenException(selfViolation);
    }
    if (changingRole) await this.assertRoleChangeAllowed(organizationId, actor, input.role!, id, existing.role as Role);
    if (changingPermissions) {
      this.assertValidKeys(input.permissionGrants, input.permissionRevokes);
      await this.assertPermissionEditAllowed(organizationId, actor, input.permissionGrants, input.permissionRevokes, id);
    }
    if (changingCustomRole) {
      const resolvedRole = changingRole ? input.role! : (existing.role as Role);
      await this.assertCustomRoleAssignmentAllowed(organizationId, actor, resolvedRole, input.customRoleId, id);
    }
    if (changingScope) await this.assertScopeAssignmentAllowed(organizationId, actor, input.scopedGroupIds, id);

    const userPatch: Partial<typeof users.$inferInsert> = {};
    // Each part is stored as typed (the DTO trimmed it); the one not sent keeps its stored value — never re-split from `name`.
    if (input.firstName !== undefined || input.lastName !== undefined) {
      // The name lives on the ACCOUNT, shared by every organisation it belongs to: renaming it from here would rename the person in
      // organisations that have nothing to do with this one. Only an account that belongs to this organisation alone can be renamed
      // here (the same rule as the sign-in address); otherwise the person edits their own profile.
      if (id !== actor.sub && (await this.belongsElsewhere(organizationId, id))) {
        throw new ConflictException('Ce compte appartient aussi à une autre organisation : son nom ne peut être modifié que par la personne elle-même, depuis son profil.');
      }
      const firstName = input.firstName ?? existing.firstName;
      const lastName = input.lastName ?? existing.lastName;
      Object.assign(userPatch, { firstName, lastName, name: fullName(firstName, lastName) });
    }

    // Role AND custom grants/revokes both live on the membership row for this organization, never
    // on the users row — a multi-org account can legitimately hold a different role, and different
    // custom permissions, in each organization it belongs to (docs/audits/permissions-audit.md §J
    // action #13) — so this must never write a users.* column for either.
    const membershipPatch: Partial<typeof organizationMembers.$inferInsert> = {};
    if (changingRole) membershipPatch.role = input.role;
    if (input.permissionGrants !== undefined) membershipPatch.permissionGrants = input.permissionGrants;
    if (input.permissionRevokes !== undefined) membershipPatch.permissionRevokes = input.permissionRevokes;
    if (input.customRoleId !== undefined) membershipPatch.customRoleId = input.customRoleId;
    if (changingScope) membershipPatch.scopedGroupIds = input.scopedGroupIds;

    // Stepping an OWNER down is decided and written in ONE transaction that holds the organisation's owner rows: two people demoting the
    // last two owners at the same moment cannot both pass the "someone else is still an owner" check.
    const removesOwnerStatus = existing.role === 'OWNER' && changingRole && input.role !== 'OWNER';
    const blocked = await this.database.client.transaction(async (tx) => {
      if (removesOwnerStatus) {
        const violation = lastOwnerViolation(true, await this.lockAndCountOtherOwners(tx, organizationId, id));
        if (violation) return violation;
      }
      if (Object.keys(userPatch).length > 0) await tx.update(users).set(userPatch).where(eq(users.id, id));
      if (Object.keys(membershipPatch).length > 0) {
        await tx.update(organizationMembers).set(membershipPatch).where(and(eq(organizationMembers.userId, id), eq(organizationMembers.organizationId, organizationId)));
      }
      return null;
    });
    if (blocked) {
      await this.recordDenial(organizationId, actor, id, 'LAST_OWNER_PROTECTION_TRIGGERED', { attemptedRole: input.role });
      throw new ForbiddenException({ message: blocked, code: 'LAST_OWNER_PROTECTED' });
    }

    const updated = await this.findOrThrow(organizationId, id);

    // Net change in what this person can actually do, not just which raw array changed — this
    // catches a role change's cascading effect on default permissions in the same diff as an
    // explicit grant/revoke, which is what "permissions ajoutées et retirées" actually means to
    // whoever reads this log (docs/audits/permissions-audit.md §J action #7).
    const effectiveBefore = this.effectiveOf(existing);
    const effectiveAfter = this.effectiveOf(updated);
    const permissionsAdded = effectiveAfter.filter((key) => !effectiveBefore.includes(key));
    const permissionsRemoved = effectiveBefore.filter((key) => !effectiveAfter.includes(key));

    await this.audit.record({
      organizationId,
      actorEmail: actor.email,
      action: 'USER_UPDATED',
      resourceType: 'user',
      resourceId: id,
      metadata: {
        changingRole,
        changingPermissions,
        ...(changingRole ? { role: { from: existing.role, to: input.role } } : {}),
        ...(changingCustomRole ? { customRoleId: { from: existing.customRoleId, to: input.customRoleId } } : {}),
        ...(changingScope ? { scopedGroupIds: { from: existing.scopedGroupIds ?? null, to: input.scopedGroupIds } } : {}),
        ...(permissionsAdded.length ? { permissionsAdded } : {}),
        ...(permissionsRemoved.length ? { permissionsRemoved } : {}),
      },
    });
    return this.toResponse(updated);
  }

  /**
   * Corrects a member's sign-in address. The account is shared by every organisation it belongs to, so only an account that
   * belongs to THIS organisation alone can be changed from it; nobody ranked below the member (an owner's address only by an owner);
   * never a Humely platform account. The actor re-types their own password. Both the old and the new address are told, and the change
   * is audited. Every session the member had open is ended (`sessionsValidAfter`): they sign in again, with the new address.
   */
  async changeEmail(organizationId: string, actor: ActingUser, id: string, input: ChangeUserEmailDto) {
    const target = await this.findOrThrow(organizationId, id);
    // The actor's CURRENT role in this organisation, read afresh (the token's claim can be days old).
    const actorRole = await this.currentRole(organizationId, actor.sub);
    const rank = actorRole && id !== actor.sub ? hierarchyViolation(actorRole, target.role as Role) : null;
    if (rank) throw new ForbiddenException(target.role === 'OWNER' ? 'Seul un propriétaire peut corriger l’adresse d’un autre propriétaire.' : rank);
    const [account] = await this.database.client.select({ isPlatformAdmin: users.isPlatformAdmin }).from(users).where(eq(users.id, id));
    if (account?.isPlatformAdmin) throw new ForbiddenException('Ce compte est géré par l’équipe Humely : son adresse ne peut pas être modifiée ici.');
    if (await this.belongsElsewhere(organizationId, id)) throw new ConflictException('Ce compte appartient aussi à une autre organisation : son adresse ne peut pas être modifiée depuis celle-ci.');
    if (id !== actor.sub) {
      const takeover = accountTakeoverViolation(actor.permissions, this.effectiveOf(target), await loadScopedGroupIds(this.database, actor.sub, organizationId), (target.scopedGroupIds as string[] | null) ?? null);
      if (takeover) {
        await this.recordDenial(organizationId, actor, id, 'SENSITIVE_PERMISSION_DENIED', { attemptedEmailChange: true });
        throw new ForbiddenException(takeover);
      }
    }

    const [actorAccount] = await this.database.client.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, actor.sub));
    // 403, not 401: a 401 makes the app drop the session — a mistyped password must not sign the actor out.
    if (!actorAccount || !(await bcrypt.compare(input.password, actorAccount.passwordHash))) throw new ForbiddenException({ message: 'Mot de passe incorrect.', code: 'INVALID_PASSWORD' });

    if (input.email === target.email) throw new BadRequestException('C’est déjà l’adresse de ce compte.');
    const [taken] = await this.database.client.select({ id: users.id }).from(users).where(eq(users.email, input.email));
    if (taken) throw new ConflictException('Un compte existe déjà avec cette adresse.');

    try {
      await this.database.client.update(users).set({ email: input.email, sessionsValidAfter: new Date() }).where(eq(users.id, id));
    } catch (error) {
      // Two corrections racing for the same address: the unique index decides, the second one is told plainly.
      if ((error as { cause?: { code?: string }; code?: string }).cause?.code === '23505' || (error as { code?: string }).code === '23505') throw new ConflictException('Un compte existe déjà avec cette adresse.');
      throw error;
    }

    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'USER_EMAIL_CHANGED', resourceType: 'user', resourceId: id, metadata: { changes: { email: { from: target.email, to: input.email } } } });
    await this.securityAlerts.tellAddresses(organizationId, [target.email, input.email], {
      title: 'Adresse de connexion modifiée',
      lines: [`L’adresse de connexion du compte de ${target.name} est passée de ${target.email} à ${input.email}.`, 'Désormais, la connexion à Humely se fait avec la nouvelle adresse ; le mot de passe ne change pas.'],
      actorEmail: actor.email,
      link: '/settings/account/profile',
    });
    return this.toResponse(await this.findOrThrow(organizationId, id));
  }

  /**
   * Takes a member out of THIS organisation — their membership becomes REMOVED. The account itself (and its memberships elsewhere) is
   * untouched: a consultant who also works for other client organisations loses access here only. Before, the same action switched the
   * whole account off, in every organisation at once — which could leave another organisation without any active owner. The check
   * "someone else is still an owner" is made inside the transaction that holds the organisation's owner rows. They can be invited back.
   */
  async remove(organizationId: string, actor: ActingUser, id: string) {
    if (id === actor.sub) {
      await this.recordDenial(organizationId, actor, id, 'SELF_MODIFICATION_DENIED', { attemptedRemoval: true });
      throw new ForbiddenException('Vous ne pouvez pas vous retirer vous-même de l’organisation.');
    }
    const existing = await this.findOrThrow(organizationId, id);
    await this.assertOutranks(organizationId, actor, existing);
    const elevated = elevatedRemovalViolation(actor, existing.role as Role);
    if (elevated) {
      await this.recordDenial(organizationId, actor, id, 'ROLE_ASSIGNMENT_DENIED', { attemptedRemoval: true, currentRole: existing.role });
      throw new ForbiddenException(elevated);
    }

    const blocked = await this.database.client.transaction(async (tx) => {
      if (existing.role === 'OWNER') {
        const violation = lastOwnerViolation(true, await this.lockAndCountOtherOwners(tx, organizationId, id));
        if (violation) return violation;
      }
      await tx.update(organizationMembers).set({ status: 'REMOVED', removedAt: new Date() }).where(and(eq(organizationMembers.userId, id), eq(organizationMembers.organizationId, organizationId)));
      // "The organisation I last worked in" must not point at one they can no longer enter.
      await tx.update(users).set({ lastOrganizationId: null }).where(and(eq(users.id, id), eq(users.lastOrganizationId, organizationId)));
      return null;
    });
    if (blocked) {
      await this.recordDenial(organizationId, actor, id, 'LAST_OWNER_PROTECTION_TRIGGERED', { attemptedRemoval: true });
      throw new ForbiddenException({ message: blocked, code: 'LAST_OWNER_PROTECTED' });
    }
    await this.audit.record({
      organizationId,
      actorEmail: actor.email,
      action: 'MEMBER_REMOVED',
      resourceType: 'user',
      resourceId: id,
      metadata: { role: existing.role, permissionsRemoved: this.effectiveOf(existing) },
    });
    return { id, removed: true };
  }

  /**
   * What `remove()` WOULD say, without writing anything — not even the denial entries remove() keeps (a preview is not an attempt). The same
   * rules in the same order: not yourself, an active member, the hierarchy (the actor's rank read afresh), « Gérer les rôles » for an OWNER or ADMIN, the last owner. The last-owner count
   * here is not under the lock `remove()` takes: a preview is advice, the real removal re-decides.
   */
  async previewRemove(organizationId: string, actor: ActingUser, id: string): Promise<{ outcome: 'OK' | 'SKIPPED' | 'REFUSED'; message: string; role?: Role }> {
    if (id === actor.sub) return { outcome: 'REFUSED', message: 'Vous ne pouvez pas vous retirer vous-même de l’organisation (utilisez « Quitter »).' };
    const [target] = await this.database.client.select({ role: organizationMembers.role }).from(organizationMembers)
      .where(and(eq(organizationMembers.userId, id), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (!target) return { outcome: 'SKIPPED', message: 'Cette personne n’a pas d’accès ici.' };
    const actorRole = await this.currentRole(organizationId, actor.sub);
    if (!actorRole) return { outcome: 'REFUSED', message: 'Vous n’êtes plus membre de cette organisation.' };
    const role = target.role as Role;
    const hierarchy = hierarchyViolation(actorRole, role);
    if (hierarchy) return { outcome: 'REFUSED', message: hierarchy, role };
    const elevated = elevatedRemovalViolation(actor, role);
    if (elevated) return { outcome: 'REFUSED', message: elevated, role };
    if (role === 'OWNER') {
      const owners = await this.database.client.select({ userId: organizationMembers.userId, active: users.isActive }).from(organizationMembers).innerJoin(users, eq(users.id, organizationMembers.userId))
        .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, 'OWNER'), eq(organizationMembers.status, 'ACTIVE')));
      const violation = lastOwnerViolation(true, owners.filter((o) => o.active && o.userId !== id).length);
      if (violation) return { outcome: 'REFUSED', message: violation, role };
    }
    return { outcome: 'OK', message: 'Accès retiré.', role };
  }

  private async assertRoleChangeAllowed(organizationId: string, actor: ActingUser, role: Role, targetId?: string, currentRole?: Role) {
    const violation = roleChangeViolation(actor, role, currentRole);
    if (violation) {
      await this.recordDenial(organizationId, actor, targetId, 'ROLE_ASSIGNMENT_DENIED', { attemptedRole: role, ...(currentRole ? { currentRole } : {}) });
      throw new ForbiddenException(violation);
    }
  }

  private async assertPermissionEditAllowed(organizationId: string, actor: ActingUser, grants?: string[], revokes?: string[], targetId?: string) {
    const violation = permissionEditViolation(actor, grants, revokes);
    if (violation) {
      await this.recordDenial(organizationId, actor, targetId, 'PERMISSION_EDIT_DENIED', { attemptedGrants: grants ?? [], attemptedRevokes: revokes ?? [] });
      throw new ForbiddenException(violation);
    }
  }

  /** `resolvedRole` is the role this membership will have AFTER the operation (the new one if
   * changing, otherwise its current one) — a custom role is only ever compatible with ANALYST
   * (docs/audits/permissions-audit.md §J action #16). Assigning one is itself a permission-edit
   * decision, bounded by the exact same rule as a custom grant: the actor must already possess
   * every key the role contains — the role's OWN definition was already vetted against its
   * creator's scope at creation time (CustomRolesService), but that doesn't mean every ACTOR
   * assigning it afterward has the same authority, so the bound is re-checked here too. */
  private async assertCustomRoleAssignmentAllowed(organizationId: string, actor: ActingUser, resolvedRole: Role, customRoleId: string | null | undefined, targetId?: string) {
    if (customRoleId === undefined) return;
    const roleViolation = customRoleAssignmentViolation(resolvedRole, customRoleId);
    if (roleViolation) throw new BadRequestException(roleViolation);
    if (customRoleId === null) return;

    const [customRole] = await this.database.client.select().from(customRoles).where(and(eq(customRoles.id, customRoleId), eq(customRoles.organizationId, organizationId)));
    if (!customRole) throw new NotFoundException('Rôle personnalisé introuvable.');

    const violation = permissionEditViolation(actor, customRole.permissions as string[], []);
    if (violation) {
      await this.recordDenial(organizationId, actor, targetId, 'CUSTOM_ROLE_ASSIGNMENT_DENIED', { attemptedCustomRoleId: customRoleId, attemptedCustomRolePermissions: customRole.permissions });
      throw new ForbiddenException(violation);
    }
  }

  /** Setting someone's group scope (docs/audits/permissions-audit.md §J action #17) shapes what
   * they can see, so it's a permission-edit decision — `administration.permissions.manage` — and,
   * like a custom grant, bounded by the actor's OWN scope: a scoped actor can never hand out
   * unrestricted access, nor groups beyond their own (scopeAssignmentViolation). */
  private async assertScopeAssignmentAllowed(organizationId: string, actor: ActingUser, scopedGroupIds: string[] | null | undefined, targetId?: string) {
    if (scopedGroupIds === undefined) return;
    if (!actor.permissions.includes('administration.permissions.manage')) {
      await this.recordDenial(organizationId, actor, targetId, 'SCOPE_ASSIGNMENT_DENIED', { attemptedScopedGroupIds: scopedGroupIds });
      throw new ForbiddenException('Seul un titulaire de « Gérer les permissions » peut définir un périmètre d’accès.');
    }
    if (scopedGroupIds && scopedGroupIds.length > 0) {
      const found = await this.database.client.select({ id: groups.id }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, scopedGroupIds)));
      if (found.length !== new Set(scopedGroupIds).size) throw new NotFoundException('Un ou plusieurs groupes sont introuvables.');
    }
    const actorScope = await loadScopedGroupIds(this.database, actor.sub, organizationId);
    const violation = scopeAssignmentViolation(actorScope, scopedGroupIds);
    if (violation) {
      await this.recordDenial(organizationId, actor, targetId, 'SCOPE_ASSIGNMENT_DENIED', { attemptedScopedGroupIds: scopedGroupIds, actorScope });
      throw new ForbiddenException(violation);
    }
  }

  /** A denied privilege-escalation-relevant action (self-modification, an over-reaching role/permission
   * assignment, or the last-owner guard) — distinct from a routine insufficient-permission 403 on an
   * ordinary business action, which this deliberately does NOT log everywhere (that would just be
   * RBAC friction, not a signal worth keeping forever). `targetId` is omitted when there's no target
   * yet (e.g. a denied `create()`, before any user exists to point at).
   * docs/audits/permissions-audit.md §C SEC-8 ("tracer les refus 403 sur les actions sensibles"). */
  private async recordDenial(organizationId: string, actor: ActingUser, targetId: string | undefined, action: string, attempted: Record<string, unknown>) {
    await this.audit.record({ organizationId, actorEmail: actor.email, action, resourceType: 'user', resourceId: targetId, metadata: attempted });
  }

  private assertValidKeys(grants?: string[], revokes?: string[]) {
    const invalid = [...(grants ?? []), ...(revokes ?? [])].filter((key) => !isValidPermissionKey(key));
    if (invalid.length > 0) {
      throw new BadRequestException(`Clé(s) de permission inconnue(s) : ${invalid.join(', ')}`);
    }
  }

  /**
   * A member leaves an organisation on their own (the reseller handing a client over, a consultant ending a mandate). Their membership becomes
   * REMOVED — nothing else changes. An OWNER can leave only when another active OWNER remains (decided in the same transaction that holds the
   * owner rows, like every removal): an organisation is never left without someone accountable for it.
   */
  async leave(organizationId: string, actor: ActingUser) {
    const existing = await this.findOrThrow(organizationId, actor.sub);
    const blocked = await this.database.client.transaction(async (tx) => {
      if (existing.role === 'OWNER') {
        const violation = lastOwnerViolation(true, await this.lockAndCountOtherOwners(tx, organizationId, actor.sub));
        if (violation) return violation;
      }
      await tx.update(organizationMembers).set({ status: 'REMOVED', removedAt: new Date() }).where(and(eq(organizationMembers.userId, actor.sub), eq(organizationMembers.organizationId, organizationId)));
      await tx.update(users).set({ lastOrganizationId: null }).where(and(eq(users.id, actor.sub), eq(users.lastOrganizationId, organizationId)));
      return null;
    });
    if (blocked) throw new ForbiddenException({ message: 'Vous êtes le seul propriétaire de cette organisation : désignez d’abord un autre propriétaire (invitez quelqu’un avec ce rôle) avant de la quitter.', code: 'LAST_OWNER_PROTECTED' });
    await this.audit.record({ organizationId, actorEmail: actor.email, action: 'MEMBER_LEFT', resourceType: 'user', resourceId: actor.sub, metadata: { role: existing.role } });
    return { left: true };
  }

  /** Holds the organisation's active OWNER rows (FOR UPDATE) for the rest of the transaction, and says how many OWNERs other than
   * `excludingUserId` remain — the input the last-owner protection (lastOwnerViolation) needs. A second transaction touching the same
   * owners waits here, so it sees the first one's result instead of a stale count. */
  private async lockAndCountOtherOwners(tx: Tx, organizationId: string, excludingUserId: string): Promise<number> {
    const owners = await tx
      .select({ userId: organizationMembers.userId, active: users.isActive })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.role, 'OWNER'), eq(organizationMembers.status, 'ACTIVE')))
      // Always locked in the same order: two transactions racing for the same owners queue up instead of deadlocking.
      .orderBy(organizationMembers.id)
      .for('update', { of: organizationMembers });
    return owners.filter((o) => o.active && o.userId !== excludingUserId).length;
  }

  /** The actor's CURRENT role here, from the database (never the token's claim). */
  private async currentRole(organizationId: string, userId: string): Promise<Role | null> {
    const [row] = await this.database.client.select({ role: organizationMembers.role }).from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    return (row?.role as Role | undefined) ?? null;
  }

  /** Nobody acts on a member ranked above them (user-authorization-rules.hierarchyViolation), the actor's rank read afresh. */
  private async assertOutranks(organizationId: string, actor: ActingUser, target: MemberRow) {
    const actorRole = await this.currentRole(organizationId, actor.sub);
    if (!actorRole) throw new ForbiddenException('Vous n’êtes plus membre de cette organisation.');
    const violation = hierarchyViolation(actorRole, target.role as Role);
    if (violation) {
      await this.recordDenial(organizationId, actor, target.id, 'HIERARCHY_VIOLATION_DENIED', { actorRole, targetRole: target.role });
      throw new ForbiddenException(violation);
    }
  }

  /** Does this account belong to another organisation too (an ACTIVE membership elsewhere)? */
  private async belongsElsewhere(organizationId: string, userId: string): Promise<boolean> {
    const [elsewhere] = await this.database.client
      .select({ id: organizationMembers.id })
      .from(organizationMembers)
      .where(and(eq(organizationMembers.userId, userId), ne(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')))
      .limit(1);
    return Boolean(elsewhere);
  }

  private async findOrThrow(organizationId: string, id: string): Promise<MemberRow> {
    const [row] = await this.database.client
      .select(MEMBER_COLUMNS)
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
      .where(and(eq(organizationMembers.userId, id), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    if (!row) throw new NotFoundException('Utilisateur introuvable.');
    return row;
  }

  /** Shared by toResponse() and the audit-log before/after diffs in update()/deactivate() — one
   * definition of "what this row's effective permissions actually are" used everywhere. */
  private effectiveOf(row: MemberRow): string[] {
    return effectivePermissions(row.role as Role, (row.permissionGrants as string[]) ?? [], (row.permissionRevokes as string[]) ?? [], row.customRoleId ? ((row.customRolePermissions as string[]) ?? []) : undefined);
  }

  private toResponse(row: MemberRow) {
    const grants = (row.permissionGrants as string[]) ?? [];
    const revokes = (row.permissionRevokes as string[]) ?? [];
    const role = row.role as Role;
    return {
      id: row.id,
      email: row.email,
      name: row.name,
      firstName: row.firstName,
      lastName: row.lastName,
      role,
      permissionGrants: grants,
      permissionRevokes: revokes,
      customRoleId: row.customRoleId,
      scopedGroupIds: (row.scopedGroupIds as string[] | null) ?? null,
      // `null` when no custom role is attached — the role's OWN baseline otherwise (see
      // effectivePermissions's `customRolePermissions` param), distinct from `rolePermissions`
      // which always reflects the bare fixed-role default regardless of a custom role.
      rolePermissions: row.customRoleId ? ((row.customRolePermissions as string[]) ?? []) : (ROLE_DEFAULT_PERMISSIONS[role] ?? []),
      effectivePermissions: this.effectiveOf(row),
      createdAt: row.createdAt,
    };
  }
}
