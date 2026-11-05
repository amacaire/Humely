import { Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { complianceChecklist, cseNotice, employeeNotice, sanitizeComplianceRecord, type ComplianceContext, type LeagueComplianceRecord } from './engine';
import { GamificationService } from './gamification.service';
import { sanitizeContacts } from '../organizations/contacts';

/** "Conforme France": the checklist and the information notices, always generated from the settings in force (engine/compliance.ts). */
@Injectable()
export class LeagueComplianceService {
  constructor(
    private readonly database: DatabaseService,
    private readonly gamification: GamificationService,
  ) {}

  private async context(organizationId: string): Promise<ComplianceContext & { country: string }> {
    const [org] = await this.database.client.select({ name: organizations.name, record: organizations.leagueCompliance, country: organizations.country, contacts: organizations.contacts }).from(organizations).where(eq(organizations.id, organizationId));
    return { country: org?.country ?? 'FR', orgName: org?.name ?? '', dpoContact: sanitizeContacts(org?.contacts).dpoContact ?? null, settings: await this.gamification.settingsInForce(organizationId), minGroupSize: await this.gamification.privacyThreshold(organizationId), record: sanitizeComplianceRecord(org?.record) };
  }

  async kit(organizationId: string) {
    const ctx = await this.context(organizationId);
    // The French labour-law references (Code du travail, CSE) concern organisations established in France (Paramètres → Général → Pays).
    return { applicable: ctx.country === 'FR', country: ctx.country, record: ctx.record, checklist: complianceChecklist(ctx), notices: { employees: employeeNotice(ctx), cse: cseNotice(ctx) } };
  }

  /** What every employee can read from their League page: the employees' notice only. */
  async employeeNotice(organizationId: string) {
    return employeeNotice(await this.context(organizationId), { forEmployees: true });
  }

  async updateRecord(organizationId: string, raw: unknown): Promise<{ record: LeagueComplianceRecord; before: LeagueComplianceRecord }> {
    const [org] = await this.database.client.select({ record: organizations.leagueCompliance }).from(organizations).where(eq(organizations.id, organizationId));
    const before = sanitizeComplianceRecord(org?.record);
    const record = sanitizeComplianceRecord(raw);
    await this.database.client.update(organizations).set({ leagueCompliance: record }).where(eq(organizations.id, organizationId));
    return { record, before };
  }
}
