import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { and, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { campaignRecipients, campaigns, employeeGroups, employees, gamificationXpEvents, groups, trainingAssignments } from '../db/schema';
import { ACTIVE_EVENTS, GAMIFICATION_V1, buildTeamLeaderboard, effectiveSettings, periodStart, type Period, type TeamInput } from './engine';
import { GamificationService, leaderboardCachePrefix } from './gamification.service';
import type { LeagueScope } from './scope';

const CACHE_TTL_SECONDS = 300;

/**
 * The team ranking, the opaque per-person reference used to find "you" in any ranking, and the cache of the League's
 * rankings. The individual ranking itself is the season ranking (LeagueSeasonService.ranking): one score everywhere.
 */
@Injectable()
export class LeaderboardService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly cache: CacheService,
  ) {}

  /** Stable, tenant-salted opaque reference of a person for "Vous" matching. Not reversible to the id by a client. */
  static refOf(organizationId: string, employeeId: string): string {
    return createHash('sha256').update(`${organizationId}:${employeeId}`).digest('hex').slice(0, 24);
  }

  /** Only people who chose to take part (`employees.league_opt_in`) are ever ranked — whoever is looking. */
  /** Drops every cached board of the organization — called when someone changes whether they take part. */
  async invalidate(organizationId: string) {
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
  }

  /** Teams: ratios only; groups under the privacy threshold are hidden. Participation = share of members who ACTED in the period
   * (ACTIVE_EVENTS: reported, trained) — never a simulation merely left unclicked. `within`: a manager limited to some groups sees
   * those groups only, ranked among themselves (computed, never cached). */
  async teams(organizationId: string, period: Period, now = new Date(), within: LeagueScope = null) {
    const settings = await this.gamification.settingsInForce(organizationId);
    const minTeamSize = await this.gamification.privacyThreshold(organizationId);
    if (!settings.enabled || !settings.xp) return { period, rows: [], hidden: 0, minTeamSize, disabled: 'GAMIFICATION_OFF' as const };
    if (!settings.leaderboard || !settings.leaderboardTeams) return { period, rows: [], hidden: 0, minTeamSize, disabled: 'TEAMS_OFF' as const };

    const key = `${leaderboardCachePrefix(organizationId)}${period}:teams:${minTeamSize}`;
    const cached = within ? null : await this.cache.get<{ rows: unknown[]; hidden: number }>(key);
    if (cached && Array.isArray(cached.rows)) return { period, ...cached, minTeamSize, disabled: null };

    const from = periodStart(period, now, await this.gamification.timeZoneOf(organizationId));
    const inputs = await this.teamInputs(organizationId, from, null, within);
    const built = buildTeamLeaderboard(inputs, minTeamSize);
    if (!within) await this.cache.set(key, { rows: built.rows, hidden: built.hidden }, CACHE_TTL_SECONDS);
    return { period, rows: built.rows, hidden: built.hidden, minTeamSize, disabled: null };
  }

  /**
   * The raw counts behind every team ratio, per group, for [from, to) (`to` null = until now): members (active), people who ACTED,
   * simulation reports, simulations sent, trainings assigned/completed. Used by the team ranking and by the team challenges, so a
   * challenge reads exactly the figure the ranking shows. `within`: a manager limited to some groups gets those groups only.
   */
  async teamInputs(organizationId: string, from: Date | null, to: Date | null, within: LeagueScope = null): Promise<TeamInput[]> {
    const db = this.database.client;
    const fromIso = from?.toISOString();
    const teams = await db
      .select({ groupId: groups.id, name: groups.name, members: sql<number>`count(distinct ${employees.id})::int` })
      .from(groups)
      .innerJoin(employeeGroups, eq(employeeGroups.groupId, groups.id))
      .innerJoin(employees, and(eq(employees.id, employeeGroups.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(eq(groups.organizationId, organizationId))
      .groupBy(groups.id, groups.name);

    const xpFilter = and(fromIso ? gte(gamificationXpEvents.occurredAt, new Date(fromIso)) : undefined, to ? lt(gamificationXpEvents.occurredAt, to) : undefined);
    const xpRows = await db
      .select({ groupId: employeeGroups.groupId, participants: sql<number>`(count(distinct ${gamificationXpEvents.employeeId}) filter (where ${inArray(gamificationXpEvents.eventType, ACTIVE_EVENTS)}))::int`, reports: sql<number>`(count(*) filter (where ${gamificationXpEvents.eventType} = 'PHISHING_REPORTED'))::int` })
      .from(gamificationXpEvents)
      .innerJoin(employeeGroups, eq(employeeGroups.employeeId, gamificationXpEvents.employeeId))
      .innerJoin(employees, and(eq(employees.id, gamificationXpEvents.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(employees.organizationId, organizationId), xpFilter))
      .groupBy(employeeGroups.groupId);
    const exposureRows = await db
      .select({ groupId: employeeGroups.groupId, exposures: sql<number>`count(*)::int` })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employeeGroups, eq(employeeGroups.employeeId, campaignRecipients.employeeId))
      .innerJoin(employees, and(eq(employees.id, campaignRecipients.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(campaigns.organizationId, organizationId), eq(employees.organizationId, organizationId), sql`${campaignRecipients.sentAt} is not null`, fromIso ? gte(campaignRecipients.sentAt, new Date(fromIso)) : undefined, to ? lt(campaignRecipients.sentAt, to) : undefined))
      .groupBy(employeeGroups.groupId);
    const trainingRows = await db
      .select({ groupId: employeeGroups.groupId, assigned: sql<number>`count(*)::int`, completed: sql<number>`(count(*) filter (where ${trainingAssignments.status} = 'COMPLETED'))::int` })
      .from(trainingAssignments)
      .innerJoin(employeeGroups, eq(employeeGroups.employeeId, trainingAssignments.employeeId))
      .innerJoin(employees, and(eq(employees.id, trainingAssignments.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(employees.organizationId, organizationId), fromIso ? gte(trainingAssignments.createdAt, new Date(fromIso)) : undefined, to ? lt(trainingAssignments.createdAt, to) : undefined))
      .groupBy(employeeGroups.groupId);

    const by = <T extends { groupId: string }>(list: T[]) => new Map(list.map((r) => [r.groupId, r]));
    const xpBy = by(xpRows), expBy = by(exposureRows), trBy = by(trainingRows);
    const allowedGroups = within ? new Set(within.groupIds) : null;
    const inputs: TeamInput[] = teams.filter((t) => !allowedGroups || allowedGroups.has(t.groupId)).map((t) => ({
      groupId: t.groupId, name: t.name, members: t.members,
      participants: Math.min(t.members, xpBy.get(t.groupId)?.participants ?? 0),
      reports: xpBy.get(t.groupId)?.reports ?? 0,
      exposures: expBy.get(t.groupId)?.exposures ?? 0,
      trainingsAssigned: trBy.get(t.groupId)?.assigned ?? 0,
      trainingsCompleted: trBy.get(t.groupId)?.completed ?? 0,
    }));
    return inputs;
  }
}
