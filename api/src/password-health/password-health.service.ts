import { Injectable } from '@nestjs/common';
import { and, eq, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignPasswordStrength, campaignRecipients, campaigns, organizations } from '../db/schema';
import { buildCampaignStrength, effectivePasswordHealthConfig, sanitizePasswordHealthSettings, type PasswordHealthSettings } from './settings';

/**
 * Feature flags for the one surviving mechanism: measuring, in the browser, how strong the value typed into a
 * simulated login page was. This service never sees a password (there is no code path that could carry one) and
 * never caches anything per password (no cache at all).
 */
@Injectable()
export class PasswordHealthService {
  constructor(private readonly database: DatabaseService) {}

  async getSettings(organizationId: string): Promise<PasswordHealthSettings> {
    const [org] = await this.database.client.select({ s: organizations.passwordHealthSettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizePasswordHealthSettings(org?.s);
  }

  async updateSettings(organizationId: string, raw: unknown) {
    const before = await this.getSettings(organizationId);
    const settings = sanitizePasswordHealthSettings({ ...before, ...(raw as object) });
    await this.database.client.update(organizations).set({ passwordHealthSettings: settings }).where(eq(organizations.id, organizationId));
    // Data minimisation: leaving the identified mode erases the levels already attached to people (the anonymous counters stay).
    if (effectivePasswordHealthConfig(before).campaignStrengthIdentified && !effectivePasswordHealthConfig(settings).campaignStrengthIdentified) {
      await this.database.client
        .update(campaignRecipients)
        .set({ passwordStrengthLevel: null })
        .where(sql`${campaignRecipients.campaignId} in (select id from campaigns where organization_id = ${organizationId})`);
    }
    return settings;
  }

  async config(organizationId: string) {
    return effectivePasswordHealthConfig(await this.getSettings(organizationId));
  }

  /**
   * Counts one measurement (a coarse level) for a campaign, once per recipient. The level always goes into the campaign
   * counter; it is ALSO stored on the recipient only when the organisation enabled the identified mode.
   * Returns false (silently) when the feature is off, or when this recipient was already counted.
   */
  async recordCampaignStrength(input: { organizationId: string; campaignId: string; recipientId: string; level: string }) {
    const config = await this.config(input.organizationId);
    if (!config.campaignStrengthEnabled) return false;
    const marked = await this.database.client
      .update(campaignRecipients)
      // The level is attached to the person ONLY in the identified mode chosen by the organisation.
      .set({ strengthRecordedAt: new Date(), passwordStrengthLevel: config.campaignStrengthIdentified ? input.level : null })
      .where(and(eq(campaignRecipients.id, input.recipientId), sql`${campaignRecipients.strengthRecordedAt} is null`))
      .returning({ id: campaignRecipients.id });
    if (marked.length === 0) return false;
    await this.database.client
      .insert(campaignPasswordStrength)
      .values({ campaignId: input.campaignId, organizationId: input.organizationId, level: input.level, count: 1 })
      .onConflictDoUpdate({ target: [campaignPasswordStrength.campaignId, campaignPasswordStrength.level], set: { count: sql`${campaignPasswordStrength.count} + 1` } });
    return true;
  }

  /**
   * Most recent measured level per employee (identified mode only), for the Employees list. Only a level — never a value.
   * Scoped to the organisation through the campaign.
   */
  async latestLevelsByEmployee(organizationId: string): Promise<Record<string, string>> {
    if (!(await this.config(organizationId)).campaignStrengthIdentified) return {};
    const rows = await this.database.client
      .select({ employeeId: campaignRecipients.employeeId, level: campaignRecipients.passwordStrengthLevel, at: campaignRecipients.strengthRecordedAt })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .where(and(eq(campaigns.organizationId, organizationId), sql`${campaignRecipients.passwordStrengthLevel} is not null`))
      .orderBy(sql`${campaignRecipients.strengthRecordedAt} asc`);
    const out: Record<string, string> = {};
    for (const r of rows) if (r.level) out[r.employeeId] = r.level; // ascending: the last one wins = the most recent
    return out;
  }

  /** Aggregate for the campaign report (organisation-scoped). Hidden below the minimum number of measurements. */
  async campaignStrength(organizationId: string, campaignId: string) {
    const [campaign] = await this.database.client.select({ id: campaigns.id }).from(campaigns).where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)));
    if (!campaign) return null;
    const config = await this.config(organizationId);
    const enabled = config.campaignStrengthEnabled;
    const rows = await this.database.client
      .select({ level: campaignPasswordStrength.level, count: campaignPasswordStrength.count })
      .from(campaignPasswordStrength)
      .where(and(eq(campaignPasswordStrength.campaignId, campaignId), eq(campaignPasswordStrength.organizationId, organizationId)));
    return { enabled, identified: config.campaignStrengthIdentified, ...buildCampaignStrength(Object.fromEntries(rows.map((r) => [r.level, r.count])), config.campaignStrengthIdentified ? 1 : undefined) };
  }
}
