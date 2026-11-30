import { BrandingService } from '../organizations/branding.service';
import { GoneException, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, sql } from 'drizzle-orm';
import { hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { campaignRecipients, campaigns, employeeBadges, employees, gamificationBadges, gamificationProfiles, gamificationXpEvents, organizations, trainingAssignments } from '../db/schema';
import { isTokenExpired } from '../learning/engine/completion';
import {
  ACTIVE_EVENTS, BADGE_CATEGORY_LABELS, GAMIFICATION_V1, LEVELS, XP_LABELS, effectiveSettings, evaluateBadge, levelProgress, nextBestAction, periodStart, personalBest, previousPeriod, alignedPreviousWindow, progression, seasonRuleSummary, tierLabel,
  type BadgeCriteria, type BadgeDef, type BadgeTier, type Period, type XpEventType,
} from './engine';
import { GamificationService } from './gamification.service';
import { LeaderboardService } from './leaderboard.service';
import { LeagueSeasonService } from './league-season.service';
import { TeamChallengesService } from './team-challenges.service';
import { inScope, type LeagueScope } from './scope';

const DEFAULT_TTL_DAYS = 180;

/** Read models: the employee's personal page (by token), the admin "Cyber Culture" overview and the badge catalogue. */
@Injectable()
export class GamificationQueryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
    private readonly leaderboard: LeaderboardService,
    private readonly seasons: LeagueSeasonService,
    private readonly teamChallenges: TeamChallengesService,
    private readonly branding: BrandingService,
  ) {}

  /** The hub plus the team challenges of the season it shows: an employee sees their own teams' challenges, a manager every team of their scope. */
  private async withTeamChallenges<H extends { enabled: boolean; season?: { key: string } }>(organizationId: string, hub: H, opts: { viewerId?: string | null; within?: LeagueScope }) {
    if (!hub.enabled || !hub.season) return hub;
    const list = await this.teamChallenges.list(organizationId, { seasonKey: hub.season.key, viewerId: opts.viewerId ?? null, within: opts.within ?? null });
    return { ...hub, teamChallenges: list.enabled ? list.rows : [] };
  }

  /** Token → (organisation, employee). Identical error for unknown/erased/inactive so the error teaches nothing. */
  async resolveToken(rawToken: string): Promise<{ organizationId: string; employeeId: string; firstName: string }> {
    const [row] = await this.database.client
      .select({ organization: organizations, employee: employees, campaign: campaigns, recipient: campaignRecipients })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .innerJoin(organizations, eq(organizations.id, campaigns.organizationId))
      .where(eq(campaignRecipients.trackingTokenHash, hashToken(rawToken)));
    // Same rule as "Mon espace": an inactive person's link no longer opens anything.
    if (!row || !row.organization.isActive || row.employee.deletedAt || row.employee.status !== 'ACTIVE' || row.campaign.status === 'DRAFT' || row.employee.organizationId !== row.organization.id) {
      throw new GoneException({ statusCode: 410, code: 'INVALID', message: 'Ce lien n’est plus valide.' });
    }
    const ttl = Number(process.env.LEARNING_TOKEN_TTL_DAYS ?? DEFAULT_TTL_DAYS);
    const reference = row.campaign.startedAt ?? row.recipient.sentAt ?? row.recipient.createdAt;
    if (isTokenExpired(reference, new Date(), Number.isFinite(ttl) ? ttl : DEFAULT_TTL_DAYS)) throw new GoneException({ statusCode: 410, code: 'EXPIRED', message: 'Ce lien a expiré.' });
    return { organizationId: row.organization.id, employeeId: row.employee.id, firstName: row.employee.firstName };
  }

  /** Badge cards for one person (or the whole catalogue when there is no person): locked ones are "???" if secret. */
  private async badgeCards(organizationId: string, employeeId: string | null) {
    const defs = await this.gamification.activeBadges();
    const unlocked = employeeId
      ? await this.database.client
          .select({ badgeId: employeeBadges.badgeId, tier: employeeBadges.tier, unlockedAt: employeeBadges.unlockedAt })
          .from(employeeBadges)
          .where(and(eq(employeeBadges.organizationId, organizationId), eq(employeeBadges.employeeId, employeeId)))
      : [];
    const { facts } = employeeId ? await this.gamification.factsOf(organizationId, employeeId) : { facts: null };
    const profile = employeeId ? await this.gamification.profileOf(organizationId, employeeId) : null;
    const factsWithLevel = facts ? { ...facts, level: levelProgress(profile?.totalXp ?? 0).current.level } : null;
    return defs.map((d) => {
      const mine = unlocked.filter((u) => u.badgeId === d.id);
      const ev = factsWithLevel ? evaluateBadge({ criteria: d.criteria as BadgeCriteria }, factsWithLevel) : null;
      const isUnlocked = mine.length > 0;
      const hidden = d.secret && !isUnlocked;
      const thresholds = d.criteria.kind === 'FACT' && d.criteria.thresholds.length > 1 ? d.criteria.thresholds : [];
      return {
        slug: d.slug,
        name: hidden ? '???' : d.name,
        description: hidden ? 'Un badge rare à découvrir. Continuez : il se dévoilera tout seul.' : d.description,
        hint: hidden ? '' : d.hint,
        icon: hidden ? 'lock' : d.icon,
        category: d.category,
        categoryLabel: BADGE_CATEGORY_LABELS[d.category as keyof typeof BADGE_CATEGORY_LABELS] ?? d.category,
        rarity: d.rarity,
        xpReward: d.xpReward,
        unlocked: isUnlocked,
        secret: d.secret,
        tiers: thresholds.length ? thresholds.map((threshold, i) => ({ tier: (['BRONZE', 'ARGENT', 'OR', 'PLATINE'] as BadgeTier[])[i], label: tierLabel[(['BRONZE', 'ARGENT', 'OR', 'PLATINE'] as BadgeTier[])[i]], threshold, earned: mine.some((m) => m.tier === (['BRONZE', 'ARGENT', 'OR', 'PLATINE'] as BadgeTier[])[i]) })) : [],
        unlockedAt: isUnlocked ? mine.reduce((max, m) => (m.unlockedAt > max ? m.unlockedAt : max), mine[0].unlockedAt) : null,
        progress: !isUnlocked && ev && !hidden ? { value: ev.value, target: ev.target, percent: ev.percent } : null,
      };
    });
  }

  async badgeCatalog(organizationId: string, employeeId: string | null, within: LeagueScope = null) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled || !settings.badges) return { enabled: false, badges: [], totalActive: 0, title: null };
    const cards = await this.badgeCards(organizationId, employeeId);
    // Unlock rate over active employees: an aggregate, never a list of people.
    // Unlock rates over the viewer's scope (a manager limited to some groups: those groups' people only).
    const active = await this.database.client.select({ n: sql<number>`count(*)::int` }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope(employees.id, within)));
    const perBadge = await this.database.client
      .select({ slug: gamificationBadges.slug, people: sql<number>`count(distinct ${employeeBadges.employeeId})::int` })
      .from(employeeBadges)
      .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
      .where(and(eq(employeeBadges.organizationId, organizationId), inScope(employeeBadges.employeeId, within)))
      .groupBy(gamificationBadges.slug);
    const total = active[0]?.n ?? 0;
    const rates = new Map(perBadge.map((r) => [r.slug, total > 0 ? Math.round((r.people / total) * 100) : 0]));
    const showRate = total >= (await this.gamification.privacyThreshold(organizationId));
    const summary = seasonRuleSummary();
    const title = settings.recognition ? { holders: (await this.seasons.titleCounts(organizationId, within ? within.employeeIds : undefined)).size, minParticipants: summary.titleMinParticipants, minScore: summary.titleMinScore } : null;
    return { enabled: true, totalActive: total, title, badges: cards.map((c) => ({ ...c, unlockRate: showRate ? (rates.get(c.slug) ?? 0) : null })) };
  }

  /** Everything the employee's personal page needs. No id, no e-mail, no click/error count, no risk score. */
  async employeeView(rawToken: string, opts: { period: Period; season?: string | null }) {
    const { organizationId, employeeId, firstName } = await this.resolveToken(rawToken);
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled) return { enabled: false as const, firstName, branding: await this.branding.publicBranding(organizationId) };
    // Self-heal: opening the page derives anything not yet recorded (e.g. a person who existed before activation).
    await this.gamification.syncEmployee(organizationId, employeeId);
    const personal = await this.personal(organizationId, employeeId, settings);
    // One score everywhere: the season points of the month (the same rows as the hub below).
    const individual = await this.seasons.ranking(organizationId, { viewerId: employeeId, limit: 5 });
    const teams = await this.leaderboard.teams(organizationId, opts.period);
    const hub = await this.withTeamChallenges(organizationId, await this.seasons.hub(organizationId, { viewerId: employeeId, seasonKey: opts.season }), { viewerId: employeeId });
    return { enabled: true as const, firstName, branding: await this.branding.publicBranding(organizationId), ...personal, leaderboard: { period: opts.period, individual, teams }, hub };
  }

  /** Personal progression of one person (level, XP, streak, records, next objective, badges, challenges) — shared by the token page and the in-app hub. */
  async personal(organizationId: string, employeeId: string, settings: ReturnType<typeof effectiveSettings>) {
    const profile = await this.gamification.profileOf(organizationId, employeeId);
    const totalXp = profile?.totalXp ?? 0;
    const level = levelProgress(totalXp);
    const { facts, history } = await this.gamification.factsOf(organizationId, employeeId);
    const badges = settings.badges ? await this.badgeCards(organizationId, employeeId) : [];
    const defs = settings.badges ? await this.gamification.activeBadges() : [];
    const now = new Date();
    const points = (
      await this.database.client
        .select({ at: gamificationXpEvents.occurredAt, xp: gamificationXpEvents.xpAmount })
        .from(gamificationXpEvents)
        .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId)))
    ).map((r) => ({ at: r.at, xp: r.xp }));
    const recent = await this.database.client
      .select({ eventType: gamificationXpEvents.eventType, xp: gamificationXpEvents.xpAmount, at: gamificationXpEvents.occurredAt, metadata: gamificationXpEvents.metadata })
      .from(gamificationXpEvents)
      .where(and(eq(gamificationXpEvents.organizationId, organizationId), eq(gamificationXpEvents.employeeId, employeeId)))
      .orderBy(desc(gamificationXpEvents.occurredAt))
      .limit(8);
    const challenges = settings.challenges ? await this.gamification.challengesFor(organizationId, employeeId, history) : [];
    const next = nextBestAction({ ...facts, level: level.current.level }, totalXp, defs as unknown as BadgeDef[]);
    return {
      settings: { xp: settings.xp, badges: settings.badges, challenges: settings.challenges, streaks: settings.streaks, leaderboard: settings.leaderboard, leaderboardIndividual: settings.leaderboardIndividual, leaderboardTeams: settings.leaderboardTeams, recognition: settings.recognition, displayMode: settings.displayMode },
      totalXp: settings.xp ? totalXp : 0,
      level: { level: level.current.level, name: level.current.name, icon: level.current.icon, description: level.current.description },
      nextLevel: level.next ? { level: level.next.level, name: level.next.name, remaining: level.remaining } : null,
      levelPercent: level.percent,
      levels: LEVELS.map((l) => ({ level: l.level, name: l.name, threshold: l.threshold })),
      streak: settings.streaks ? { current: profile?.streakCurrent ?? 0, best: profile?.streakBest ?? 0 } : null,
      personalBest: personalBest(points, now, history.timeZone),
      progression: progression(points, 'month', now, history.timeZone),
      nextAction: next,
      badges,
      // A badge is named: "Badge débloqué" alone says nothing about what was achieved.
      recent: recent.map((r) => {
        const slug = r.eventType === 'BADGE_UNLOCKED' ? (r.metadata as { slug?: string } | null)?.slug : undefined;
        const badge = slug ? defs.find((d) => d.slug === slug) : undefined;
        return { label: badge ? `Badge « ${badge.name} »` : XP_LABELS[r.eventType as XpEventType] ?? r.eventType, xp: r.xp, at: r.at };
      }),
      challenges,
      hasActivity: history.exposures.length + history.trainings.length + (history.realReports?.length ?? 0) > 0,
    };
  }

  /**
   * The Cyber League hub inside the app: the season (podium, ranking, palmarès, collective goal) for everyone with
   * `gamification.view`, and the personal side when the signed-in user is also an employee of the organisation (same e-mail).
   */
  async leagueHub(organizationId: string, opts: { email?: string; season?: string | null; identified?: boolean; within?: LeagueScope }) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled) return { enabled: false as const, settings };
    const employeeId = await this.seasons.employeeIdByEmail(organizationId, opts.email);
    // Managers see every team challenge of their scope (not only those of the teams they belong to as an employee).
    const hub = await this.withTeamChallenges(organizationId, await this.seasons.hub(organizationId, { viewerId: employeeId, seasonKey: opts.season, identified: opts.identified, within: opts.within ?? null }), { within: opts.within ?? null });
    const personal = employeeId ? await this.personal(organizationId, employeeId, settings) : null;
    return { enabled: true as const, hub, personal, restrictedToGroups: opts.within?.groupNames ?? null };
  }

  /** Admin "Cyber Culture": engagement aggregates only — never a per-person error or risk figure. */
  /** `within`: a manager limited to some groups — every figure covers those groups' people only. */
  async overview(organizationId: string, period: Period, now = new Date(), within: LeagueScope = null) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled) return { enabled: false as const, settings };
    const db = this.database.client;
    const timeZone = await this.gamification.timeZoneOf(organizationId);
    const from = periodStart(period, now, timeZone);
    const prev = previousPeriod(period, now, timeZone);
    const xp = gamificationXpEvents;
    const sumIn = async (a: Date | null, b: Date | null) => {
      const [r] = await db
        .select({ total: sql<number>`coalesce(sum(${xp.xpAmount}), 0)::int`, people: sql<number>`(count(distinct ${xp.employeeId}) filter (where ${inArray(xp.eventType, ACTIVE_EVENTS)}))::int`, reports: sql<number>`(count(*) filter (where ${xp.eventType} = 'PHISHING_REPORTED'))::int` })
        .from(xp)
        .innerJoin(employees, eq(employees.id, xp.employeeId))
        .where(and(eq(xp.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope(xp.employeeId, within), a ? gte(xp.occurredAt, a) : undefined, b ? sql`${xp.occurredAt} < ${b.toISOString()}::timestamp` : undefined));
      return r;
    };
    const current = await sumIn(from, null);
    const previous = prev ? await sumIn(prev.from, prev.to) : null;
    const [active] = await db.select({ n: sql<number>`count(*)::int` }).from(employees).where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope(employees.id, within)));
    const [exposed] = await db
      .select({ n: sql<number>`count(*)::int` })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, and(eq(employees.id, campaignRecipients.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(campaigns.organizationId, organizationId), sql`${campaignRecipients.sentAt} is not null`, inScope(campaignRecipients.employeeId, within), from ? gte(campaignRecipients.sentAt, from) : undefined));
    const [trainings] = await db
      .select({ assigned: sql<number>`count(*)::int`, completed: sql<number>`(count(*) filter (where ${trainingAssignments.status} = 'COMPLETED'))::int` })
      .from(trainingAssignments)
      .innerJoin(employees, and(eq(employees.id, trainingAssignments.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(trainingAssignments.organizationId, organizationId), inScope(trainingAssignments.employeeId, within), from ? gte(trainingAssignments.createdAt, from) : undefined));
    const badgesInPeriod = await db
      .select({ slug: gamificationBadges.slug, name: gamificationBadges.name, icon: gamificationBadges.icon, count: sql<number>`count(*)::int` })
      .from(employeeBadges)
      .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
      .innerJoin(employees, and(eq(employees.id, employeeBadges.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
      .where(and(eq(employeeBadges.organizationId, organizationId), inScope(employeeBadges.employeeId, within), from ? gte(employeeBadges.unlockedAt, from) : undefined))
      .groupBy(gamificationBadges.slug, gamificationBadges.name, gamificationBadges.icon)
      .orderBy(desc(sql`count(*)`))
      .limit(5);
    const levels = await db
      .select({ level: gamificationProfiles.level, n: sql<number>`count(*)::int` })
      .from(gamificationProfiles)
      .innerJoin(employees, eq(employees.id, gamificationProfiles.employeeId))
      .where(and(eq(gamificationProfiles.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE'), inScope(gamificationProfiles.employeeId, within)))
      .groupBy(gamificationProfiles.level);
    const profiled = levels.reduce((s, l) => s + l.n, 0);
    const pct = (a: number, b: number) => (b > 0 ? Math.min(100, Math.round((a / b) * 100)) : null);
    const minGroupSize = await this.gamification.privacyThreshold(organizationId);
    // The previous period at the SAME point (month so far vs the previous month at the same day): the comparison the page shows. The whole-period figures above are kept as they were.
    const aligned = alignedPreviousWindow(period, now, timeZone);
    let comparison: null | { from: string; to: string; elapsedDays: number; participation: { value: number | null; participants: number; population: number }; reportRate: { value: number | null; reports: number; exposed: number }; trainingCompletion: { value: number | null; completed: number; assigned: number }; xp: { total: number; growthPercent: number | null } } = null;
    if (aligned) {
      const before = await sumIn(aligned.from, aligned.to);
      const [exposedBefore] = await db
        .select({ n: sql<number>`count(*)::int` })
        .from(campaignRecipients)
        .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
        .innerJoin(employees, and(eq(employees.id, campaignRecipients.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
        .where(and(eq(campaigns.organizationId, organizationId), sql`${campaignRecipients.sentAt} is not null`, inScope(campaignRecipients.employeeId, within), gte(campaignRecipients.sentAt, aligned.from), sql`${campaignRecipients.sentAt} < ${aligned.to.toISOString()}::timestamp`));
      const [trainingsBefore] = await db
        .select({ assigned: sql<number>`count(*)::int`, completed: sql<number>`(count(*) filter (where ${trainingAssignments.status} = 'COMPLETED'))::int` })
        .from(trainingAssignments)
        .innerJoin(employees, and(eq(employees.id, trainingAssignments.employeeId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')))
        .where(and(eq(trainingAssignments.organizationId, organizationId), inScope(trainingAssignments.employeeId, within), gte(trainingAssignments.createdAt, aligned.from), sql`${trainingAssignments.createdAt} < ${aligned.to.toISOString()}::timestamp`));
      comparison = {
        from: aligned.from.toISOString(), to: aligned.to.toISOString(), elapsedDays: Math.round((aligned.elapsedMs / 86_400_000) * 10) / 10,
        // The people of the previous window are measured against TODAY's active population (membership of the past is not kept).
        participation: { value: pct(before.people, active.n), participants: before.people, population: active.n },
        reportRate: { value: pct(before.reports, exposedBefore.n), reports: before.reports, exposed: exposedBefore.n },
        trainingCompletion: { value: pct(trainingsBefore.completed, trainingsBefore.assigned), completed: trainingsBefore.completed, assigned: trainingsBefore.assigned },
        // Same rule as the whole-period growth: no percentage on a base too small to mean anything.
        xp: { total: before.total, growthPercent: before.total >= GAMIFICATION_V1.progressionMinBase ? Math.round(((current.total - before.total) / before.total) * 100) : null },
      };
    }
    const growth = previous && previous.total >= GAMIFICATION_V1.progressionMinBase ? Math.round(((current.total - previous.total) / previous.total) * 100) : null;
    return {
      enabled: true as const,
      settings,
      period,
      /** The window the figures cover (`from` null: since the launch). */
      window: { from: from ? from.toISOString() : null, to: now.toISOString() },
      /** The previous period cut to the same elapsed time — null since the launch. */
      comparison,
      restrictedToGroups: within?.groupNames ?? null,
      /** The organisation's confidentiality threshold applied to the aggregates below (level distribution…). */
      minGroupSize,
      kpis: {
        participation: { value: pct(current.people, active.n), participants: current.people, population: active.n },
        reportRate: { value: pct(current.reports, exposed.n), reports: current.reports, exposed: exposed.n },
        trainingCompletion: { value: pct(trainings.completed, trainings.assigned), completed: trainings.completed, assigned: trainings.assigned },
        xp: { total: current.total, previousTotal: previous?.total ?? null, growthPercent: growth },
      },
      levelDistribution: profiled >= minGroupSize ? LEVELS.map((l) => ({ level: l.level, name: l.name, count: levels.find((x) => x.level === l.level)?.n ?? 0 })) : null,
      badgesUnlocked: badgesInPeriod,
    };
  }

  /** Unlocked badges (best first) and level of every active employee — what the Employees table shows next to each person. */
  async employeesBadges(organizationId: string, within: LeagueScope = null) {
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled) return { enabled: false as const, byEmployee: {} };
    const rows = await this.database.client
      .select({ employeeId: employeeBadges.employeeId, slug: gamificationBadges.slug, name: gamificationBadges.name, icon: gamificationBadges.icon, rarity: gamificationBadges.rarity, tier: employeeBadges.tier, unlockedAt: employeeBadges.unlockedAt })
      .from(employeeBadges)
      .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
      .innerJoin(employees, and(eq(employees.id, employeeBadges.employeeId), isNull(employees.deletedAt)))
      .where(and(eq(employeeBadges.organizationId, organizationId), eq(employees.organizationId, organizationId), inScope(employeeBadges.employeeId, within)));
    const profiles = await this.database.client
      .select({ employeeId: gamificationProfiles.employeeId, totalXp: gamificationProfiles.totalXp })
      .from(gamificationProfiles)
      .where(and(eq(gamificationProfiles.organizationId, organizationId), inScope(gamificationProfiles.employeeId, within)));
    const weight: Record<string, number> = { LEGENDARY: 4, RARE: 3, UNCOMMON: 2, COMMON: 1 };
    const titles = settings.recognition ? await this.seasons.titleCounts(organizationId, within ? within.employeeIds : undefined) : new Map<string, number>();
    const byEmployee: Record<string, { level: { level: number; name: string }; totalXp: number; titles: number; badges: { slug: string; name: string; icon: string; rarity: string; tier: string; tierLabel: string }[] }> = {};
    const entry = (id: string, xp = 0) => (byEmployee[id] ??= { level: (({ level, name }) => ({ level, name }))(levelProgress(xp).current), totalXp: xp, titles: titles.get(id) ?? 0, badges: [] });
    for (const p of profiles) entry(p.employeeId, p.totalXp);
    for (const id of titles.keys()) entry(id);
    for (const r of rows.sort((a, b) => (weight[b.rarity] ?? 0) - (weight[a.rarity] ?? 0) || b.unlockedAt.getTime() - a.unlockedAt.getTime())) {
      entry(r.employeeId).badges.push({ slug: r.slug, name: r.name, icon: r.icon, rarity: r.rarity, tier: r.tier, tierLabel: tierLabel[r.tier as BadgeTier] || '' });
    }
    return { enabled: settings.badges, byEmployee };
  }

  /** Admin view of one person's progression: level, XP, badges, streak — nothing negative. */
  async employeeProgress(organizationId: string, employeeId: string, within: LeagueScope = null) {
    // Outside the viewer's groups: exactly like an unknown person.
    const [employee] = await this.database.client.select({ id: employees.id }).from(employees).where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), inScope(employees.id, within)));
    if (!employee) return null;
    const settings = await this.gamification.settingsInForce(organizationId);
    if (!settings.enabled) return { enabled: false as const };
    const profile = await this.gamification.profileOf(organizationId, employeeId);
    const level = levelProgress(profile?.totalXp ?? 0);
    const badges = settings.badges
      ? (await this.database.client
          .select({ slug: gamificationBadges.slug, name: gamificationBadges.name, icon: gamificationBadges.icon, rarity: gamificationBadges.rarity, tier: employeeBadges.tier, unlockedAt: employeeBadges.unlockedAt })
          .from(employeeBadges)
          .innerJoin(gamificationBadges, eq(gamificationBadges.id, employeeBadges.badgeId))
          .where(and(eq(employeeBadges.organizationId, organizationId), eq(employeeBadges.employeeId, employeeId)))
          .orderBy(desc(employeeBadges.unlockedAt))).map((b) => ({ ...b, tierLabel: tierLabel[b.tier as BadgeTier] || '' }))
      : [];
    const titles = settings.recognition ? await this.seasons.titlesOf(organizationId, employeeId, { forOthers: true }) : [];
    return { enabled: true as const, titles, totalXp: profile?.totalXp ?? 0, level: { level: level.current.level, name: level.current.name }, nextLevel: level.next ? { name: level.next.name, remaining: level.remaining } : null, percent: level.percent, streak: settings.streaks ? { current: profile?.streakCurrent ?? 0, best: profile?.streakBest ?? 0 } : null, badges };
  }
}
