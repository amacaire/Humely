import type { Role } from '../auth/permissions';

// Pure, framework-free on purpose (no @nestjs import) so these decisions are unit-testable under
// Jest, which cannot load @nestjs/common's ESM build. UsersService wraps each non-null result as a
// ForbiddenException at the call site.

export type ActingUser = { sub: string; email: string; role: Role; permissions: string[] };

const ELEVATED_ROLES = new Set(['OWNER', 'ADMIN']);

/** A person can never change their own role, active status, or custom permissions — the first two
 * were already blocked; `changingPermissions` is included here deliberately (see
 * `permissionEditViolation` below for why leaving it out was a privilege-escalation path,
 * docs/audits/permissions-audit.md §C SEC-1). */
export function selfTargetViolation(actorSub: string, targetId: string, changingRole: boolean, changingActive: boolean, changingPermissions: boolean): string | null {
  if (actorSub === targetId && (changingRole || changingActive || changingPermissions)) {
    return 'Vous ne pouvez pas modifier votre propre rôle, statut ou permissions personnalisées.';
  }
  return null;
}

/** Assigning OWNER/ADMIN is itself a permission-system decision (it hands out every default
 * permission for that role), so it requires the same key as editing permissions directly —
 * otherwise a plain "users.edit" grant would be a backdoor into full admin access. Taking that
 * status AWAY is the same decision (product rule of 2026-12-11): without the key, an ADMIN could
 * push their fellow ADMINs aside. `currentRole` is the target's role before the change (absent for
 * an invitation, where nothing is taken away). */
export function roleChangeViolation(actor: ActingUser, role: Role, currentRole?: Role): string | null {
  const touchesElevated = ELEVATED_ROLES.has(role) || (currentRole !== undefined && currentRole !== role && ELEVATED_ROLES.has(currentRole));
  if (touchesElevated && !actor.permissions.includes('administration.roles.manage')) {
    return currentRole !== undefined && ELEVATED_ROLES.has(currentRole) && !ELEVATED_ROLES.has(role)
      ? 'Seul un titulaire de « Gérer les rôles » peut retirer le rôle Propriétaire ou Administrateur.'
      : 'Seul un titulaire de « Gérer les rôles » peut attribuer le rôle OWNER ou ADMIN.';
  }
  return null;
}

/** Removing an OWNER or ADMIN from the organisation ends that status too, so it needs the same key
 * as demoting them (`roleChangeViolation`) — otherwise removal would be the way around the rule. */
export function elevatedRemovalViolation(actor: ActingUser, targetRole: Role): string | null {
  if (ELEVATED_ROLES.has(targetRole) && !actor.permissions.includes('administration.roles.manage')) {
    return 'Seul un titulaire de « Gérer les rôles » peut retirer un administrateur ou un propriétaire de l’organisation.';
  }
  return null;
}

/** `administration.permissions.manage` is meant to let an OWNER delegate "manage custom grants"
 * narrowly, without handing out every other capability — but that only holds if the holder can
 * never touch a permission key they don't themselves possess. Without this bound, holding this one
 * key would let its holder grant themselves or anyone else `administration.roles.manage` and
 * escalate to full OWNER-equivalent control — confirmed exploitable before this check existed,
 * docs/audits/permissions-audit.md §C (SEC-1/SEC-5). OWNER always passes (every key is in its own
 * effective set), so this never restricts the one role meant to hold every key. */
export function permissionEditViolation(actor: ActingUser, grants?: string[], revokes?: string[]): string | null {
  const touched = [...(grants ?? []), ...(revokes ?? [])];
  if (touched.length === 0) return null;
  if (!actor.permissions.includes('administration.permissions.manage')) {
    return 'Seul un titulaire de « Gérer les permissions » peut attribuer des permissions personnalisées.';
  }
  const beyondOwnScope = touched.filter((key) => !actor.permissions.includes(key));
  if (beyondOwnScope.length > 0) {
    return `Vous ne pouvez pas déléguer une permission que vous ne possédez pas vous-même : ${beyondOwnScope.join(', ')}`;
  }
  return null;
}

/** A named custom role (docs/audits/permissions-audit.md §J action #16) is additive alongside the
 * fixed roles, never a replacement for them — assignable only to an ANALYST-tier membership, so
 * OWNER/ADMIN's own fixed semantics (last-owner protection, administration.* defaults) are never in
 * question for a membership that also carries a custom role. `resolvedRole` is the role this
 * membership will have AFTER the operation (the new role if one is being set, otherwise its
 * existing one) — the caller's job to resolve, so this stays a pure, framework-free check. */
