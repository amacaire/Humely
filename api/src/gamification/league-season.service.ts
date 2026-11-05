import { Injectable, Logger } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lt, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { employeeBadges, employees, gamificationBadges, gamificationProfiles, gamificationXpEvents, leagueSeasonResults, leagueSeasons } from '../db/schema';
import {
  ACTIVE_EVENTS, SEASON_V1, collectiveGoal, daysLeftInSeason, effectiveSettings, isSeasonClosed, levelForXp, maskName, parseSeasonKey, percentBand, pointsToOvertake, previousSeasonKey,
  rankSeason, recentSeasonKeys, risingStar, scoreSeason, scoringRules, seasonHistory, seasonKeyOf, seasonLabel, seasonOutcome, seasonRuleSummary, shiftSeasonKey,
  type DisplayMode, type GamificationSettings, type Ranked, type SeasonEvent, type SeasonScore,
} from './engine';
import { GamificationService, leaderboardCachePrefix } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import { inScope, type LeagueScope } from './scope';

const CACHE_TTL_SECONDS = 300;
const MAX_ROWS = 500;
const MAX_BACKFILL_MONTHS = 12;
const RARITY_WEIGHT: Record<string, number> = { LEGENDARY: 4, RARE: 3, UNCOMMON: 2, COMMON: 1 };

interface Candidate {
  employeeId: string;
  firstName: string;
  lastName: string;
  avatarUrl: string | null;
  totalXp: number;
  score: SeasonScore;
  previous: SeasonScore;
  previousScore: number;
}

/** One line of a season ranking, already masked. `ref` is the opaque, tenant-salted reference used to find "you". */
export interface SeasonRow {
  ref: string;
  rank: number;
  tied: boolean;
  label: string;
  /** null in anonymous mode: nobody is identified by initials there. */
  initials: string | null;
  /** Profile photo: only ever set when the view shows names. */
  avatarUrl: string | null;
  level: number;
  levelName: string;
  levelIcon: string;
  score: number;
  previousScore: number;
  previousRank: number | null;
  activeWeeks: number;
  /** Only for the podium: recognition already earned (kept out of the cache key space of individuals: no id, no e-mail). */
  extras?: { titles: number; badges: { slug: string; name: string; icon: string; rarity: string; tier: string }[] };
}

/** One line of THE individual ranking: `value` = season points of the month. */
export interface RankingRow { rank: number; tied: boolean; label: string; level: number; levelName: string; value: number; you: boolean; avatarUrl?: string | null }

interface SeasonView {
  rows: SeasonRow[];
  /** People who chose to take part AND scored this month — the only ones ranked anywhere. */
  participants: number;
  /** Everybody who scored this month, taking part or not: only ever used as a count (the collective goal). */
  scorers: number;
  /** Their opaque refs — to count, for a manager limited to some groups, the scorers of those groups only. */
  scorerRefs: string[];
  population: number;
  titleEligible: boolean;
  rising: SeasonRow | null;
}

const initialsOf = (first: string, last: string) => `${(first.trim()[0] ?? '').toUpperCase()}${(last.trim()[0] ?? '').toUpperCase()}` || null;

/**
 * Monthly seasons of the Cyber League: ranking, podium, "Employé Cyber du Mois", palmarès, personal position.
 * Scores are ALWAYS recomputed from the XP journal (the truth) by the pure engine (`engine/season.ts`); the only thing
 * persisted is the outcome of a CLOSED season, once, so a later backfill can never rewrite a title already awarded.
 * Privacy is applied here, on the server, exactly like the leaderboards: masked labels, opaque refs, no ids in the cache.
 * Taking part is the employee's own choice (`employees.league_opt_in`, off by default): ONLY people who chose to take part
 * are ranked, put on the podium, given a title or listed in the palmarès — and leaving removes them from all of it at once,
 * past months included. Everyone keeps their own points, history and badges, visible to themselves.
 */
@Injectable()
export class LeagueSeasonService {
  private readonly logger = new Logger(LeagueSeasonService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly cache: CacheService,
  ) {}

  // ---------------------------------------------------------------------------------------------
  // Computation
  // ---------------------------------------------------------------------------------------------

