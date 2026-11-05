import { Injectable } from '@nestjs/common';
import { and, count, eq, isNull, ne } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, emailDomains, employees, organizations } from '../db/schema';
import { CacheService } from '../common/cache.service';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  async getStatus(organizationId: string) {
    const [[organization], [employeeCount], [domain], [campaignCount]] = await Promise.all([
      this.database.client.select().from(organizations).where(eq(organizations.id, organizationId)),
      this.database.client
        .select({ total: count() })
        .from(employees)
        .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt))),
      this.database.client.select().from(emailDomains).where(eq(emailDomains.organizationId, organizationId)),
      this.database.client
        .select({ total: count() })
        .from(campaigns)
        .where(and(eq(campaigns.organizationId, organizationId), ne(campaigns.status, 'DRAFT'))),
    ]);

    // No "organisation profile" step any more: sector and size had no effect and are no longer asked (Paramètres → Général).
    const steps = {
      employees: Number(employeeCount.total) > 0,
      emailDomain: domain?.status === 'VERIFIED',
      firstCampaign: Number(campaignCount.total) > 0,
    };

    const completed = Object.values(steps).every(Boolean) || Boolean(organization?.onboardingCompletedAt);

    return { steps, completed };
  }

  async complete(organizationId: string) {
    const [updated] = await this.database.client
      .update(organizations)
      .set({ onboardingCompletedAt: new Date() })
      .where(eq(organizations.id, organizationId))
      .returning({ id: organizations.id, onboardingCompletedAt: organizations.onboardingCompletedAt });
    // The dashboard response embeds onboarding.completed and is cached for up to 60s — without
    // this, a just-completed org would still see the welcome modal on their very next page load.
    await this.cache.invalidateDashboard(organizationId);
    return updated;
  }
}
