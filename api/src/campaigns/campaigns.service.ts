import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { and, count, desc, eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaigns } from '../db/schema';

export type CampaignCreateInput = {
  organizationId: string;
  name: string;
  objective: string;
  audience: string;
  status?: string;
  template?: string;
  scheduledFor?: string;
};

export type CampaignRecord = CampaignCreateInput & {
  id: string;
  trackingToken: string;
  createdAt: string;
};

export type CampaignMetrics = {
  sent: number;
  delivered: number;
  opened: number;
  clicked: number;
  reported: number;
};

@Injectable()
export class CampaignsService {
  private readonly store = new Map<string, CampaignRecord>();

  constructor(private readonly database: DatabaseService) {}

  listCampaigns(organizationId: string) {
    return Array.from(this.store.values())
      .filter((campaign) => campaign.organizationId === organizationId)
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  createCampaign(input: CampaignCreateInput) {
    const id = `camp-${Date.now()}`;
    const record: CampaignRecord = {
      id,
      trackingToken: randomUUID(),
      organizationId: input.organizationId,
      name: input.name,
      objective: input.objective,
      audience: input.audience,
      status: input.status ?? 'DRAFT',
      template: input.template ?? 'general',
      scheduledFor: input.scheduledFor ?? new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };

    this.store.set(id, record);
    return record;
  }

  async listPersisted(organizationId: string) {
    if (!this.database.enabled) {
      return this.listCampaigns(organizationId);
    }

    return this.database.client
      .select()
      .from(campaigns)
      .where(eq(campaigns.organizationId, organizationId))
      .orderBy(desc(campaigns.createdAt));
  }

  async createPersisted(input: CampaignCreateInput) {
    if (!this.database.enabled) {
      return this.createCampaign(input);
    }

    const [created] = await this.database.client
      .insert(campaigns)
      .values({
        organizationId: input.organizationId,
        name: input.name,
        objective: input.objective,
        audience: input.audience,
        status: input.status ?? 'DRAFT',
        template: input.template ?? 'general',
        scheduledFor: input.scheduledFor ? new Date(input.scheduledFor) : null,
      })
      .returning();

    return created;
  }

  async findPersisted(id: string, organizationId: string) {
    if (!this.database.enabled) {
      return this.store.get(id)?.organizationId === organizationId ? this.store.get(id) : undefined;
    }

    const [campaign] = await this.database.client
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)));
    return campaign;
  }

  async markLaunched(id: string, organizationId: string) {
    if (!this.database.enabled) {
      const campaign = this.store.get(id);
      if (campaign?.organizationId === organizationId) {
        campaign.status = 'RUNNING';
      }
      return campaign;
    }

    const [updated] = await this.database.client
      .update(campaigns)
      .set({ status: 'RUNNING' })
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)))
      .returning();
    return updated;
  }

  async listWithMetrics(organizationId: string) {
    const records = await this.listPersisted(organizationId);

    return Promise.all(records.map(async (campaign) => ({
      ...campaign,
      metrics: await this.metricsForCampaign(campaign.id, organizationId),
    })));
  }

  async recordEvent(trackingToken: string, eventType: 'open' | 'click' | 'report', metadata: Record<string, unknown> = {}) {
    if (!this.database.enabled) {
      const campaign = Array.from(this.store.values()).find((item) => item.trackingToken === trackingToken);
      if (!campaign) return false;
      this.memoryEvents.push({ campaignId: campaign.id, organizationId: campaign.organizationId, eventType });
      return true;
    }

    const [campaign] = await this.database.client
      .select({ id: campaigns.id, organizationId: campaigns.organizationId })
      .from(campaigns)
      .where(eq(campaigns.trackingToken, trackingToken));

    if (!campaign) return false;

    await this.database.client.insert(campaignEvents).values({
      campaignId: campaign.id,
      organizationId: campaign.organizationId,
      eventType,
      metadata: JSON.stringify(metadata),
    });
    return true;
  }

  private readonly memoryEvents: Array<{ campaignId: string; organizationId: string; eventType: string }> = [];

  private async metricsForCampaign(campaignId: string, organizationId: string): Promise<CampaignMetrics> {
    if (!this.database.enabled) {
      const events = this.memoryEvents.filter((event) => event.campaignId === campaignId && event.organizationId === organizationId);
      return {
        sent: events.filter((event) => event.eventType === 'sent').length,
        delivered: events.filter((event) => event.eventType === 'open').length,
        opened: events.filter((event) => event.eventType === 'open').length,
        clicked: events.filter((event) => event.eventType === 'click').length,
        reported: events.filter((event) => event.eventType === 'report').length,
      };
    }

    const rows = await this.database.client
      .select({ eventType: campaignEvents.eventType, total: count() })
      .from(campaignEvents)
      .where(and(
        eq(campaignEvents.campaignId, campaignId),
        eq(campaignEvents.organizationId, organizationId),
      ))
      .groupBy(campaignEvents.eventType);
    const totals = new Map(rows.map((row) => [row.eventType, Number(row.total)]));

    return {
      sent: totals.get('sent') ?? 0,
      delivered: totals.get('open') ?? 0,
      opened: totals.get('open') ?? 0,
      clicked: totals.get('click') ?? 0,
      reported: totals.get('report') ?? 0,
    };
  }
}
