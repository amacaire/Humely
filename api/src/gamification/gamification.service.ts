import { Injectable, Logger } from '@nestjs/common';
import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { challengeProgress, employeeBadges, gamificationChallenges, employees, gamificationActivityEvents, gamificationBadges, gamificationProfiles, gamificationXpEvents, organizations } from '../db/schema';
import {
  XP_LABELS, WEEKLY_CAPS, buildFacts, capWeeklyAgainstJournal, withPlan, currentPeriodKey, evaluateChallenge, dedupeAwards, deriveAwards, effectiveSettings, levelForXp, newUnlocks, sanitizeGamificationSettings,
  type BadgeCriteria, type BadgeTier, type ChallengeObjective, type EmployeeFacts, type GamificationSettings, type XpAward, type XpEventType,
} from './engine';
import { GamificationFactsService, type EmployeeHistory } from './gamification-facts.service';
import { planIncludes } from '../billing/plan-features';
import { hasProductAccess } from '../modules/subscription-access';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { safeTimeZone } from '../common/zoned-time';

/** Only real behaviours can be rewarded through the public entry point. Challenge/badge bonuses are internal. */
const EXTERNAL_EVENTS: XpEventType[] = ['PHISHING_REPORTED', 'REAL_PHISHING_REPORTED', 'SIMULATION_AVOIDED', 'LEARNING_COMPLETED', 'TRAINING_COMPLETED', 'QUIZ_PASSED', 'COMEBACK', 'APPLIED_LEARNING'];
/** Rewards that legitimately share the source of the behaviour that was just recorded. */
const COMPANIONS: Partial<Record<XpEventType, XpEventType[]>> = {
  PHISHING_REPORTED: ['PHISHING_REPORTED', 'COMEBACK', 'APPLIED_LEARNING'],
  TRAINING_COMPLETED: ['TRAINING_COMPLETED', 'QUIZ_PASSED'],
  LEARNING_COMPLETED: ['LEARNING_COMPLETED', 'QUIZ_PASSED'],
};

export const ACTIVITY_TYPES = [
  'GAMIFICATION_VIEWED', 'LEADERBOARD_VIEWED', 'BADGE_VIEWED', 'BADGE_UNLOCKED', 'LEVEL_UP', 'CHALLENGE_STARTED', 'CHALLENGE_COMPLETED',
  'CHALLENGE_ABANDONED', 'XP_EARNED', 'LEADERBOARD_FILTER_CHANGED',
  // Server-side only (never in the client whitelist, dto.ts): the dated trace of each person's choice to take part.
  'LEAGUE_JOINED', 'LEAGUE_LEFT',
] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

export interface Reward {
  xp: number;
  awards: { eventType: XpEventType; label: string; xp: number }[];
  totalXp: number;
  level: { level: number; name: string };
  levelUp: { from: { level: number; name: string }; to: { level: number; name: string } } | null;
  badges: { slug: string; name: string; icon: string; tier: BadgeTier; xpReward: number; rarity: string }[];
  challenges: { slug: string; title: string; xpReward: number }[];
}

export const leaderboardCachePrefix = (organizationId: string) => `leaderboard:organization:${organizationId}:`;

