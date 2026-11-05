import { inArray, sql, type AnyColumn, type SQL } from 'drizzle-orm';

/**
 * A membership limited to some groups (organization_members.scopedGroupIds, employees/employee-scope.ts) sees, in every
 * management view of the Cyber League, the people of its groups only — names, ranks, per-person figures and aggregates
 * alike, the same rule as the Reports (S5). `null` = the whole organisation; an empty list = nobody.
 */
export type LeagueScope = { employeeIds: string[]; groupIds: string[]; groupNames?: string[] } | null;

/** SQL condition restricting `column` (an employee id) to the scope: nothing to add without a scope, `false` for an empty one. */
export function inScope(column: AnyColumn, scope: LeagueScope): SQL | undefined {
  if (!scope) return undefined;
  return scope.employeeIds.length > 0 ? inArray(column, scope.employeeIds) : sql`false`;
}