  /** Unmasked ranking of the people who take part (internal: carries employee ids, never cached, never returned). */
  private async computeRanked(organizationId: string, key: string): Promise<{ ranked: Ranked<Candidate>[]; population: number; scorers: number; scorerIds: string[] }> {
    // Months of the organisation's time zone: an action at 00:30 on the 1st (local time) belongs to the new month.
    const tz = await this.gamification.timeZoneOf(organizationId);
    const bounds = parseSeasonKey(key, tz)!;
    const previousStart = parseSeasonKey(previousSeasonKey(key), tz)!.start;
    const db = this.database.client;
    const people = await db
      .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, avatarUrl: employees.avatarUrl, optedIn: employees.leagueOptIn, totalXp: sql<number>`coalesce(${gamificationProfiles.totalXp}, 0)::int` })
      .from(employees)
      .leftJoin(gamificationProfiles, and(eq(gamificationProfiles.employeeId, employees.id), eq(gamificationProfiles.organizationId, organizationId)))
      // Active people only: someone inactive (left, on hold) is neither ranked nor counted in the collective goal.
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')));
    const events = await db
      .select({ employeeId: gamificationXpEvents.employeeId, eventType: gamificationXpEvents.eventType, xp: gamificationXpEvents.xpAmount, at: gamificationXpEvents.occurredAt, sourceId: gamificationXpEvents.sourceId })
      .from(gamificationXpEvents)
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), gte(gamificationXpEvents.occurredAt, previousStart), lt(gamificationXpEvents.occurredAt, bounds.end)));
    const byEmployee = new Map<string, SeasonEvent[]>();
    for (const e of events) {
      const list = byEmployee.get(e.employeeId) ?? [];
      list.push({ eventType: e.eventType, xp: e.xp, at: e.at, sourceId: e.sourceId });
      byEmployee.set(e.employeeId, list);
    }
    const previousKey = previousSeasonKey(key);
    const candidates: Candidate[] = [];
    const scorerIds: string[] = [];
    for (const person of people) {
      const list = byEmployee.get(person.id);
      if (!list) continue;
      const score = scoreSeason(list, key, tz);
      // The collective goal counts people who ACTED this month (ACTIVE_EVENTS), not merely those who did not click.
      if (list.some((e) => e.at >= bounds.start && e.at < bounds.end && e.xp > 0 && (ACTIVE_EVENTS as string[]).includes(e.eventType))) scorerIds.push(person.id);
      if (!person.optedIn) continue;
      const previous = scoreSeason(list, previousKey, tz);
      candidates.push({ employeeId: person.id, firstName: person.firstName, lastName: person.lastName, avatarUrl: person.avatarUrl, totalXp: person.totalXp, score, previous, previousScore: previous.score });
    }
    return { ranked: rankSeason(candidates), population: people.length, scorers: scorerIds.length, scorerIds };
  }

  private async badgesAndTitles(organizationId: string, ids: string[]) {
    if (ids.length === 0) return new Map<string, NonNullable<SeasonRow['extras']>>();
    const db = this.database.client;
    const badges = await db
      .select({ employeeId: employeeBadges.employeeId, slug: gamificationBadges.slug, name: gamificationBadges.name, icon: gamificationBadges.icon, rarity: gamificationBadges.rarity, tier: employeeBadges.tier, unlockedAt: employeeBadges.unlockedAt })
      .from(employeeBadges)
      .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
      .where(and(eq(employeeBadges.organizationId, organizationId), inArray(employeeBadges.employeeId, ids)));
    const titles = await this.titleCounts(organizationId, ids);
    const out = new Map<string, NonNullable<SeasonRow['extras']>>();
    for (const id of ids) {
      const best = badges
        .filter((b) => b.employeeId === id)
        .sort((a, b) => (RARITY_WEIGHT[b.rarity] ?? 0) - (RARITY_WEIGHT[a.rarity] ?? 0) || b.unlockedAt.getTime() - a.unlockedAt.getTime())
        .slice(0, 2)
        .map(({ slug, name, icon, rarity, tier }) => ({ slug, name, icon, rarity, tier }));
      out.set(id, { titles: titles.get(id) ?? 0, badges: best });
    }
    return out;
  }

  /** Number of "Employé Cyber du Mois" titles per person (all of them, or only the given people) — of people who take part:
   * a title is a ranking result, and leaving the league withdraws it from every view of others. */
  async titleCounts(organizationId: string, ids?: string[]): Promise<Map<string, number>> {
    if (ids && ids.length === 0) return new Map();
    const rows = await this.database.client
      .select({ employeeId: leagueSeasonResults.employeeId, n: sql<number>`count(*)::int` })
      .from(leagueSeasonResults)
      .innerJoin(leagueSeasons, eq(leagueSeasons.id, leagueSeasonResults.seasonId))
      .innerJoin(employees, and(eq(employees.id, leagueSeasonResults.employeeId), eq(employees.status, 'ACTIVE'), eq(employees.leagueOptIn, true)))
      .where(and(eq(leagueSeasonResults.organizationId, organizationId), eq(leagueSeasonResults.kind, 'PODIUM'), eq(leagueSeasonResults.rank, 1), eq(leagueSeasons.titleAwarded, true), ids ? inArray(leagueSeasonResults.employeeId, ids) : undefined))
      .groupBy(leagueSeasonResults.employeeId);
    return new Map(rows.map((r) => [r.employeeId, r.n]));
  }

  /** Masked, cacheable view of a season. */
  private async view(organizationId: string, key: string, mode: DisplayMode): Promise<SeasonView> {
    // The display mode (names for managers who may see them, the organisation's alias/initials mode for everyone else) is part of
    // the key: the masked labels differ, so each mode keeps its own view instead of overwriting the other's at every alternation.
    const cacheKey = `${leaderboardCachePrefix(organizationId)}season:${key}:${await this.gamification.timeZoneOf(organizationId)}:${mode}`;
    const cached = await this.cache.get<SeasonView & { mode: DisplayMode }>(cacheKey);
    if (cached && cached.mode === mode && Array.isArray(cached.rows) && Array.isArray(cached.scorerRefs)) return cached;

    const { ranked, population, scorers, scorerIds } = await this.computeRanked(organizationId, key);
    const previousRanks = new Map(rankSeason(ranked.map((c) => ({ employeeId: c.employeeId, score: c.previous }))).map((c) => [c.employeeId, c.rank] as const));
    const outcome = seasonOutcome(ranked);
    const rising = risingStar(ranked);
    const highlighted = [...outcome.podium.map((p) => p.employeeId), ...(rising ? [rising.employeeId] : [])];
    const extras = await this.badgesAndTitles(organizationId, highlighted);
    let aliasCount = 0;
    const toRow = (c: Ranked<Candidate>, withExtras: boolean): SeasonRow => {
      const level = levelForXp(c.totalXp);
      // A neutral alias: with the level in it, a small team could tell who is who.
      const n = aliasCount + 1;
      aliasCount = n;
      return {
        ref: LeaderboardService.refOf(organizationId, c.employeeId),
        rank: c.rank,
        tied: c.tied,
        label: maskName(c.firstName, c.lastName, mode, `Participant ${n}`),
        initials: mode === 'ANONYMOUS' ? null : initialsOf(c.firstName, c.lastName),
        avatarUrl: mode === 'NAMES' ? c.avatarUrl ?? null : null,
        level: level.level,
        levelName: level.name,
        levelIcon: level.icon,
        score: c.score.score,
        previousScore: c.previousScore,
        previousRank: previousRanks.get(c.employeeId) ?? null,
        activeWeeks: c.score.activeWeeks,
        ...(withExtras ? { extras: extras.get(c.employeeId) ?? { titles: 0, badges: [] } } : {}),
      };
    };
    const podiumIds = new Set(outcome.podium.map((p) => p.employeeId));
    const rows = ranked.slice(0, MAX_ROWS).map((c) => toRow(c, podiumIds.has(c.employeeId)));
    const risingRow = rising ? (rows.find((r) => r.rank === rising.rank) ? { ...rows.find((r) => r.rank === rising.rank)!, extras: extras.get(rising.employeeId) ?? { titles: 0, badges: [] } } : toRow(rising, true)) : null;
    const built: SeasonView & { mode: DisplayMode } = { mode, rows, participants: outcome.participants, scorers, scorerRefs: scorerIds.map((id) => LeaderboardService.refOf(organizationId, id)), population, titleEligible: outcome.titleEligible, rising: risingRow };
    await this.cache.set(cacheKey, built, CACHE_TTL_SECONDS);
    return built;
  }

  // ---------------------------------------------------------------------------------------------
  // Closing a season (once, idempotent)
  // ---------------------------------------------------------------------------------------------

  /** Persists the outcome of a CLOSED season. Racing callers are safe: the unique index makes the second one a no-op. */
  async finalizeSeason(organizationId: string, key: string, now = new Date()): Promise<boolean> {
    if (!parseSeasonKey(key) || !isSeasonClosed(key, now, await this.gamification.timeZoneOf(organizationId))) return false;
    const db = this.database.client;
    const [existing] = await db.select({ id: leagueSeasons.id }).from(leagueSeasons).where(and(eq(leagueSeasons.organizationId, organizationId), eq(leagueSeasons.seasonKey, key)));
    if (existing) return false;
    const { ranked } = await this.computeRanked(organizationId, key);
    const outcome = seasonOutcome(ranked);
    // A month nobody played in has nothing to record (and nothing to close): it is simply recomputed if someone looks at it.
    if (outcome.participants === 0) return false;
    const rising = risingStar(ranked);
    const [season] = await db
      .insert(leagueSeasons)
      .values({ organizationId, seasonKey: key, participants: outcome.participants, titleAwarded: outcome.titleEligible, scoringVersion: SEASON_V1.version })
      .onConflictDoNothing()
      .returning({ id: leagueSeasons.id });
    if (!season) return false;
    const results = [
      ...outcome.podium.map((p) => ({ seasonId: season.id, organizationId, employeeId: p.employeeId, kind: 'PODIUM', rank: p.rank, score: p.score.score, previousScore: p.previousScore })),
      ...(rising ? [{ seasonId: season.id, organizationId, employeeId: rising.employeeId, kind: 'RISING', rank: 1, score: rising.score.score, previousScore: rising.previousScore }] : []),
    ];
    if (results.length > 0) await db.insert(leagueSeasonResults).values(results).onConflictDoNothing();
    await this.gamification.invalidate(organizationId);
    return true;
  }

  /** Closes every finished month that has activity and is not closed yet (nightly job; also what makes the history appear after a backfill). */
  async finalizeClosedSeasons(organizationId: string, now = new Date()): Promise<number> {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled || !settings.xp || !settings.recognition) return 0;
    const [first] = await this.database.client.select({ at: sql<Date | null>`min(${gamificationXpEvents.occurredAt})` }).from(gamificationXpEvents).where(eq(gamificationXpEvents.organizationId, organizationId));
    if (!first?.at) return 0;
    const tz = await this.gamification.timeZoneOf(organizationId);
    const lastClosed = previousSeasonKey(seasonKeyOf(now, tz));
    let key = seasonKeyOf(new Date(first.at), tz);
    const floor = shiftSeasonKey(lastClosed, -(MAX_BACKFILL_MONTHS - 1));
    if (key < floor) key = floor;
    let closed = 0;
    for (; key <= lastClosed; key = shiftSeasonKey(key, 1)) {
      try {
        if (await this.finalizeSeason(organizationId, key, now)) closed += 1;
      } catch (error) {
        this.logger.warn(`season ${key} not finalised (org=${organizationId}): ${(error as Error).message}`);
      }
    }
    return closed;
  }

  /**
   * What the end-of-season recap e-mail needs for a CLOSED month (league-recap.service.ts), for everyone at once: each person's
   * season points (the League's own score), the actions that counted, their rank only when they take part in a ranking the
   * organisation shows (private to them, like "Ma position"), the podium and the title as recorded at closing, the collective goal.
   */
  async recapFacts(organizationId: string, key: string, now = new Date()) {
    const settings = await this.gamification.settingsInForce(organizationId);
    const tz = await this.gamification.timeZoneOf(organizationId);
    const bounds = parseSeasonKey(key, tz);
    if (!bounds || !isSeasonClosed(key, now, tz)) return null;
    if (settings.recognition) await this.finalizeSeason(organizationId, key, now).catch((e) => this.logger.warn(`finalize ${key}: ${(e as Error).message}`));
    const { ranked, population, scorers } = await this.computeRanked(organizationId, key);
    const previousStart = parseSeasonKey(previousSeasonKey(key), tz)!.start;
    const events = await this.database.client
      .select({ employeeId: gamificationXpEvents.employeeId, eventType: gamificationXpEvents.eventType, xp: gamificationXpEvents.xpAmount, at: gamificationXpEvents.occurredAt, sourceId: gamificationXpEvents.sourceId })
      .from(gamificationXpEvents)
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), gte(gamificationXpEvents.occurredAt, previousStart), lt(gamificationXpEvents.occurredAt, bounds.end)));
    const byEmployee = new Map<string, SeasonEvent[]>();
    for (const e of events) {
      const list = byEmployee.get(e.employeeId) ?? [];
      list.push({ eventType: e.eventType, xp: e.xp, at: e.at, sourceId: e.sourceId });
      byEmployee.set(e.employeeId, list);
    }
    const [season] = await this.database.client.select({ id: leagueSeasons.id, titleAwarded: leagueSeasons.titleAwarded }).from(leagueSeasons).where(and(eq(leagueSeasons.organizationId, organizationId), eq(leagueSeasons.seasonKey, key)));
    const podium = season
      ? await this.database.client.select({ employeeId: leagueSeasonResults.employeeId, rank: leagueSeasonResults.rank }).from(leagueSeasonResults).where(and(eq(leagueSeasonResults.seasonId, season.id), eq(leagueSeasonResults.kind, 'PODIUM')))
      : [];
    const rankShown = settings.leaderboard && (settings.leaderboardIndividual || settings.recognition);
    const positions = new Map(ranked.map((r) => [r.employeeId, { rank: r.rank, total: ranked.length }]));
    const optedIn = new Set(ranked.map((r) => r.employeeId));
    return {
      settings,
      collective: settings.leaderboard ? collectiveGoal(scorers, population, await this.gamification.privacyThreshold(organizationId)) : null,
      person: (employeeId: string) => {
        const list = byEmployee.get(employeeId) ?? [];
        const score = scoreSeason(list, key, tz);
        const previous = scoreSeason(list, previousSeasonKey(key), tz);
        const counted = list.filter((e) => e.at >= bounds.start && e.at < bounds.end && e.xp > 0);
        const onPodium = settings.recognition && podium.some((p) => p.employeeId === employeeId) && optedIn.has(employeeId);
        return {
          score: score.score,
          previousScore: previous.score,
          counted,
          rank: rankShown && positions.has(employeeId) ? positions.get(employeeId)! : null,
          onPodium,
          title: onPodium && Boolean(season?.titleAwarded) && podium.some((p) => p.employeeId === employeeId && p.rank === 1),
        };
      },
    };
  }

  // ---------------------------------------------------------------------------------------------
  // Palmarès (history of closed seasons)
  // ---------------------------------------------------------------------------------------------

  async palmares(organizationId: string, mode: DisplayMode, viewerId: string | null, limit = SEASON_V1.historyMonths, within: LeagueScope = null) {
    const db = this.database.client;
    const seasons = await db.select().from(leagueSeasons).where(eq(leagueSeasons.organizationId, organizationId)).orderBy(desc(leagueSeasons.seasonKey)).limit(limit);
    if (seasons.length === 0) return [];
    const rows = await db
      .select({
        seasonId: leagueSeasonResults.seasonId, employeeId: leagueSeasonResults.employeeId, kind: leagueSeasonResults.kind, rank: leagueSeasonResults.rank, score: leagueSeasonResults.score,
        firstName: employees.firstName, lastName: employees.lastName, avatarUrl: employees.avatarUrl, totalXp: sql<number>`coalesce(${gamificationProfiles.totalXp}, 0)::int`,
      })
      .from(leagueSeasonResults)
      // Only people who (still) take part: leaving the league removes someone from past podiums too.
      .innerJoin(employees, and(eq(employees.id, leagueSeasonResults.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), eq(employees.leagueOptIn, true)))
      .leftJoin(gamificationProfiles, and(eq(gamificationProfiles.employeeId, employees.id), eq(gamificationProfiles.organizationId, organizationId)))
      .where(and(eq(leagueSeasonResults.organizationId, organizationId), inArray(leagueSeasonResults.seasonId, seasons.map((s) => s.id)), inScope(leagueSeasonResults.employeeId, within)))
      .orderBy(asc(leagueSeasonResults.rank));
    return seasons.map((season) => {
      const aliasCount = new Map<string, number>();
      const mine = rows.filter((r) => r.seasonId === season.id);
      const shape = (r: (typeof rows)[number]) => {
        const level = levelForXp(r.totalXp);
        const n = (aliasCount.get(level.name) ?? 0) + 1;
        aliasCount.set(level.name, n);
        return {
          rank: r.rank, score: r.score, level: level.level, levelName: level.name, levelIcon: level.icon, you: viewerId === r.employeeId,
          label: maskName(r.firstName, r.lastName, mode, `${level.name} #${n}`), initials: mode === 'ANONYMOUS' ? null : initialsOf(r.firstName, r.lastName),
          avatarUrl: mode === 'NAMES' ? r.avatarUrl ?? null : null,
        };
      };
      return {
        key: season.seasonKey, label: seasonLabel(season.seasonKey), participants: season.participants, titleAwarded: season.titleAwarded,
        podium: mine.filter((r) => r.kind === 'PODIUM').map(shape),
        rising: mine.filter((r) => r.kind === 'RISING').map(shape)[0] ?? null,
      };
    });
  }

  /** "Employé Cyber du Mois" titles of one person, most recent first. `forOthers`: only while they take part (what a manager
   * sees); the person themself always sees their own. */
  async titlesOf(organizationId: string, employeeId: string, opts: { forOthers?: boolean } = {}): Promise<{ key: string; label: string }[]> {
    const rows = await this.database.client
      .select({ key: leagueSeasons.seasonKey })
      .from(leagueSeasonResults)
      .innerJoin(leagueSeasons, eq(leagueSeasons.id, leagueSeasonResults.seasonId))
      .innerJoin(employees, and(eq(employees.id, leagueSeasonResults.employeeId), opts.forOthers ? and(eq(employees.leagueOptIn, true), eq(employees.status, 'ACTIVE')) : sql`true`))
      .where(and(eq(leagueSeasonResults.organizationId, organizationId), eq(leagueSeasonResults.employeeId, employeeId), eq(leagueSeasonResults.kind, 'PODIUM'), eq(leagueSeasonResults.rank, 1), eq(leagueSeasons.titleAwarded, true)))
      .orderBy(desc(leagueSeasons.seasonKey));
    return rows.map((r) => ({ key: r.key, label: seasonLabel(r.key) }));
  }

  // ---------------------------------------------------------------------------------------------
  // The hub
  // ---------------------------------------------------------------------------------------------

  /** Whether the closed month's recorded title holder is the one at the top of the podium shown now (i.e. still takes part). */
  private async awardedTitleShown(organizationId: string, key: string, view: SeasonView): Promise<boolean> {
    const [winner] = await this.database.client
      .select({ employeeId: leagueSeasonResults.employeeId })
      .from(leagueSeasonResults)
      .innerJoin(leagueSeasons, eq(leagueSeasons.id, leagueSeasonResults.seasonId))
      .where(and(eq(leagueSeasons.organizationId, organizationId), eq(leagueSeasons.seasonKey, key), eq(leagueSeasons.titleAwarded, true), eq(leagueSeasonResults.kind, 'PODIUM'), eq(leagueSeasonResults.rank, 1)));
    return Boolean(winner) && view.rows[0]?.ref === LeaderboardService.refOf(organizationId, winner.employeeId);
  }

  /** Active people of a limited scope (the collective goal's population for that manager). */
  private async populationOf(organizationId: string, within: NonNullable<LeagueScope>): Promise<number> {
    const [row] = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope(employees.id, within)));
    return row?.n ?? 0;
  }

  async isTakingPart(organizationId: string, employeeId: string): Promise<boolean> {
    const [row] = await this.database.client.select({ optIn: employees.leagueOptIn }).from(employees).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    return row?.optIn === true;
  }

  /**
   * THE individual ranking of the Cyber League, wherever a list is shown ("Mon espace", the League API, the managers' API):
   * the season points of the month (`scoreSeason`, capped per week, badges excluded) — the very same rows, ranks and order as
   * the podium and the hub's ranking, never a second score. Same visibility rules as the hub: people who take part only,
   * active only, the list only when the organisation opened it (or in the managers' named view), limited managers' scope.
   */
  async ranking(organizationId: string, opts: { viewerId?: string | null; seasonKey?: string | null; limit?: number; identified?: boolean; within?: LeagueScope; now?: Date } = {}) {
    const settings = await this.gamification.settingsInForce(organizationId);
    const now = opts.now ?? new Date();
    const tz = await this.gamification.timeZoneOf(organizationId);
    const currentKey = seasonKeyOf(now, tz);
    const key = opts.seasonKey && parseSeasonKey(opts.seasonKey) && opts.seasonKey <= currentKey ? opts.seasonKey : currentKey;
    const mode: DisplayMode = opts.identified ? 'NAMES' : settings.displayMode;
    const base = { season: { key, label: seasonLabel(key) }, mode, rows: [] as RankingRow[], me: null as RankingRow | null, total: 0 };
    if (!settings.enabled || !settings.xp) return { ...base, disabled: 'GAMIFICATION_OFF' as const };
    if (!settings.leaderboard) return { ...base, disabled: 'LEADERBOARD_OFF' as const };
    if (!settings.leaderboardIndividual && !opts.identified) return { ...base, disabled: 'INDIVIDUAL_OFF' as const };
    const view = await this.view(organizationId, key, mode);
    const allowed = opts.within ? new Set(opts.within.employeeIds.map((id) => LeaderboardService.refOf(organizationId, id))) : null;
    const viewerRef = opts.viewerId ? LeaderboardService.refOf(organizationId, opts.viewerId) : null;
    const toRow = (r: SeasonRow): RankingRow => ({ rank: r.rank, tied: r.tied, label: r.label, level: r.level, levelName: r.levelName, value: r.score, you: Boolean(viewerRef) && r.ref === viewerRef, ...(r.avatarUrl ? { avatarUrl: r.avatarUrl } : {}) });
    const rows = allowed ? view.rows.filter((r) => allowed.has(r.ref)) : view.rows;
    const mine = viewerRef ? view.rows.find((r) => r.ref === viewerRef) : undefined;
    // Too few people for an alias to hide anyone: an employee then only sees their own row. Same threshold as the collective goal.
    const onlyMine = mine ? [toRow(mine)] : [];
    const belowThreshold = Boolean(opts.viewerId) && mode !== 'NAMES' && rows.length < await this.gamification.privacyThreshold(organizationId);
    return { ...base, rows: belowThreshold ? onlyMine : rows.slice(0, opts.limit ?? 10).map(toRow), me: mine ? toRow(mine) : null, total: rows.length, belowThreshold, disabled: null };
  }

  /** Tenant-scoped, active employee whose e-mail is the signed-in user's (lets a manager who is also an employee see "Ma position"). */
  async employeeIdByEmail(organizationId: string, email: string | undefined): Promise<string | null> {
    if (!email) return null;
    const [row] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), sql`lower(${employees.email}) = ${email.trim().toLowerCase()}`));
    return row?.id ?? null;
  }

  /**
   * Everything the season section of the page needs, for one viewer (or none). What is shown follows the organisation's
   * settings: the podium needs `recognition`, the full list needs `leaderboardIndividual`, "your rank" needs `leaderboard`.
   */
  /** `within`: a manager limited to some groups (scope.ts) — only their people appear (podium, ranking, rising star, palmarès),
   * with their real rank in the organisation; podium places held by someone else are reported as such, never as free. */
  async hub(organizationId: string, opts: { viewerId?: string | null; seasonKey?: string | null; now?: Date; identified?: boolean; within?: LeagueScope }) {
    const now = opts.now ?? new Date();
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled || !settings.xp) return { enabled: false as const };

    const tz = await this.gamification.timeZoneOf(organizationId);
    const currentKey = seasonKeyOf(now, tz);
    const wanted = opts.seasonKey && parseSeasonKey(opts.seasonKey) && opts.seasonKey <= currentKey ? opts.seasonKey : currentKey;
    const closed = isSeasonClosed(wanted, now, tz);
    if (closed && settings.recognition) await this.finalizeSeason(organizationId, wanted, now).catch((e) => this.logger.warn(`finalize ${wanted}: ${(e as Error).message}`));
    const mode: DisplayMode = opts.identified ? 'NAMES' : settings.displayMode;
    const view = await this.view(organizationId, wanted, mode);
    // A closed month's title is the one awarded at closing — it never moves to someone else. If the winner has since left
    // the league, the podium (recomputed among the people who take part) shows no title for that month.
    const titleAwarded = closed && (await this.awardedTitleShown(organizationId, wanted, view));

    const viewerRef = opts.viewerId ? LeaderboardService.refOf(organizationId, opts.viewerId) : null;
    const asRow = (row: SeasonRow) => {
      const { ref, ...rest } = row;
      return { ...rest, you: Boolean(viewerRef) && ref === viewerRef, delta: row.score - row.previousScore, deltaPercent: row.previousScore >= SEASON_V1.rising.minPrevious ? Math.round(((row.score - row.previousScore) / row.previousScore) * 100) : null, rankChange: row.previousRank ? row.previousRank - row.rank : null };
    };
    const podiumVisible = settings.recognition;
    const allowed = opts.within ? new Set(opts.within.employeeIds.map((id) => LeaderboardService.refOf(organizationId, id))) : null;
    const shown = (row: SeasonRow) => !allowed || allowed.has(row.ref);
    const podiumAll = view.rows.slice(0, SEASON_V1.podiumSize);
    const podiumRows = podiumAll.filter(shown);
    const podiumRanks = new Set(podiumAll.map((r) => r.rank));
    const listRows = allowed ? view.rows.filter(shown) : view.rows;
    const participants = allowed ? listRows.length : view.participants;
    // `identified` = the managers' named view, which the organisation switched on (`managerNames`) and which every employee
    // is told about; it is decided by the admin controller and never passed by the employee-facing pages. It shows the
    // full list (of people who take part) with names even when employees only get the podium.
    const listVisible = settings.leaderboard && (settings.leaderboardIndividual || opts.identified === true);
    const fullRanking = opts.identified === true;

    const mineRow = viewerRef ? view.rows.find((r) => r.ref === viewerRef) : undefined;
    const me = opts.viewerId ? await this.mePosition(organizationId, opts.viewerId, wanted, view, mineRow, settings, podiumRanks, tz) : null;

    return {
      enabled: true as const,
      // `displayMode` reports the mode actually used to render names above (mode), not necessarily the
      // organization's raw setting: in the managers' named view (switched on by the organisation) names are shown, and the
      // ranking's own "classement anonyme" footnote must not contradict what is literally on screen.
      // `managerNames` lets every page say plainly whether managers see names (employees are always told).
      settings: { recognition: settings.recognition, leaderboard: settings.leaderboard, leaderboardIndividual: settings.leaderboardIndividual, leaderboardTeams: settings.leaderboardTeams, displayMode: mode, managerNames: settings.managerNames },
      // Whether the plan includes the Cyber League rankings (Pro only, billing/plan-features.ts): without it, no podium nor ranking.
      leagueIncluded: await this.gamification.leagueIncluded(organizationId),
      season: {
        key: wanted, label: seasonLabel(wanted), previousLabel: seasonLabel(previousSeasonKey(wanted)), closed, current: wanted === currentKey, daysLeft: daysLeftInSeason(wanted, now, tz),
        start: parseSeasonKey(wanted, tz)!.start.toISOString(), end: parseSeasonKey(wanted, tz)!.end.toISOString(), timeZone: tz,
        available: recentSeasonKeys(currentKey, SEASON_V1.historyMonths).reverse().map((key) => ({ key, label: seasonLabel(key) })),
      },
      participants,
      podium: {
        visible: podiumVisible,
        rows: podiumVisible ? podiumRows.map(asRow) : [],
        /** Podium places held by someone outside the viewer's groups (limited access): taken, not "to conquer". */
        outsideScope: podiumVisible && allowed ? podiumAll.filter((r) => !shown(r)).map((r) => r.rank) : [],
        /** Official title only once the season is closed, with enough people and a real month of activity. */
        titleAwarded,
        titleEligible: view.titleEligible,
        minParticipants: SEASON_V1.title.minParticipants,
      },
      rising: podiumVisible && view.rising && shown(view.rising) ? asRow(view.rising) : null,
      ranking: {
        visible: listVisible,
        rows: listVisible ? (fullRanking ? listRows : listRows.slice(0, 10)).map(asRow) : [],
        total: participants,
        // Only meaningful for the truncated (non-identified) case: the full ranking already contains the
        // viewer's own row, so there's nothing left to surface separately below a "···" divider for it.
        me: listVisible && !fullRanking && mineRow && mineRow.rank > 10 ? asRow(mineRow) : null,
      },
      // A shared count, not a ranking: everybody who scored helps, taking part in the rankings or not.
      collective: !settings.leaderboard ? null
        : allowed ? collectiveGoal(view.scorerRefs.filter((ref) => allowed.has(ref)).length, await this.populationOf(organizationId, opts.within!), await this.gamification.privacyThreshold(organizationId))
        : collectiveGoal(view.scorers, view.population, await this.gamification.privacyThreshold(organizationId)),
      me,
      // The viewer's own choice (null for a manager who is not an employee). Shown whenever a ranking or podium exists.
      participation: opts.viewerId && settings.leaderboard && (settings.recognition || settings.leaderboardIndividual)
        ? { optedIn: await this.isTakingPart(organizationId, opts.viewerId) }
        : null,
      palmares: podiumVisible ? await this.palmares(organizationId, mode, opts.viewerId ?? null, SEASON_V1.historyMonths, opts.within ?? null) : [],
      rules: scoringRules(),
      ruleSummary: seasonRuleSummary(),
    };
  }

  /** The viewer's own position, breakdown and monthly history. The rank is private to them (and only with a ranking on). */
  private async mePosition(organizationId: string, employeeId: string, key: string, view: SeasonView, mineRow: SeasonRow | undefined, settings: GamificationSettings, podiumRanks: Set<number>, tz: string) {
    const since = parseSeasonKey(shiftSeasonKey(key, -(SEASON_V1.historyMonths - 1)), tz)!.start;
    const bounds = parseSeasonKey(key, tz)!;
    const events = (
      await this.database.client
        .select({ eventType: gamificationXpEvents.eventType, xp: gamificationXpEvents.xpAmount, at: gamificationXpEvents.occurredAt, sourceId: gamificationXpEvents.sourceId })
        .from(gamificationXpEvents)
        .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId), gte(gamificationXpEvents.occurredAt, since), lt(gamificationXpEvents.occurredAt, bounds.end)))
    ).map((e) => ({ eventType: e.eventType, xp: e.xp, at: e.at, sourceId: e.sourceId }));
    const score = scoreSeason(events, key, tz);
    const history = seasonHistory(events, recentSeasonKeys(key, SEASON_V1.historyMonths), tz);
    const previous = history.length >= 2 ? history[history.length - 2].score : 0;
    const best = history.slice(0, -1).reduce((max, h) => Math.max(max, h.score), 0);
    const showRank = settings.leaderboard && Boolean(mineRow);
    const above = mineRow && mineRow.rank > 1 ? view.rows[mineRow.rank - 2] : null;
    const third = view.rows[SEASON_V1.podiumSize - 1];
    // Naming who is ahead is only allowed when that person is already visible (podium or a full list).
    const nameOf = (row: SeasonRow | null | undefined) => (row && (settings.leaderboardIndividual || (settings.recognition && podiumRanks.has(row.rank))) ? row.label : null);
    return {
      score: score.score,
      previousScore: previous,
      delta: score.score - previous,
      deltaPercent: previous >= SEASON_V1.rising.minPrevious ? Math.round(((score.score - previous) / previous) * 100) : null,
      bestPreviousScore: best,
      isRecord: best > 0 && score.score > best,
      rank: showRank ? mineRow!.rank : null,
      total: view.participants,
      tied: showRank ? mineRow!.tied : false,
      band: showRank ? percentBand(mineRow!.rank, view.participants) : null,
      previousRank: showRank ? mineRow!.previousRank : null,
      onPodium: showRank && podiumRanks.has(mineRow!.rank) && settings.recognition,
      gapToNext: showRank && above ? { points: pointsToOvertake(mineRow!.score, above.score), toRank: above.rank, label: nameOf(above) } : null,
      gapToPodium: showRank && mineRow!.rank > SEASON_V1.podiumSize && third ? { points: pointsToOvertake(mineRow!.score, third.score), toRank: third.rank } : null,
      breakdown: { rawBase: score.rawBase, base: score.base, reduced: score.reduced, varietyBonus: score.varietyBonus, regularityBonus: score.regularityBonus, multiplier: score.multiplier, activeWeeks: score.activeWeeks, families: score.families },
      history,
      titles: await this.titlesOf(organizationId, employeeId),
    };
  }
}
