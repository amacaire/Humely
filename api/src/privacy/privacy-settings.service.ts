import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { sanitizePrivacySettings, type PrivacySettings } from '../common/privacy-settings';

/** Reads and writes the organisation's confidentiality threshold (common/privacy-settings.ts) — Reports and Human Risk read it here. */
@Injectable()
export class PrivacySettingsService {
  constructor(private readonly database: DatabaseService) {}

  async get(organizationId: string): Promise<PrivacySettings> {
    const [row] = await this.database.client.select({ s: organizations.privacySettings }).from(organizations).where(eq(organizations.id, organizationId));
    return sanitizePrivacySettings(row?.s);
  }

  async minGroupSize(organizationId: string): Promise<number> {
    return (await this.get(organizationId)).minGroupSize;
  }

  async update(organizationId: string, raw: unknown): Promise<PrivacySettings> {
    const settings = sanitizePrivacySettings({ ...(await this.get(organizationId)), ...(raw && typeof raw === 'object' ? raw : {}) });
    await this.database.client.update(organizations).set({ privacySettings: settings }).where(eq(organizations.id, organizationId));
    return settings;
  }
}
