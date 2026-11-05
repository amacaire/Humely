import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employeeGroups, employees, groups, leagueTeamChallenges } from '../db/schema';
import {
  TEAM_METRIC_LABELS, evaluateTeamChallenge, isSeasonClosed, isTeamMetric, isValidTeamTarget, parseSeasonKey, seasonKeyOf, seasonLabel, shiftSeasonKey, teamChallengeTitle,
  type TeamChallengeMetric,
} from './engine';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import type { LeagueScope } from './scope';

export interface TeamChallengeView {
  id: string;
  groupName: string;
  metric: TeamChallengeMetric;
  metricLabel: string;
  metricHelp: string;
  target: number;
  title: string;
  status: 'HIDDEN' | 'NO_DATA' | 'IN_PROGRESS' | 'REACHED' | 'MISSED';
  value: number | null;
  percent: number;
}

/**
 * Team challenges of the Cyber League: a monthly target on a team ratio (reports, participation, training completion), read from
 * the very counts of the team ranking (LeaderboardService.teamInputs). Part of the team ranking, so: Pro plan and team ranking on
 * (settingsInForce), teams at or above the organisation's confidentiality threshold only, no individual figure, no points.
 */
@Injectable()
export class TeamChallengesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly leaderboard: LeaderboardService,
  ) {}

  private async available(organizationId: string): Promise<boolean> {
    const s = await this.gamification.settingsInForce(organizationId);
    return s.enabled && s.xp && s.leaderboard && s.leaderboardTeams;
  }

  /**
   * The challenges of one month with their progress. `viewerId`: an employee sees the challenges of their own teams only;
   * `within`: a manager limited to some groups sees those groups' challenges only.
   */
  async list(organizationId: string, opts: { seasonKey?: string | null; viewerId?: string | null; within?: LeagueScope; now?: Date } = {}): Promise<{ enabled: boolean; season: { key: string; label: string; closed: boolean; current: boolean }; rows: TeamChallengeView[] }> {
    const now = opts.now ?? new Date();
    const tz = await this.gamification.timeZoneOf(organizationId);
    const currentKey = seasonKeyOf(now, tz);
    const key = opts.seasonKey && parseSeasonKey(opts.seasonKey) && opts.seasonKey <= shiftSeasonKey(currentKey, 1) ? opts.seasonKey : currentKey;
    const season = { key, label: seasonLabel(key), closed: isSeasonClosed(key, now, tz), current: key === currentKey };
    if (!(await this.available(organizationId))) return { enabled: false, season, rows: [] };
    const db = this.database.client;
    let groupFilter: string[] | null = opts.within ? opts.within.groupIds : null;
    if (opts.viewerId) {
      const mine = await db.select({ groupId: employeeGroups.groupId }).from(employeeGroups).innerJoin(groups, eq(groups.id, employeeGroups.groupId)).where(and(eq(employeeGroups.employeeId, opts.viewerId), eq(groups.organizationId, organizationId)));
      const ids = mine.map((m) => m.groupId);
      groupFilter = groupFilter ? groupFilter.filter((g) => ids.includes(g)) : ids;
    }
    if (groupFilter && groupFilter.length === 0) return { enabled: true, season, rows: [] };
    const challenges = await db
      .select({ id: leagueTeamChallenges.id, groupId: leagueTeamChallenges.groupId, metric: leagueTeamChallenges.metric, target: leagueTeamChallenges.target, groupName: groups.name })
      .from(leagueTeamChallenges)
      .innerJoin(groups, and(eq(groups.id, leagueTeamChallenges.groupId), eq(groups.organizationId, organizationId)))
      .where(and(eq(leagueTeamChallenges.organizationId, organizationId), eq(leagueTeamChallenges.seasonKey, key), groupFilter ? inArray(leagueTeamChallenges.groupId, groupFilter) : undefined))
      .orderBy(asc(groups.name), asc(leagueTeamChallenges.metric));
    if (challenges.length === 0) return { enabled: true, season, rows: [] };
    const bounds = parseSeasonKey(key, tz)!;
    const started = now.getTime() >= bounds.start.getTime();
    const inputs = started ? await this.leaderboard.teamInputs(organizationId, bounds.start, bounds.end) : [];
    const minSize = await this.gamification.privacyThreshold(organizationId);
    const rows = challenges.filter((c) => isTeamMetric(c.metric)).map((c) => {
      const metric = c.metric as TeamChallengeMetric;
      const team = inputs.find((t) => t.groupId === c.groupId) ?? null;
      const state = started ? evaluateTeamChallenge({ metric, target: c.target }, team, minSize, season.closed) : { status: 'NO_DATA' as const, value: null, target: c.target, percent: 0 };
      return { id: c.id, groupName: c.groupName, metric, metricLabel: TEAM_METRIC_LABELS[metric].short, metricHelp: TEAM_METRIC_LABELS[metric].help, title: teamChallengeTitle(c.groupName, metric, c.target, season.current), ...state };
    });
    // A team under the threshold shows nothing at all, not even that it has a challenge.
    return { enabled: true, season, rows: rows.filter((r) => r.status !== 'HIDDEN') };
  }

  /** The current month or the next one only (a past month cannot get a target after the fact). One per team, metric and month. */
  async create(organizationId: string, input: { groupId: string; metric: unknown; target: unknown; seasonKey?: string | null }, within: LeagueScope = null) {
    if (!(await this.available(organizationId))) throw new BadRequestException('Les défis d’équipe nécessitent le classement par équipes (offre Pro, réglage « Classement par équipes »).');
    if (!isTeamMetric(input.metric)) throw new BadRequestException('Indicateur inconnu.');
    if (!isValidTeamTarget(input.target)) throw new BadRequestException('L’objectif doit être un pourcentage entier entre 10 et 100.');
    const tz = await this.gamification.timeZoneOf(organizationId);
    const current = seasonKeyOf(new Date(), tz);
    const key = input.seasonKey ?? current;
    if (key !== current && key !== shiftSeasonKey(current, 1)) throw new BadRequestException('Un défi d’équipe porte sur le mois en cours ou le mois prochain.');
    if (within && !within.groupIds.includes(input.groupId)) throw new NotFoundException('Équipe introuvable.');
    const db = this.database.client;
    const [group] = await db.select({ id: groups.id, name: groups.name }).from(groups).where(and(eq(groups.id, input.groupId), eq(groups.organizationId, organizationId)));
    if (!group) throw new NotFoundException('Équipe introuvable.');
    const [size] = await db
      .select({ n: sql<number>`count(distinct ${employees.id})::int` })
      .from(employeeGroups)
      .innerJoin(employees, and(eq(employees.id, employeeGroups.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(eq(employeeGroups.groupId, group.id));
    const minSize = await this.gamification.privacyThreshold(organizationId);
    if ((size?.n ?? 0) < minSize) throw new BadRequestException(`Cette équipe compte moins de ${minSize} personnes (seuil de confidentialité) : ses résultats ne peuvent pas être affichés.`);
    const [row] = await db
      .insert(leagueTeamChallenges)
      .values({ organizationId, groupId: group.id, seasonKey: key, metric: input.metric, target: input.target })
      .onConflictDoNothing()
      .returning({ id: leagueTeamChallenges.id });
    if (!row) throw new ConflictException('Cette équipe a déjà un défi sur cet indicateur pour ce mois.');
    return { id: row.id, seasonKey: key, title: teamChallengeTitle(group.name, input.metric, input.target, key === current), groupName: group.name };
  }

  async remove(organizationId: string, id: string, within: LeagueScope = null) {
    const [row] = await this.database.client
      .delete(leagueTeamChallenges)
      .where(and(eq(leagueTeamChallenges.id, id), eq(leagueTeamChallenges.organizationId, organizationId), within ? inArray(leagueTeamChallenges.groupId, within.groupIds.length ? within.groupIds : ['00000000-0000-0000-0000-000000000000']) : undefined))
      .returning({ id: leagueTeamChallenges.id, seasonKey: leagueTeamChallenges.seasonKey });
    if (!row) throw new NotFoundException('Défi introuvable.');
    return row;
  }

  /** Teams that may receive a challenge (at or above the threshold), for the creation form. */
  async eligibleTeams(organizationId: string, within: LeagueScope = null) {
    const minSize = await this.gamification.privacyThreshold(organizationId);
    const teams = await this.leaderboard.teamInputs(organizationId, new Date(), new Date(), within);
    return { minSize, teams: teams.filter((t) => t.members >= minSize).map((t) => ({ id: t.groupId, name: t.name, members: t.members })).sort((a, b) => a.name.localeCompare(b.name, 'fr')) };
  }
}
