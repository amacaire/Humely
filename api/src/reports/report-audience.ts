import { ForbiddenException } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { loadEffectivePermissions } from '../auth/permissions.guard';
import { DatabaseService } from '../db/database.service';
import { groups } from '../db/schema';
import { loadScopedGroupIds, resolveScopedEmployeeIds } from '../employees/employee-scope';

/**
 * Who a report is computed for. A membership limited to some groups (organization_members.scopedGroupIds, employee-scope.ts)
 * sees reports computed on THOSE groups' people only — KPIs, curves, per-group table, campaigns, PDF, dashboard, campaign
 * report — never the organisation's figures nor another group's rates (S5). `scope: null` is the whole organisation.
 * `canSeeIndividuals` (reports.individual.view) decides whether a population smaller than the confidentiality threshold
 * (common/privacy-settings.ts) may still be shown.
 */
export type ReportAudience = {
  canSeeIndividuals: boolean;
  scope: { groupNames: string[]; employeeIds: string[] } | null;
};

/** Internal callers (archive cron, campaign report e-mail): the whole organisation, threshold applied to any narrowing. */
export const ORGANIZATION_AUDIENCE: ReportAudience = { canSeeIndividuals: false, scope: null };

/** Re-read on every request from the membership row, like every authorization-relevant field. */
export async function loadReportAudience(database: DatabaseService, userId: string, organizationId: string): Promise<ReportAudience> {
  const [permissions, scopedGroupIds] = await Promise.all([
    loadEffectivePermissions(database, userId, organizationId),
    loadScopedGroupIds(database, userId, organizationId),
  ]);
  const canSeeIndividuals = permissions.includes('reports.individual.view');
  if (scopedGroupIds === null) return { canSeeIndividuals, scope: null };
  const [employeeIds, names] = await Promise.all([
    resolveScopedEmployeeIds(database, scopedGroupIds),
    scopedGroupIds.length === 0
      ? Promise.resolve([] as Array<{ name: string }>)
      : database.client.select({ name: groups.name }).from(groups).where(and(eq(groups.organizationId, organizationId), inArray(groups.id, scopedGroupIds))),
  ]);
  return { canSeeIndividuals, scope: { groupNames: names.map((n) => n.name).sort((a, b) => a.localeCompare(b, 'fr')), employeeIds: employeeIds ?? [] } };
}

/** Organisation-wide documents (the frozen archive, a public share link) are not for a membership limited to some groups. */
export function assertWholeOrganization(audience: ReportAudience, message: string) {
  if (audience.scope) throw new ForbiddenException(message);
}
