import { Injectable } from '@nestjs/common';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { riskSnapshots, trainingAssignments, trainingModules } from '../db/schema';
import { GamificationService } from '../gamification/gamification.service';
import { CURRENT_MODEL, buildCyberHealth } from './engine';
import { employeeFromRow } from './risk-query.service';
import { skillsFromDimensions } from './engine/skills';
import type { DimensionScores } from './engine/types';

/**
 * "Mon Cyber Health": the employee-facing read of the risk engine (a stage, a trajectory, strengths, next
 * steps — never the score, the level, the dimensions or anyone else's data), folded into "Mon espace"
 * (EmployeePortalService.getDashboard) rather than a standalone page of its own. Both callers already have
 * an organizationId + employeeId pair they've verified themselves (a resolved token), so nothing here ever
 * takes a raw token or does its own resolution.
 */
@Injectable()
export class RiskHealthService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
  ) {}

  /** The organisation's switch, and the subscription: a trial over without an active plan closes this reading, like the League. */
  private async shown(organizationId: string) {
    const settings = await this.gamification.getSettings(organizationId);
    return settings.cyberHealth && (await this.gamification.hasProductAccess(organizationId));
  }

  /** Skill bands (never numbers) from the employee's latest risk dimensions — the same visibility rule as viewFor. */
  async skillsFor(organizationId: string, employeeId: string) {
    if (!(await this.shown(organizationId))) return { enabled: false as const };
    const [row] = await this.database.client
      .select({ dimensions: riskSnapshots.dimensions })
      .from(riskSnapshots)
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.employeeId, employeeId), eq(riskSnapshots.calculationVersion, CURRENT_MODEL.version)))
      .orderBy(desc(riskSnapshots.calculatedOn))
      .limit(1);
    return { enabled: true as const, skills: skillsFromDimensions((row?.dimensions ?? {}) as DimensionScores) };
  }

  async viewFor(organizationId: string, employeeId: string) {
    if (!(await this.shown(organizationId))) return { enabled: false as const };
    const settings = await this.gamification.settingsInForce(organizationId);

    const [row] = await this.database.client
      .select()
      .from(riskSnapshots)
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.employeeId, employeeId), eq(riskSnapshots.calculationVersion, CURRENT_MODEL.version)))
      .orderBy(desc(riskSnapshots.calculatedOn))
      .limit(1);
    // The same courses as the person's list (a course with no published version cannot be opened, so it is not on it).
    const assigned = await this.database.client
      .select({ title: trainingModules.title, status: trainingAssignments.status })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId), isNotNull(trainingAssignments.versionId)))
      .orderBy(desc(trainingAssignments.createdAt));
    const pending = assigned.filter((a) => a.status !== 'COMPLETED');
    const health = buildCyberHealth(row ? employeeFromRow(row) : null, CURRENT_MODEL, { completed: assigned.length - pending.length, pending: pending.length });

    return { enabled: true as const, health, updatedOn: row?.calculatedOn ?? null, pendingTrainings: pending.slice(0, 5).map((p) => p.title), leagueEnabled: settings.enabled };
  }
}
