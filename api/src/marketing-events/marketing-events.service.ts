import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, gte, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { marketingEvents } from '../db/schema';
import { validateMarketingEvent, type MarketingEventName } from './marketing-event';

const MAX_PATH_BREAKDOWN_ROWS = 20;
const MAX_REFERRER_BREAKDOWN_ROWS = 20;

export type MarketingEventsSummary = {
  rangeDays: number;
  totalsByEvent: { name: MarketingEventName; count: number }[];
  topPaths: { path: string; count: number }[];
  topReferrers: { referrer: string; count: number }[];
  pricingCtaByPlan: { plan: string; count: number }[];
  signupFunnel: { submitted: number; succeeded: number; failed: number; conversionRate: number | null };
};

@Injectable()
export class MarketingEventsService {
  constructor(private readonly database: DatabaseService) {}

  /** Validates and stores one event — never throws on a storage failure in a way that could break the page sending
   * it: the controller wraps this fire-and-forget on the client side, but server-side a malformed payload still
   * becomes a clean 400 (via MarketingEventError), not a 500. */
  async record(input: unknown) {
    const event = validateMarketingEvent(input);
    await this.database.client.insert(marketingEvents).values({
      name: event.name,
      path: event.path,
      referrer: event.referrer,
      sessionId: event.sessionId,
      properties: event.properties,
    });
  }

  /** Everything the admin dashboard needs in one call, scoped to the last `rangeDays` days — a handful of small
   * aggregate queries rather than one giant join, since each answers a different, independent question. */
  async summary(rangeDays: number): Promise<MarketingEventsSummary> {
    const since = new Date(Date.now() - rangeDays * 24 * 60 * 60 * 1000);
    const db = this.database.client;

    const totalsByEvent = await db
      .select({ name: marketingEvents.name, count: count() })
      .from(marketingEvents)
      .where(gte(marketingEvents.createdAt, since))
      .groupBy(marketingEvents.name);

    const topPaths = await db
      .select({ path: sql<string>`coalesce(${marketingEvents.path}, '(inconnu)')`, count: count() })
      .from(marketingEvents)
      .where(and(eq(marketingEvents.name, 'page_view'), gte(marketingEvents.createdAt, since)))
      .groupBy(marketingEvents.path)
      .orderBy(desc(count()))
      .limit(MAX_PATH_BREAKDOWN_ROWS);

    const topReferrers = await db
      .select({ referrer: sql<string>`coalesce(nullif(${marketingEvents.referrer}, ''), '(direct)')`, count: count() })
      .from(marketingEvents)
      .where(and(eq(marketingEvents.name, 'page_view'), gte(marketingEvents.createdAt, since)))
      .groupBy(sql`coalesce(nullif(${marketingEvents.referrer}, ''), '(direct)')`)
      .orderBy(desc(count()))
      .limit(MAX_REFERRER_BREAKDOWN_ROWS);

    const pricingCtaByPlan = await db
      .select({ plan: sql<string>`coalesce(${marketingEvents.properties}->>'plan', '(inconnu)')`, count: count() })
      .from(marketingEvents)
      .where(and(eq(marketingEvents.name, 'pricing_cta_clicked'), gte(marketingEvents.createdAt, since)))
      .groupBy(sql`${marketingEvents.properties}->>'plan'`);

    const byName = new Map(totalsByEvent.map((r) => [r.name, r.count]));
    const submitted = byName.get('signup_submitted') ?? 0;
    const succeeded = byName.get('signup_succeeded') ?? 0;
    const failed = byName.get('signup_failed') ?? 0;

    return {
      rangeDays,
      totalsByEvent: totalsByEvent.map((r) => ({ name: r.name as MarketingEventName, count: r.count })),
      topPaths,
      topReferrers,
      pricingCtaByPlan: pricingCtaByPlan.map((r) => ({ plan: r.plan, count: r.count })),
      signupFunnel: { submitted, succeeded, failed, conversionRate: submitted > 0 ? succeeded / submitted : null },
    };
  }
}
