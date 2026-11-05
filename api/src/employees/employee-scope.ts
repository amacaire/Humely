import { and, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employeeGroups, organizationMembers } from '../db/schema';

/**
 * Group-scoped access (docs/audits/permissions-audit.md §J action #17) — additive and off by
 * default: `scopedGroupIds` on `organization_members` is `null` for every membership that existed
 * before this feature and for every new one unless explicitly scoped, which means fully
 * unrestricted, exactly the behavior this product has always had. A non-null value — including an
 * explicitly empty array, which means "scoped to nothing," never "unrestricted" — limits what a
 * membership can see/act on to employees belonging to at least one of these groups.
 *
 * Deliberately NOT enforced everywhere: this resolves to the concrete employee-id allowlist for
 * EMPLOYEE-ROW-LEVEL reads/writes (employees themselves, campaign recipients, training
 * assignments, individual risk scores) — never for organization-wide AGGREGATES (overall campaign
 * counts, risk trend/distribution across the whole org), which stay unscoped in this pass. Mixing
 * a scoped detail view with an unscoped headline number would be its own source of confusion, but
 * recomputing every aggregate per scope is a materially larger piece of work than this action
 * covers — documented here explicitly rather than silently narrowed.
 */

/** Re-read fresh from the membership row on every call — never cached, never trusted from the JWT
 * — same discipline as every other authorization-relevant field in this codebase. `null` = this
 * membership is unrestricted. */
export async function loadScopedGroupIds(database: DatabaseService, userId: string, organizationId: string): Promise<string[] | null> {
  const [membership] = await database.client
    .select({ scopedGroupIds: organizationMembers.scopedGroupIds })
    .from(organizationMembers)
    .where(and(eq(organizationMembers.userId, userId), eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
  const raw = membership?.scopedGroupIds as string[] | null | undefined;
  if (!raw) return null;
  return raw;
}

/** Resolves a scope (as returned by `loadScopedGroupIds`) into the concrete list of employee ids
 * it allows — `null` means unrestricted (the caller should apply no filter at all); an array
 * (possibly empty) is the exact allowlist. Employees are deduplicated (a person can be in several
 * allowed groups). */
export async function resolveScopedEmployeeIds(database: DatabaseService, scopedGroupIds: string[] | null): Promise<string[] | null> {
  if (scopedGroupIds === null) return null;
  if (scopedGroupIds.length === 0) return [];
  const rows = await database.client.select({ employeeId: employeeGroups.employeeId }).from(employeeGroups).where(inArray(employeeGroups.groupId, scopedGroupIds));
  return [...new Set(rows.map((r) => r.employeeId))];
}

/** The one call most controllers actually need: go straight from the authenticated user to the
 * concrete employee-id allowlist (or `null` for unrestricted). */
export async function loadScopedEmployeeIds(database: DatabaseService, userId: string, organizationId: string): Promise<string[] | null> {
  const scopedGroupIds = await loadScopedGroupIds(database, userId, organizationId);
  return resolveScopedEmployeeIds(database, scopedGroupIds);
}
