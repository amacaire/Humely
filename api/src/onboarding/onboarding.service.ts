import { Injectable } from '@nestjs/common';
import { and, count, eq, inArray, isNull, ne } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, campaignRecipients, emailDomains, employees, organizations, smtpConfigs, trainingAssignments } from '../db/schema';
import { billableEmployeesWhere } from '../commercial/seats.service';
import { EntitlementsService } from '../commercial/entitlements.service';
import { buildActivation } from './activation';
import { CacheService } from '../common/cache.service';

@Injectable()
export class OnboardingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
    private readonly entitlements: EntitlementsService,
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

  /**
   * The activation path with its real progress (commercial goal: the first perceived value as early as possible). Every step reads a fact; the trial
   * state rides along so the screen can say how many days remain, and that nothing is charged automatically. Safe to call often: six small counts.
   */
  async getActivation(organizationId: string) {
    const [[employeeCount], [smtp], [domain], [launched], [trainings], [active], resolved] = await Promise.all([
      this.database.client.select({ total: count() }).from(employees).where(billableEmployeesWhere(organizationId)),
      this.database.client.select({ status: smtpConfigs.lastTestStatus }).from(smtpConfigs).where(eq(smtpConfigs.organizationId, organizationId)),
      this.database.client.select({ status: emailDomains.status }).from(emailDomains).where(eq(emailDomains.organizationId, organizationId)),
      this.database.client.select({ total: count() }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId), ne(campaigns.status, 'DRAFT'))),
      this.database.client.select({ total: count() }).from(trainingAssignments).where(eq(trainingAssignments.organizationId, organizationId)),
      this.database.client.select({ total: count() }).from(campaignRecipients).innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
        .where(and(eq(campaigns.organizationId, organizationId), inArray(campaignRecipients.status, ['OPENED', 'CLICKED', 'REPORTED']))),
      this.entitlements.resolve(organizationId),
    ]);
    const activation = buildActivation({
      billableEmployees: Number(employeeCount.total), smtpConfigured: Boolean(smtp), smtpTested: smtp?.status === 'SUCCESS', domainVerified: domain?.status === 'VERIFIED',
      trainingAssignments: Number(trainings.total), campaignsLaunched: Number(launched.total), recipientsWithActivity: Number(active.total),
    });
    return {
      ...activation,
      trial: { active: resolved.phase === 'TRIAL', daysLeft: resolved.trialDaysLeft, endsAt: resolved.trialEndsAt?.toISOString() ?? null },
    };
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
