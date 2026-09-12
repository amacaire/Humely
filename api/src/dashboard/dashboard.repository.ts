import { Injectable } from '@nestjs/common';
import { and, between, countDistinct, eq, gte, lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaigns, trainingAssignments } from '../db/schema';

export type PeriodMetrics = {
  sent: number;
  delivered: number;
  clicked: number;
  reported: number;
  trainingCompleted: number;
  campaigns: number;
};

@Injectable()
export class DashboardRepository {
  constructor(private readonly database: DatabaseService) {}

  async metricsForRange(organizationId: string, from: Date, to: Date): Promise<PeriodMetrics> {
    const eventRows = await this.database.client
      .select({ eventType: campaignEvents.eventType, total: countDistinct(campaignEvents.campaignRecipientId) })
      .from(campaignEvents)
      .where(
        and(
          eq(campaignEvents.organizationId, organizationId),
          gte(campaignEvents.occurredAt, from),
          lt(campaignEvents.occurredAt, to),
        ),
      )
      .groupBy(campaignEvents.eventType);

    const counts = new Map(eventRows.map((row) => [row.eventType, Number(row.total)]));
    // No bounce/delivery-failure detection yet, so "delivered" is treated as "sent".
    const sent = counts.get('SENT') ?? 0;

    const [assignmentRow] = await this.database.client
      .select({
        assigned: sql<number>`count(*)`,
        completed: sql<number>`count(*) filter (where ${trainingAssignments.status} = 'COMPLETED')`,
      })
      .from(trainingAssignments)
      .where(
        and(
          eq(trainingAssignments.organizationId, organizationId),
          gte(trainingAssignments.createdAt, from),
          lt(trainingAssignments.createdAt, to),
        ),
      );

    const assigned = Number(assignmentRow?.assigned ?? 0);
    const completed = Number(assignmentRow?.completed ?? 0);
    const trainingCompleted = assigned > 0 ? Math.round((completed / assigned) * 100) : 0;

    const [campaignRow] = await this.database.client
      .select({ total: sql<number>`count(*)` })
      .from(campaigns)
      .where(
        and(
          eq(campaigns.organizationId, organizationId),
          eq(campaigns.status, 'COMPLETED'),
          gte(campaigns.completedAt, from),
          lt(campaigns.completedAt, to),
        ),
      );

    return {
      sent,
      delivered: sent,
      clicked: counts.get('CLICKED') ?? 0,
      reported: counts.get('REPORTED') ?? 0,
      trainingCompleted,
      campaigns: Number(campaignRow?.total ?? 0),
    };
  }

  async trendByDay(organizationId: string, from: Date, to: Date) {
    const rows = await this.database.client
      .select({
        day: sql<string>`date_trunc('day', ${campaignEvents.occurredAt})`,
        eventType: campaignEvents.eventType,
        total: countDistinct(campaignEvents.campaignRecipientId),
      })
      .from(campaignEvents)
      .where(
        and(
          eq(campaignEvents.organizationId, organizationId),
          between(campaignEvents.occurredAt, from, to),
        ),
      )
      .groupBy(sql`date_trunc('day', ${campaignEvents.occurredAt})`, campaignEvents.eventType)
      .orderBy(sql`date_trunc('day', ${campaignEvents.occurredAt})`);

    const byDay = new Map<string, { sent: number; clicked: number; reported: number }>();
    for (const row of rows) {
      const key = new Date(row.day).toISOString().slice(0, 10);
      const bucket = byDay.get(key) ?? { sent: 0, clicked: 0, reported: 0 };
      if (row.eventType === 'SENT') bucket.sent += Number(row.total);
      if (row.eventType === 'CLICKED') bucket.clicked += Number(row.total);
      if (row.eventType === 'REPORTED') bucket.reported += Number(row.total);
      byDay.set(key, bucket);
    }

    return Array.from(byDay.entries()).map(([date, bucket]) => ({
      date,
      clickRate: bucket.sent > 0 ? Number((bucket.clicked / bucket.sent).toFixed(3)) : 0,
      reportRate: bucket.sent > 0 ? Number((bucket.reported / bucket.sent).toFixed(3)) : 0,
    }));
  }
}