@Injectable()
export class GamificationService {
  private readonly logger = new Logger(GamificationService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly facts: GamificationFactsService,
    private readonly cache: CacheService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  /** The organisation's confidentiality threshold (Paramètres → Human Risk): teams, collective goal and every aggregate of the
   * League follow it — one threshold for the whole product (Reports, Human Risk, Cyber League). */
  async privacyThreshold(organizationId: string): Promise<number> {
    return this.privacy.minGroupSize(organizationId);
  }

  // ---------------------------------------------------------------------------------------------
  // Settings
  // ---------------------------------------------------------------------------------------------

  async getSettings(organizationId: string): Promise<GamificationSettings> {
    const [org] = await this.database.client.select({ settings: organizations.gamificationSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizeGamificationSettings(org?.settings);
  }

  /** The organisation's time zone (organizations.timezone, UTC when invalid): the League's days, weeks and months are cut in it. */
  async timeZoneOf(organizationId: string): Promise<string> {
    const [org] = await this.database.client.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, organizationId));
    return safeTimeZone(org?.timezone);
  }

  /** Whether the organisation's plan includes the Cyber League competition (rankings) — billing/plan-features.ts. */
  async leagueIncluded(organizationId: string): Promise<boolean> {
    return (await this.entitlement(organizationId)).league;
  }

  /** What the subscription allows: any paid feature at all (trial over without an active subscription = no), and the rankings. */
  private async entitlement(organizationId: string): Promise<{ access: boolean; league: boolean }> {
    const [org] = await this.database.client
      .select({ plan: organizations.subscriptionPlan, subscriptionStatus: organizations.subscriptionStatus, trialEndsAt: organizations.trialEndsAt })
      .from(organizations)
      .where(eq(organizations.id, organizationId));
    if (!org) return { access: false, league: false };
    return { access: hasProductAccess(org), league: planIncludes(org.plan, 'LEAGUE') };
  }

  async hasProductAccess(organizationId: string): Promise<boolean> {
    return (await this.entitlement(organizationId)).access;
  }

  /**
   * The settings that apply right now: the stored ones, with dependencies resolved (`effectiveSettings`) and the plan's say
   * (`withPlan`: no ranking at all outside the Pro plan). Every read of the League goes through this — never the raw settings.
   */
  async settingsInForce(organizationId: string): Promise<GamificationSettings> {
    const [raw, { access, league }] = await Promise.all([this.getSettings(organizationId), this.entitlement(organizationId)]);
    // Trial over without an active subscription: the League is off for everyone — nothing credited, nothing shown. Stored
    // settings and history are kept: after renewal the nightly rebuild credits the period with its original dates.
    if (!access) return effectiveSettings({ ...raw, enabled: false });
    return effectiveSettings(withPlan(raw, league));
  }

  /** `enabledAt` records when the feature was switched on (basis of a future with/without comparison). */
  async updateSettings(organizationId: string, raw: unknown): Promise<{ settings: GamificationSettings; before: GamificationSettings }> {
    const before = await this.getSettings(organizationId);
    const next = sanitizeGamificationSettings({ ...(raw as object), enabledAt: undefined });
    const wasOn = effectiveSettings(before).enabled;
    const isOn = effectiveSettings(next).enabled;
    if (isOn) next.enabledAt = before.enabledAt && wasOn ? before.enabledAt : new Date().toISOString();
    else if (before.enabledAt) next.enabledAt = before.enabledAt;
    await this.database.client.update(organizations).set({ gamificationSettings: next }).where(eq(organizations.id, organizationId));
    await this.invalidate(organizationId);
    return { settings: next, before };
  }

  async invalidate(organizationId: string) {
    await this.cache.delByPrefix(leaderboardCachePrefix(organizationId));
  }

  // ---------------------------------------------------------------------------------------------
  // Taking part in the rankings (the employee's own choice)
  // ---------------------------------------------------------------------------------------------

  /**
   * The ONE place where someone joins or leaves the rankings — from "Mon espace", their League page or the in-app hub.
   * Joining puts them on the podium and in every ranking; leaving takes them off all of it at once (past podiums and titles
   * included, for everyone else) — their own points stay theirs. Each change is recorded with its date (consent trace).
   */
  async setLeagueParticipation(organizationId: string, employeeId: string, optIn: boolean): Promise<{ optedIn: boolean }> {
    const [row] = await this.database.client
      .update(employees)
      .set({ leagueOptIn: optIn })
      .where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .returning({ optIn: employees.leagueOptIn });
    if (!row) return { optedIn: false };
    await this.recordActivity(organizationId, { employeeId }, optIn ? 'LEAGUE_JOINED' : 'LEAGUE_LEFT');
    await this.invalidate(organizationId);
    return { optedIn: row.optIn };
  }

  // ---------------------------------------------------------------------------------------------
  // XP
  // ---------------------------------------------------------------------------------------------

  /**
   * The ONLY public way to grant XP. The caller names WHAT happened (event type + source id); it never supplies an amount.
   * The server re-derives the reward from the recorded facts of THAT employee in THAT organisation: a spoofed source
   * id, another tenant's id or a behaviour that never happened yields nothing. Idempotent: the unique index on
   * (organization, employee, event type, source type, source id) makes any replay a no-op. Never throws.
   */
  async awardXP(input: { organizationId: string; employeeId: string; eventType: XpEventType; sourceId: string; metadata?: Record<string, unknown> }): Promise<Reward | null> {
    try {
      if (!this.database.enabled || !EXTERNAL_EVENTS.includes(input.eventType) || !input.sourceId) return null;
      const settings = await this.settingsInForce(input.organizationId);
      if (!settings.enabled || !settings.xp) return null;
      const history = (await this.facts.load(input.organizationId, input.employeeId)).get(input.employeeId);
      if (!history) return null;
      const wanted = COMPANIONS[input.eventType] ?? [input.eventType];
      const candidates = dedupeAwards(deriveAwards(history)).filter((a) => a.sourceId === input.sourceId && wanted.includes(a.eventType));
      if (candidates.length === 0) return null;
      const reward = await this.apply(input.organizationId, input.employeeId, history, candidates, settings, false);
      // A replay (everything already recorded) is not a reward: the caller shows nothing.
      return reward.xp > 0 || reward.badges.length > 0 || reward.challenges.length > 0 ? reward : null;
    } catch (error) {
      this.logger.warn(`awardXP failed (org=${input.organizationId}): ${(error as Error).message}`);
      return null;
    }
  }

  /**
   * A real phishing report no longer confirmed (the security team changed its verdict): its reward leaves the journal — the
   * only case where a recorded reward is withdrawn, because the fact it rested on no longer exists. Badges already unlocked
   * stay (recognition is never taken back). Tenant- and person-scoped.
   */
  async withdrawRealReport(organizationId: string, employeeId: string, reportId: string): Promise<boolean> {
    const rows = await this.database.client
      .delete(gamificationXpEvents)
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId), eq(gamificationXpEvents.eventType, 'REAL_PHISHING_REPORTED'), eq(gamificationXpEvents.sourceType, 'REAL_REPORT'), eq(gamificationXpEvents.sourceId, reportId)))
      .returning({ id: gamificationXpEvents.id });
    if (rows.length === 0) return false;
    const history = (await this.facts.load(organizationId, employeeId)).get(employeeId) ?? { exposures: [], trainings: [], realReports: [], timeZone: await this.timeZoneOf(organizationId) };
    await this.refreshProfile(organizationId, employeeId, history);
    await this.invalidate(organizationId);
    return true;
  }

  /**
   * Recomputes everything one person is entitled to from the recorded history (also the historical backfill: awards keep
   * their ORIGINAL dates). Safe to run any number of times.
   */
  async syncEmployee(organizationId: string, employeeId: string, history?: EmployeeHistory): Promise<Reward | null> {
    const settings = await this.settingsInForce(organizationId);
    if (!settings.enabled) return null;
    const h = history ?? (await this.facts.load(organizationId, employeeId)).get(employeeId);
    if (!h) return null;
    return this.apply(organizationId, employeeId, h, settings.xp ? dedupeAwards(deriveAwards(h)) : [], settings, true);
  }

  private async apply(organizationId: string, employeeId: string, history: EmployeeHistory, awards: XpAward[], settings: GamificationSettings, backfill: boolean): Promise<Reward> {
    const before = await this.profileOf(organizationId, employeeId);
    const levelBefore = before?.level ?? 1;
    const granted: XpAward[] = await this.insertAwards(organizationId, employeeId, awards);
    const unlockedBadges: Reward['badges'] = [];
    const completedChallenges: Reward['challenges'] = [];
    if (settings.challenges && settings.xp) {
      const done = await this.syncChallenges(organizationId, employeeId, history, backfill ? lastDate(awards) : new Date());
      completedChallenges.push(...done.completed);
      granted.push(...done.granted);
    }
    const defs = settings.badges ? await this.activeBadges() : [];

    let profile = await this.refreshProfile(organizationId, employeeId, history);
    // A badge bonus can lift the level, which can unlock a level-based badge: iterate to a fixed point (bounded).
    for (let round = 0; round < 3 && defs.length > 0; round += 1) {
      const facts = buildFacts({ exposures: history.exposures, trainings: history.trainings, timeZone: history.timeZone, totalXp: profile.totalXp });
      const already = await this.unlockedKeys(organizationId, employeeId);
      const fresh = newUnlocks(defs, facts, already);
      if (fresh.length === 0) break;
      const at = backfill ? lastDate(awards) : new Date();
      const bonus: XpAward[] = [];
      for (const unlock of fresh) {
        const def = defs.find((d) => d.slug === unlock.slug)!;
        const rows = await this.database.client
          .insert(employeeBadges)
          .values({ organizationId, employeeId, badgeId: def.id, tier: unlock.tier, unlockedAt: at, metadata: {} })
          .onConflictDoNothing()
          .returning({ id: employeeBadges.id });
        if (rows.length === 0) continue;
        unlockedBadges.push({ slug: def.slug, name: def.name, icon: def.icon, tier: unlock.tier, xpReward: def.xpReward, rarity: def.rarity });
        if (settings.xp) bonus.push({ eventType: 'BADGE_UNLOCKED', sourceType: 'BADGE', sourceId: `${def.slug}:${unlock.tier}`, xp: def.xpReward, occurredAt: at, metadata: { slug: def.slug, tier: unlock.tier } });
      }
      granted.push(...(await this.insertAwards(organizationId, employeeId, bonus)));
      profile = await this.refreshProfile(organizationId, employeeId, history);
    }

    if (granted.length > 0 || unlockedBadges.length > 0) await this.invalidate(organizationId);
    const level = levelForXp(profile.totalXp);
    const from = levelForXp(before?.totalXp ?? 0);
    const reward: Reward = {
      xp: granted.reduce((s, a) => s + a.xp, 0),
      awards: granted.map((a) => ({ eventType: a.eventType, label: XP_LABELS[a.eventType], xp: a.xp })),
      totalXp: profile.totalXp,
      level: { level: level.level, name: level.name },
      levelUp: level.level > Math.max(levelBefore, from.level) ? { from: { level: from.level, name: from.name }, to: { level: level.level, name: level.name } } : null,
      badges: unlockedBadges,
      challenges: completedChallenges,
    };
    // Usage analytics of live rewards (a historical backfill is not "the person earning something now").
    if (!backfill) {
      const actor = { employeeId };
      if (reward.xp > 0) await this.recordActivity(organizationId, actor, 'XP_EARNED', { xp: reward.xp });
      for (const b of reward.badges) await this.recordActivity(organizationId, actor, 'BADGE_UNLOCKED', { slug: b.slug, tier: b.tier });
      for (const c of reward.challenges) await this.recordActivity(organizationId, actor, 'CHALLENGE_COMPLETED', { slug: c.slug });
      if (reward.levelUp) await this.recordActivity(organizationId, actor, 'LEVEL_UP', { level: reward.levelUp.to.level });
    }
    return reward;
  }

  /** Inserts with ON CONFLICT DO NOTHING and returns ONLY what was really inserted (a replay returns []). */
  private async insertAwards(organizationId: string, employeeId: string, candidates: XpAward[]): Promise<XpAward[]> {
    if (candidates.length === 0) return [];
    let awards = candidates;
    const capped = [...new Set(candidates.map((a) => a.eventType))].filter((t) => WEEKLY_CAPS[t] !== undefined);
    if (capped.length > 0) {
      // The weekly ceilings ("simulation sans clic", real phishings confirmed) hold against what the journal already contains (append-only).
      const journal = await this.database.client
        .select({ eventType: gamificationXpEvents.eventType, sourceId: gamificationXpEvents.sourceId, occurredAt: gamificationXpEvents.occurredAt })
        .from(gamificationXpEvents)
        .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId), inArray(gamificationXpEvents.eventType, capped)));
      awards = capWeeklyAgainstJournal(candidates, journal, await this.timeZoneOf(organizationId));
    }
    const inserted: XpAward[] = [];
    for (let i = 0; i < awards.length; i += 200) {
      const chunk = awards.slice(i, i + 200);
      const rows = await this.database.client
        .insert(gamificationXpEvents)
        .values(chunk.map((a) => ({ organizationId, employeeId, eventType: a.eventType, sourceType: a.sourceType, sourceId: a.sourceId, xpAmount: a.xp, metadata: a.metadata, occurredAt: a.occurredAt })))
        .onConflictDoNothing()
        .returning({ eventType: gamificationXpEvents.eventType, sourceType: gamificationXpEvents.sourceType, sourceId: gamificationXpEvents.sourceId });
      const keys = new Set(rows.map((r) => `${r.eventType}|${r.sourceType}|${r.sourceId}`));
      inserted.push(...chunk.filter((a) => keys.has(`${a.eventType}|${a.sourceType}|${a.sourceId}`)));
    }
    return inserted;
  }

  /** The profile is a cache rebuilt from the journal (the journal is the truth). */
  async refreshProfile(organizationId: string, employeeId: string, history: EmployeeHistory) {
    const [agg] = await this.database.client
      .select({ total: sql<number>`coalesce(sum(${gamificationXpEvents.xpAmount}), 0)::int`, last: sql<Date | null>`max(${gamificationXpEvents.occurredAt})` })
      .from(gamificationXpEvents)
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId)));
    const totalXp = agg?.total ?? 0;
    const facts = buildFacts({ exposures: history.exposures, trainings: history.trainings, timeZone: history.timeZone, totalXp });
    const values = {
      organizationId, employeeId, totalXp, level: levelForXp(totalXp).level, streakCurrent: facts.streakCurrent, streakBest: facts.streakBest,
      lastActivityAt: agg?.last ? new Date(agg.last) : null, reconciledAt: new Date(), updatedAt: new Date(),
    };
    await this.database.client
      .insert(gamificationProfiles)
      .values(values)
      .onConflictDoUpdate({ target: [gamificationProfiles.organizationId, gamificationProfiles.employeeId], set: { totalXp: values.totalXp, level: values.level, streakCurrent: values.streakCurrent, streakBest: values.streakBest, lastActivityAt: values.lastActivityAt, reconciledAt: values.reconciledAt, updatedAt: values.updatedAt } });
    return { totalXp, level: values.level, facts };
  }

  async profileOf(organizationId: string, employeeId: string) {
    const [row] = await this.database.client
      .select()
      .from(gamificationProfiles)
      .where(and(eq(gamificationProfiles.organizationId, organizationId), eq(gamificationProfiles.employeeId, employeeId)));
    return row ?? null;
  }

  // ---------------------------------------------------------------------------------------------
  // Challenges
  // ---------------------------------------------------------------------------------------------

  async challengeDefs(organizationId: string) {
    return this.database.client
      .select()
      .from(gamificationChallenges)
      .where(and(eq(gamificationChallenges.isActive, true), or(isNull(gamificationChallenges.organizationId), eq(gamificationChallenges.organizationId, organizationId))))
      .orderBy(asc(gamificationChallenges.title));
  }

  /**
   * Weekly challenges are automatic (completed the moment the week's objective is met); the others start when the person
   * chooses to. Progress is always recomputed from recorded facts, so it can be neither spoofed nor replayed.
   */
  private async syncChallenges(organizationId: string, employeeId: string, history: EmployeeHistory, at: Date) {
    const now = new Date();
    const defs = await this.challengeDefs(organizationId);
    const rows = await this.database.client
      .select()
      .from(challengeProgress)
      .where(and(eq(challengeProgress.organizationId, organizationId), eq(challengeProgress.employeeId, employeeId)));
    const completed: Reward['challenges'] = [];
    const awards: XpAward[] = [];
    for (const def of defs) {
      const objective = def.objectives as ChallengeObjective;
      const kind = def.kind as 'ONE_OFF' | 'WEEKLY' | 'PERSONAL';
      const periodKey = currentPeriodKey({ kind }, now, history.timeZone);
      const row = rows.find((r) => r.challengeId === def.id && r.periodKey === periodKey);
      if (row?.status === 'COMPLETED' || row?.status === 'ABANDONED') continue;
      if (kind !== 'WEEKLY' && !row) continue;
      const state = evaluateChallenge({ kind, objective }, history, { now, since: row?.startedAt ?? null });
      if (!state.complete) continue;
      const doneAt = at;
      const inserted = row
        ? await this.database.client.update(challengeProgress).set({ status: 'COMPLETED', progress: state, completedAt: doneAt, updatedAt: now }).where(and(eq(challengeProgress.id, row.id), eq(challengeProgress.status, 'ACTIVE'))).returning({ id: challengeProgress.id })
        : await this.database.client.insert(challengeProgress).values({ organizationId, employeeId, challengeId: def.id, periodKey, definition: objective, progress: state, status: 'COMPLETED', startedAt: doneAt, completedAt: doneAt }).onConflictDoNothing().returning({ id: challengeProgress.id });
      if (inserted.length === 0) continue;
      completed.push({ slug: def.slug, title: def.title, xpReward: def.xpReward });
      awards.push({ eventType: 'CHALLENGE_COMPLETED', sourceType: 'CHALLENGE', sourceId: `${def.slug}:${periodKey}`, xp: def.xpReward, occurredAt: doneAt, metadata: { slug: def.slug, periodKey } });
    }
    return { completed, granted: await this.insertAwards(organizationId, employeeId, awards) };
  }

  /** Personal challenge list with server-computed progress (weekly ones show this week's progress). */
  async challengesFor(organizationId: string, employeeId: string, history: EmployeeHistory) {
    const now = new Date();
    const defs = await this.challengeDefs(organizationId);
    const rows = await this.database.client
      .select()
      .from(challengeProgress)
      .where(and(eq(challengeProgress.organizationId, organizationId), eq(challengeProgress.employeeId, employeeId)));
    return defs.map((def) => {
      const objective = def.objectives as ChallengeObjective;
      const kind = def.kind as 'ONE_OFF' | 'WEEKLY' | 'PERSONAL';
      const periodKey = currentPeriodKey({ kind }, now, history.timeZone);
      const row = rows.find((r) => r.challengeId === def.id && r.periodKey === periodKey);
      const state = row?.status === 'COMPLETED' ? { progress: objective.target, target: objective.target, percent: 100, complete: true } : kind === 'WEEKLY' || row ? evaluateChallenge({ kind, objective }, history, { now, since: row?.startedAt ?? null }) : { progress: 0, target: objective.target, percent: 0, complete: false };
      const status = row?.status === 'COMPLETED' ? 'COMPLETED' : row?.status === 'ABANDONED' ? 'ABANDONED' : kind === 'WEEKLY' || row ? 'ACTIVE' : 'AVAILABLE';
      return { slug: def.slug, title: def.title, description: def.description, kind, xpReward: def.xpReward, status, ...state };
    });
  }

  async startChallenge(organizationId: string, employeeId: string, slug: string): Promise<{ started: boolean; reason?: string }> {
    const settings = await this.settingsInForce(organizationId);
    if (!settings.challenges) return { started: false, reason: 'DISABLED' };
    const def = (await this.challengeDefs(organizationId)).find((d) => d.slug === slug);
    if (!def || def.kind === 'WEEKLY') return { started: false, reason: 'NOT_FOUND' };
    const rows = await this.database.client
      .insert(challengeProgress)
      .values({ organizationId, employeeId, challengeId: def.id, periodKey: 'ONCE', definition: def.objectives, progress: {}, status: 'ACTIVE' })
      .onConflictDoNothing()
      .returning({ id: challengeProgress.id });
    if (rows.length > 0) await this.recordActivity(organizationId, { employeeId }, 'CHALLENGE_STARTED', { slug });
    return { started: rows.length > 0, reason: rows.length > 0 ? undefined : 'ALREADY_STARTED' };
  }

  // ---------------------------------------------------------------------------------------------
  // Badges
  // ---------------------------------------------------------------------------------------------

  /** Catalogue rows from the DB, with the criteria unpacked (`criteria` column = { rule, hint, secret }). */
  async activeBadges() {
    const rows = await this.database.client.select().from(gamificationBadges).where(eq(gamificationBadges.isActive, true)).orderBy(asc(gamificationBadges.sortOrder));
    return rows.map((r) => {
      const stored = r.criteria as { rule: BadgeCriteria; hint?: string; secret?: boolean };
      return { id: r.id, slug: r.slug, name: r.name, description: r.description, icon: r.icon, category: r.category, rarity: r.rarity, xpReward: r.xpReward, sortOrder: r.sortOrder, criteria: stored.rule, hint: stored.hint ?? '', secret: Boolean(stored.secret) };
    });
  }

  async unlockedKeys(organizationId: string, employeeId: string): Promise<Set<string>> {
    const rows = await this.database.client
      .select({ slug: gamificationBadges.slug, tier: employeeBadges.tier })
      .from(employeeBadges)
      .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
      .where(and(eq(employeeBadges.organizationId, organizationId), eq(employeeBadges.employeeId, employeeId)));
    return new Set(rows.map((r) => `${r.slug}:${r.tier}`));
  }

  /** Facts of one employee (server-side, for the personal page and admin detail). */
  async factsOf(organizationId: string, employeeId: string): Promise<{ facts: EmployeeFacts; history: EmployeeHistory }> {
    const history = (await this.facts.load(organizationId, employeeId)).get(employeeId) ?? { exposures: [], trainings: [], timeZone: await this.timeZoneOf(organizationId) };
    const profile = await this.profileOf(organizationId, employeeId);
    return { facts: buildFacts({ exposures: history.exposures, trainings: history.trainings, timeZone: history.timeZone, totalXp: profile?.totalXp ?? 0 }), history };
  }

  // ---------------------------------------------------------------------------------------------
  // Usage analytics (whitelisted, no PII beyond the internal id)
  // ---------------------------------------------------------------------------------------------

  async recordActivity(organizationId: string, actor: { employeeId?: string; userId?: string }, type: string, metadata: Record<string, string | number | boolean> = {}) {
    if (!(ACTIVITY_TYPES as readonly string[]).includes(type)) return false;
    const safe: Record<string, string | number | boolean> = {};
    for (const [k, v] of Object.entries(metadata).slice(0, 6)) {
      if (['string', 'number', 'boolean'].includes(typeof v)) safe[k.slice(0, 40)] = typeof v === 'string' ? v.slice(0, 80) : v;
    }
    try {
      await this.database.client.insert(gamificationActivityEvents).values({ organizationId, employeeId: actor.employeeId ?? null, userId: actor.userId ?? null, type, metadata: safe });
      return true;
    } catch (error) {
      this.logger.warn(`activity not recorded: ${(error as Error).message}`);
      return false;
    }
  }

  /** Rebuilds XP, badges, challenges, streaks and the profile of every active employee from the recorded history. Idempotent. */
  async reconcileOrganization(organizationId: string): Promise<{ employees: number; xp: number; badges: number }> {
    const settings = await this.settingsInForce(organizationId);
    if (!settings.enabled) return { employees: 0, xp: 0, badges: 0 };
    const histories = await this.facts.load(organizationId);
    let xp = 0;
    let badges = 0;
    for (const [employeeId, history] of histories) {
      const reward = await this.syncEmployee(organizationId, employeeId, history);
      xp += reward?.xp ?? 0;
      badges += reward?.badges.length ?? 0;
    }
    await this.invalidate(organizationId);
    return { employees: histories.size, xp, badges };
  }

  async organizationsWithGamification(): Promise<string[]> {
    const rows = await this.database.client.select({ id: organizations.id, settings: organizations.gamificationSettings }).from(organizations).where(eq(organizations.isActive, true));
    return rows.filter((r) => effectiveSettings(sanitizeGamificationSettings(r.settings)).enabled).map((r) => r.id);
  }

  async activeEmployeeIds(organizationId: string): Promise<string[]> {
    const rows = await this.database.client.select({ id: employees.id }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
    return rows.map((r) => r.id);
  }
}

const lastDate = (awards: XpAward[]): Date => {
  const latest = awards.reduce((max, a) => Math.max(max, a.occurredAt.getTime()), 0);
  return latest > 0 ? new Date(latest) : new Date();
};
