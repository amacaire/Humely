import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { gamificationBadges, gamificationChallenges } from '../db/schema';
import { BADGE_CATALOG, CHALLENGE_CATALOG, tiersFor } from './engine';

/**
 * Seeds the badge and challenge catalogues (levels live in code: `GAMIFICATION_V1`). Idempotent — run it as often as
 * you like: existing rows are updated in place by slug, nothing is duplicated, and unlocked badges keep their id.
 */
@Injectable()
export class GamificationSeedService implements OnModuleInit {
  private readonly logger = new Logger(GamificationSeedService.name);

  constructor(private readonly database: DatabaseService) {}

  async onModuleInit() {
    if (!this.database.enabled) return;
    try {
      const r = await this.seed();
      this.logger.log(`Cyber League catalogue ready (${r.badges} badges, ${r.challenges} challenges).`);
    } catch (error) {
      // A seed problem must never prevent the API from starting.
      this.logger.error(`Cyber League seed failed: ${(error as Error).message}`);
    }
  }

  async seed() {
    const db = this.database.client;
    for (const b of BADGE_CATALOG) {
      const thresholds = b.criteria.kind === 'FACT' ? b.criteria.thresholds : [];
      const tiers = thresholds.length > 1 ? tiersFor(thresholds.length).map((tier, i) => ({ tier, threshold: thresholds[i] })) : [];
      const values = {
        name: b.name, description: b.description, icon: b.icon, category: b.category, rarity: b.rarity, tiers,
        criteria: { rule: b.criteria, hint: b.hint, secret: Boolean(b.secret) }, xpReward: b.xpReward, sortOrder: b.sortOrder, updatedAt: new Date(),
      };
      await db.insert(gamificationBadges).values({ slug: b.slug, ...values }).onConflictDoUpdate({ target: gamificationBadges.slug, set: values });
    }
    for (const c of CHALLENGE_CATALOG) {
      const values = { title: c.title, description: c.description, kind: c.kind, objectives: c.objective, xpReward: c.xpReward, badgeSlug: c.badgeSlug ?? null };
      const [existing] = await db.select({ id: gamificationChallenges.id }).from(gamificationChallenges).where(and(eq(gamificationChallenges.slug, c.slug), isNull(gamificationChallenges.organizationId)));
      if (existing) await db.update(gamificationChallenges).set(values).where(eq(gamificationChallenges.id, existing.id));
      else await db.insert(gamificationChallenges).values({ slug: c.slug, organizationId: null, ...values });
    }
    return { badges: BADGE_CATALOG.length, challenges: CHALLENGE_CATALOG.length };
  }
}
