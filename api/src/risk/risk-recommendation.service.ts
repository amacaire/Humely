import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { riskRecommendations } from '../db/schema';
import type { Recommendation } from './engine';

const DISMISS_QUIET_DAYS = 30;

@Injectable()
export class RiskRecommendationService {
  private readonly logger = new Logger(RiskRecommendationService.name);

  constructor(private readonly database: DatabaseService) {}

  private scope(organizationId: string, groupId: string | null) {
    return groupId
      ? and(eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.groupId, groupId))
      : and(eq(riskRecommendations.organizationId, organizationId), isNull(riskRecommendations.groupId));
  }

  /**
   * Reconciles the rule engine's current output with the persisted lifecycle: still-firing rules stay OPEN
   * (text refreshed), rules that stopped firing are RESOLVED, and a rule dismissed by a human is not
   * re-raised for 30 days.
   */
  async sync(organizationId: string, groupId: string | null, recommendations: Recommendation[], calculationVersion: string) {
    const rows = await this.database.client.select().from(riskRecommendations).where(this.scope(organizationId, groupId));
    const open = new Map(rows.filter((r) => r.status === 'OPEN').map((r) => [r.ruleCode, r]));
    const quietSince = Date.now() - DISMISS_QUIET_DAYS * 86_400_000;
    const recentlyDismissed = new Set(rows.filter((r) => r.status === 'DISMISSED' && r.closedAt && r.closedAt.getTime() >= quietSince).map((r) => r.ruleCode));
    const firing = new Set(recommendations.map((r) => r.ruleCode));
    let created = 0;

    for (const rec of recommendations) {
      const existing = open.get(rec.ruleCode);
      const values = { title: rec.title, description: rec.description, reason: rec.reason, priority: rec.priority, action: rec.action, expectedOutcome: rec.expectedOutcome, calculationVersion, updatedAt: new Date() };
      if (existing) {
        await this.database.client.update(riskRecommendations).set(values).where(eq(riskRecommendations.id, existing.id));
        continue;
      }
      if (recentlyDismissed.has(rec.ruleCode)) continue;
      try {
        await this.database.client.insert(riskRecommendations).values({ organizationId, groupId, scope: rec.scope, ruleCode: rec.ruleCode, ...values });
        created += 1;
      } catch (error) {
        // A concurrent run inserted the same OPEN rule first (partial unique index) — harmless.
        if ((error as { code?: string }).code !== '23505') throw error;
      }
    }

    for (const [ruleCode, row] of open) {
      if (firing.has(ruleCode)) continue;
      await this.database.client.update(riskRecommendations).set({ status: 'RESOLVED', closedAt: new Date(), updatedAt: new Date() }).where(eq(riskRecommendations.id, row.id));
    }
    return { created };
  }

  async listOpen(organizationId: string, groupId: string | null, limit = 10) {
    return this.database.client
      .select()
      .from(riskRecommendations)
      .where(and(this.scope(organizationId, groupId), eq(riskRecommendations.status, 'OPEN')))
      .orderBy(desc(riskRecommendations.priority))
      .limit(limit);
  }

  async listAllOpen(organizationId: string) {
    return this.database.client
      .select()
      .from(riskRecommendations)
      .where(and(eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.status, 'OPEN')))
      .orderBy(desc(riskRecommendations.priority));
  }

  async dismiss(organizationId: string, id: string, userId: string) {
    const [updated] = await this.database.client
      .update(riskRecommendations)
      .set({ status: 'DISMISSED', closedAt: new Date(), closedBy: userId, updatedAt: new Date() })
      .where(and(eq(riskRecommendations.id, id), eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.status, 'OPEN')))
      .returning({ id: riskRecommendations.id });
    if (!updated) throw new NotFoundException('Recommandation introuvable.');
    return { id: updated.id, status: 'DISMISSED' as const };
  }

  async recentlyResolvedCount(organizationId: string, sinceDays: number) {
    const since = new Date(Date.now() - sinceDays * 86_400_000);
    const rows = await this.database.client
      .select({ id: riskRecommendations.id })
      .from(riskRecommendations)
      .where(and(eq(riskRecommendations.organizationId, organizationId), eq(riskRecommendations.status, 'RESOLVED'), gte(riskRecommendations.closedAt, since)));
    return rows.length;
  }
}
