import { Injectable } from '@nestjs/common';
import { and, count, eq, isNull, ne } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, emailDomains, employees, organizations } from '../db/schema';

@Injectable()
export class OnboardingService {
  constructor(private readonly database: DatabaseService) {}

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

    const steps = {
      organization: Boolean(organization?.industry && organization?.companySize),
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
    return updated;
  }
}
