import { and, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { customRoles, organizationMembers, organizations, users } from '../db/schema';
import { effectivePermissions } from '../auth/permissions';
import type { ActingUser } from '../users/users.service';
import type { OrgStatus, Role } from './portfolio-rules';

export const MFA_REQUIRED_MESSAGE = 'Cette organisation exige la double authentification : activez-la sur votre compte pour y accéder depuis le portefeuille.';

/** An account's standing in ONE organisation, as every grouped action needs it: read in one query for all of them, never from the token. */
export type OrgAccess = {
  organizationId: string;
  name: string;
  status: OrgStatus;
  role: Role;
  permissions: Set<string>;
  requireMfa: boolean;
  deletionRequested: boolean;
  /** The organisation requires MFA and the account has none: no right there at all (`permissions` is empty), as no session may enter it. */
  mfaBlocked: boolean;
};

/**
 * An organisation that requires MFA lets no session in for an account without it (login, switch-organization, JwtAuthGuard). The portfolio reaches
 * an organisation WITHOUT a session in it, so it must apply the same rule itself: here, once, for every reader of `loadAccess` (audit of the
 * Organisation module, 2026-12-11 — the client summary, team, report and shares used to be readable, and a client suspendable, without MFA).
 */
export const mfaBlocks = (requireMfa: boolean, accountHasMfa: boolean): boolean => requireMfa && !accountHasMfa;

/**
 * The account's ACTIVE memberships (all of them, or among `organizationIds`) with their EFFECTIVE permissions — role defaults or custom role,
 * plus grants, minus revokes: exactly what `loadEffectivePermissions` computes for one organisation, here for many in a single query. An id the
 * account does not belong to is simply absent from the map: callers treat that as "not found", never as "forbidden".
 */
export async function loadAccess(database: DatabaseService, userId: string, organizationIds?: string[]): Promise<{ byId: Map<string, OrgAccess>; mfaEnabled: boolean }> {
  const [account] = await database.client.select({ mfaEnabled: users.mfaEnabled }).from(users).where(eq(users.id, userId));
  const conditions = [eq(organizationMembers.userId, userId), eq(organizationMembers.status, 'ACTIVE')];
  if (organizationIds) conditions.push(inArray(organizationMembers.organizationId, organizationIds));
  const rows = await database.client
    .select({
      organizationId: organizations.id, name: organizations.name, status: organizations.status, requireMfa: organizations.requireMfa, deletionRequestedAt: organizations.deletionRequestedAt,
      role: organizationMembers.role, grants: organizationMembers.permissionGrants, revokes: organizationMembers.permissionRevokes,
      customRoleId: organizationMembers.customRoleId, customRolePermissions: customRoles.permissions,
    })
    .from(organizationMembers)
    .innerJoin(organizations, eq(organizations.id, organizationMembers.organizationId))
    .leftJoin(customRoles, eq(customRoles.id, organizationMembers.customRoleId))
    .where(and(...conditions))
    .limit(1000);
  const byId = new Map<string, OrgAccess>();
  const mfaEnabled = Boolean(account?.mfaEnabled);
  for (const r of rows) {
    const mfaBlocked = mfaBlocks(r.requireMfa, mfaEnabled);
    byId.set(r.organizationId, {
      organizationId: r.organizationId,
      name: r.name,
      status: r.status as OrgStatus,
      role: r.role as Role,
      permissions: mfaBlocked ? new Set<string>() : new Set(effectivePermissions(r.role as Role, (r.grants as string[]) ?? [], (r.revokes as string[]) ?? [], r.customRoleId ? ((r.customRolePermissions as string[]) ?? []) : undefined)),
      requireMfa: r.requireMfa,
      deletionRequested: Boolean(r.deletionRequestedAt),
      mfaBlocked,
    });
  }
  return { byId, mfaEnabled };
}

/** The `ActingUser` the single-organisation services expect, for THIS organisation (role and permissions of the membership there). */
export const actingIn = (actor: { sub: string; email: string }, access: OrgAccess): ActingUser => ({ sub: actor.sub, email: actor.email, role: access.role, permissions: [...access.permissions] });