export function customRoleAssignmentViolation(resolvedRole: Role, customRoleId: string | null | undefined): string | null {
  if (customRoleId && resolvedRole !== 'ANALYST') {
    return 'Un rôle personnalisé ne peut être attribué qu’à un profil Analyste.';
  }
  return null;
}

const RANK: Record<Role, number> = { OWNER: 3, ADMIN: 2, ANALYST: 1 };

/**
 * Nobody acts on a member ranked above them. Holding "modify users" / "remove users" is not enough: an ADMIN must never be able to
 * remove, rename or re-scope an OWNER (the same rule `changeEmail` already applied to the OWNER's address), nor an ANALYST with a
 * custom "users.edit" grant an ADMIN. Peers (same rank) may act on each other; acting on oneself is the caller's own check. Both roles
 * are re-read from the database by the caller — never the JWT's claim, which can be days old.
 */
export function hierarchyViolation(actorRole: Role, targetRole: Role): string | null {
  if (RANK[actorRole] >= RANK[targetRole]) return null;
  return targetRole === 'OWNER'
    ? 'Seul un propriétaire peut agir sur un autre propriétaire.'
    : 'Vous ne pouvez pas agir sur un membre dont le rôle est supérieur au vôtre.';
}

/** Two scopes are the same when both unrestricted (null) or both the same set of groups. */
export function sameScope(a: string[] | null, b: string[] | null): boolean {
  if (a === null || b === null) return a === b;
  const set = new Set(a);
  return set.size === new Set(b).size && b.every((id) => set.has(id));
}

/** Group scope (docs/audits/permissions-audit.md §J action #17) is bounded like a custom grant: an
 * actor who is themselves scoped can never hand out unrestricted access (`null`), nor any group
 * outside their own scope — otherwise scoping would be a laundering path around itself. An
 * unrestricted actor (`actorScope === null`) can set any scope. */
export function scopeAssignmentViolation(actorScope: string[] | null, targetScope: string[] | null): string | null {
  if (actorScope === null) return null;
  if (targetScope === null) return 'Vous ne pouvez pas attribuer un accès sans périmètre : le vôtre est lui-même limité.';
  const outside = targetScope.filter((id) => !actorScope.includes(id));
  if (outside.length > 0) return 'Vous ne pouvez pas attribuer un groupe hors de votre propre périmètre.';
  return null;
}

/** An organization must never end up with zero active OWNERs — nobody would be left who can
 * manage billing/deletion/administration.* by default, recoverable only via direct platform/DB
 * intervention (docs/audits/permissions-audit.md §C SEC-2, confirmed independently by three
 * separate audit passes). `removesOwnerStatus` is true when the target currently IS an active
 * OWNER and this action would end that — either a role change away from OWNER, or deactivation
 * while still OWNER; staying OWNER or reactivating never trips this. The DB count of how many
 * OTHER active OWNERs exist (excluding the target) is the caller's job — this function only
 * decides what to do with that count, so it stays framework-free and unit-testable. */
export function lastOwnerViolation(removesOwnerStatus: boolean, otherActiveOwnersRemaining: number): string | null {
  if (!removesOwnerStatus) return null;
  if (otherActiveOwnersRemaining > 0) return null;
  return 'Impossible : cette personne est la seule propriétaire active de l’organisation. Désignez d’abord un autre propriétaire avant de continuer.';
}

/**
 * Changing someone's sign-in address hands their account to whoever controls the new address (a password reset is enough). So it is only
 * allowed to an actor who already holds everything that account holds: every permission key and at least the same reach. Otherwise an
 * ADMIN without « Gérer les rôles » could move a fellow ADMIN's address — one granted that key — to a mailbox of theirs and inherit the key,
 * the very escalation `permissionEditViolation` closes for direct grants (audit of the Configuration, 2026-12-11). Rank alone
 * (`hierarchyViolation`) does not see it: peers of the same rank can hold very different keys.
 */
export function accountTakeoverViolation(actorPermissions: string[], targetPermissions: string[], actorScope: string[] | null, targetScope: string[] | null): string | null {
  const held = new Set(actorPermissions);
  const beyond = targetPermissions.filter((key) => !held.has(key));
  if (beyond.length > 0) return `Ce compte détient des droits que vous n’avez pas (${beyond.join(', ')}) : seul un membre qui les détient aussi, ou un propriétaire, peut corriger son adresse.`;
  if (scopeAssignmentViolation(actorScope, targetScope)) return 'Ce compte voit des groupes hors de votre périmètre : seul un membre qui les voit aussi peut corriger son adresse.';
  return null;
}
