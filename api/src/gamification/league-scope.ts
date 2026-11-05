import { and, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { groups } from '../db/schema';
import { loadScopedGroupIds, resolveScopedEmployeeIds } from '../employees/employee-scope';
import type { LeagueScope } from './scope';

/**
 * A membership limited to some groups (employees/employee-scope.ts) sees every management view of the League — names, ranks,
 * per-person figures, aggregates — for those groups' people only (scope.ts). Re-read from the membership each time.
 */
export async function loadLeagueScope(database: DatabaseService, userId: string, organizationId: string): Promise<LeagueScope> {
  const groupIds = await loadScopedGroupIds(database, userId, organizationId);
  if (groupIds === null) return null;
  const names = groupIds.length > 0
    ? await database.client.select({ name: groups.name }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, groupIds)))
    : [];
  return { groupIds, employeeIds: (await resolveScopedEmployeeIds(database, groupIds)) ?? [], groupNames: names.map((n) => n.name).sort((a, b) => a.localeCompare(b, 'fr')) };
}
