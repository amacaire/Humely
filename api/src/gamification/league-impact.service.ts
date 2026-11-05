import { Injectable } from '@nestjs/common';
import { and, eq, gte, isNull, lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, employees, gamificationXpEvents, realPhishingReports, scenarioVersions } from '../db/schema';
import { IMPACT_V1, computeLeagueImpact, type Difficulty, type ImpactExposure, type LeagueImpact } from './engine';
import { GamificationService } from './gamification.service';
import { inScope, type LeagueScope } from './scope';

const DAY_MS = 86_400_000;
const DIFFICULTIES = new Set(['EASY', 'MEDIUM', 'HARD', 'EXPERT']);

export type LaunchSource = 'CHOSEN' | 'ACTIVATION' | 'FIRST_POINTS' | null;

/**
 * "Impact de la Cyber League" for the buyer: report rate and time to report before vs after the launch, on two windows of equal
 * length (engine/impact.ts). Aggregates only — a manager limited to some groups gets their groups' people only, and nothing at
 * all when that population is under the confidentiality threshold.
 */
@Injectable()
export class LeagueImpactService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
  ) {}

  /** The launch: the date the viewer chose (e.g. the day the League was announced), else the activation date recorded by the
   * settings, else the day the League first credited points (an estimate, flagged as such). */
  async launchOf(organizationId: string, chosen?: string | null): Promise<{ at: Date | null; source: LaunchSource }> {
    if (chosen && /^\d{4}-\d{2}-\d{2}$/.test(chosen) && !Number.isNaN(Date.parse(`${chosen}T00:00:00Z`))) return { at: new Date(`${chosen}T00:00:00Z`), source: 'CHOSEN' };
    const settings = await this.gamification.getSettings(organizationId);
    if (settings.enabledAt) return { at: new Date(settings.enabledAt), source: 'ACTIVATION' };
    const [first] = await this.database.client.select({ at: sql<string | null>`min(${gamificationXpEvents.createdAt})` }).from(gamificationXpEvents).where(eq(gamificationXpEvents.organizationId, organizationId));
    return first?.at ? { at: new Date(first.at), source: 'FIRST_POINTS' } : { at: null, source: null };
  }

  async impact(organizationId: string, opts: { launch?: string | null; within?: LeagueScope; now?: Date } = {}): Promise<LeagueImpact & { launchSource: LaunchSource; restricted: boolean }> {
    const now = opts.now ?? new Date();
    const within = opts.within ?? null;
    const { at, source } = await this.launchOf(organizationId, opts.launch);
    const restricted = Boolean(within);
    if (within) {
      const minSize = await this.gamification.privacyThreshold(organizationId);
      if (within.employeeIds.length < minSize) return { ...computeLeagueImpact({ launchAt: at, now, exposures: [], realReports: [] }), status: 'INSUFFICIENT_DATA', launchSource: source, restricted };
    }
    if (!at) return { ...computeLeagueImpact({ launchAt: null, now, exposures: [], realReports: [] }), launchSource: source, restricted };
    const span = IMPACT_V1.maxWindowDays * DAY_MS;
    const from = new Date(at.getTime() - span);
    const to = new Date(Math.min(at.getTime() + span, now.getTime()));
    const db = this.database.client;
    const rows = await db
      .select({
        sentAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'SENT'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        reportedAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'REPORTED'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        failedAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} in ('CLICKED', 'VISITED', 'FORM_SUBMITTED')), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        difficulty: scenarioVersions.difficulty,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, and(eq(employees.id, campaignRecipients.employeeId), eq(employees.organizationId, organizationId)))
      .leftJoin(scenarioVersions, eq(scenarioVersions.id, campaigns.scenarioVersionId))
      .innerJoin(campaignEvents, and(eq(campaignEvents.campaignRecipientId, campaignRecipients.id), eq(campaignEvents.organizationId, organizationId)))
      .where(and(eq(campaigns.organizationId, organizationId), inScope(campaignRecipients.employeeId, within), gte(campaignRecipients.sentAt, from), lt(campaignRecipients.sentAt, to)))
      .groupBy(campaignRecipients.id, scenarioVersions.difficulty);
    const exposures: ImpactExposure[] = rows
      .filter((r) => r.sentAt)
      .map((r) => ({
        sentAt: new Date(r.sentAt!),
        reportedAt: r.reportedAt ? new Date(r.reportedAt) : null,
        failedAt: r.failedAt ? new Date(r.failedAt) : null,
        difficulty: (DIFFICULTIES.has(r.difficulty ?? '') ? r.difficulty : 'MEDIUM') as Difficulty,
      }));
    const real = await db
      .select({ at: realPhishingReports.createdAt })
      .from(realPhishingReports)
      .leftJoin(employees, eq(employees.id, realPhishingReports.employeeId))
      .where(and(eq(realPhishingReports.organizationId, organizationId), gte(realPhishingReports.createdAt, from), lt(realPhishingReports.createdAt, to), within ? and(inScope(realPhishingReports.employeeId, within), isNull(employees.deletedAt)) : undefined));
    return { ...computeLeagueImpact({ launchAt: at, now, exposures, realReports: real.map((r) => r.at) }), launchSource: source, restricted };
  }
}
