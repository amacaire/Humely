import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { and, eq, gt, isNotNull, isNull, lt, or, sql } from 'drizzle-orm';
import { COMMERCIAL_RULES } from '../commercial/catalog';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { OnboardingService } from '../onboarding/onboarding.service';
import { BillingMailService } from './billing-mail.service';
import { trialEmail } from './trial-emails';
import { TRIAL_STEP_ACTION, latestDueStep } from './trial-sequence';

const DAY_MS = 24 * 60 * 60 * 1000;
const BATCH = 200;
const appBaseUrl = () => (process.env.APP_URL ?? 'http://localhost:3000').replace(/\/+$/, '');

/**
 * The trial's e-mail sequence: a welcome, a mid-trial check-in, "3 days left", "1 day left" and "the trial is over", sent from the platform to the people who manage
 * the organisation, each at most once per organisation. Only organisations billed directly with nothing paid, and only the latest step whose moment has come (the
 * calendar is billing/trial-sequence.ts). Nothing here ever charges anyone. Safe to run often: every send is recorded and checked first.
 */
@Injectable()
export class TrialSequenceService {
  private readonly logger = new Logger(TrialSequenceService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly mail: BillingMailService,
    private readonly onboarding: OnboardingService,
  ) {}

  @Cron('*/30 * * * *')
  async tick() {
    if (!this.database.enabled) return;
    try {
      await this.run(new Date());
    } catch (error) {
      this.logger.error(`Trial e-mail sequence failed: ${error instanceof Error ? error.message : error}`);
    }
  }

  /** One pass (optionally for one organisation: the manual run of the platform team and the tests). Returns how many organisations were looked at and how many e-mails left. */
  async run(now: Date, options: { organizationId?: string } = {}): Promise<{ considered: number; sent: number }> {
    // Organisations whose trial is running, or ended within the consultation period (the "trial is over" e-mail), with nothing paid.
    const orgs = await this.database.client
      .select({ id: organizations.id, name: organizations.name, createdAt: organizations.createdAt, trialEndsAt: organizations.trialEndsAt })
      .from(organizations)
      .where(and(
        isNotNull(organizations.trialEndsAt),
        gt(organizations.trialEndsAt, new Date(now.getTime() - COMMERCIAL_RULES.readOnlyDaysAfterTrial * DAY_MS)),
        lt(organizations.createdAt, new Date(now.getTime() + 1)),
        eq(organizations.status, 'ACTIVE'),
        eq(organizations.billingMode, 'DIRECT'),
        options.organizationId ? eq(organizations.id, options.organizationId) : undefined,
        or(isNull(organizations.subscriptionStatus), sql`${organizations.subscriptionStatus} not in ('active','trialing','past_due')`),
      ))
      .limit(BATCH);
    let sent = 0;
    for (const org of orgs) {
      try {
        if (await this.sendDueStep(org, now)) sent += 1;
      } catch (error) {
        this.logger.warn(`Trial e-mail for ${org.id} failed: ${error instanceof Error ? error.message : error}`);
      }
    }
    return { considered: orgs.length, sent };
  }

  private async sendDueStep(org: { id: string; name: string; createdAt: Date; trialEndsAt: Date | null }, now: Date): Promise<boolean> {
    if (!org.trialEndsAt) return false;
    const step = latestDueStep({ startedAt: org.createdAt, trialEndsAt: org.trialEndsAt, now });
    if (!step) return false;
    const activation = await this.onboarding.getActivation(org.id);
    const next = activation.steps.find((s) => s.id === activation.nextStepId);
    const readOnlyEndsAt = new Date(org.trialEndsAt.getTime() + COMMERCIAL_RULES.readOnlyDaysAfterTrial * DAY_MS);
    const mail = trialEmail(step, {
      orgName: org.name,
      appUrl: `${appBaseUrl()}/dashboard`,
      subscriptionUrl: `${appBaseUrl()}/settings/organization/subscription`,
      trialDays: COMMERCIAL_RULES.trialDays,
      readOnlyDays: COMMERCIAL_RULES.readOnlyDaysAfterTrial,
      trialEndsAt: org.trialEndsAt,
      readOnlyEndsAt,
      nextStepTitle: next?.title ?? null,
      activationPercent: activation.percent,
    });
    // `since` = the creation of the organisation: a step already sent at any time for this organisation is never sent again.
    const result = await this.mail.sendToManagers(org.id, mail, { auditAction: TRIAL_STEP_ACTION[step], since: org.createdAt });
    return result.sent > 0;
  }
}
