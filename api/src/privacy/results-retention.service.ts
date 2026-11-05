import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { and, eq, isNull, notLike, or, sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { CacheService } from '../common/cache.service';
import { retentionCutoff, sanitizePrivacySettings } from '../common/privacy-settings';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, employees, learningEvents, learningSessions, organizations } from '../db/schema';
import { RiskQueueService } from '../risk/risk-queue.service';

/** Same marker as a GDPR erasure (employees.service.ts eraseData): the row is excluded from every list of people. */
const ERASED_EMAIL_SUFFIX = '@deleted.invalid';
/** Per organisation and per run: a large backlog is worked through over a few nights rather than in one long transaction. */
const BATCH = 1000;


/**
 * Applies the organisation's retention of individual simulation results (Paramètres → Human Risk, common/privacy-settings.ts).
 * For every recipient of a campaign launched before the cutoff, the person's results are pseudonymised — the same method as a
 * GDPR erasure, applied to one campaign instead of one person:
 * - the recipient and its events are moved to a new anonymised placeholder person (one per recipient, so nothing links two
 *   campaigns together): the campaign's counts, rates and score stay exactly the same; who did what is gone;
 * - the person's links for that campaign stop working (the token hash is replaced by one nobody holds);
 * - the password-strength level and the learning walkthrough of that campaign (sessions, events) are deleted.
 * The person keeps everything else (other campaigns, courses). Idempotent: an already pseudonymised recipient is skipped.
 */
@Injectable()
export class ResultsRetentionService {
  private readonly logger = new Logger(ResultsRetentionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly audit: AuditService,
    private readonly cache: CacheService,
    private readonly riskQueue: RiskQueueService,
  ) {}

  @Cron('30 3 * * *')
  async run() {
    if (!this.database.enabled) return;
    const orgs = await this.database.client.select({ id: organizations.id, settings: organizations.privacySettings }).from(organizations);
    for (const org of orgs) {
      const months = sanitizePrivacySettings(org.settings).resultsRetentionMonths;
      if (!months) continue;
      try {
        await this.applyFor(org.id, months);
      } catch (error) {
        this.logger.error(`Results retention failed for organization ${org.id}: ${error instanceof Error ? error.message : error}`);
      }
    }
  }

  async applyFor(organizationId: string, months: number, now = new Date()): Promise<number> {
    const cutoff = retentionCutoff(now, months);
    const due = await this.database.client
      .select({ recipientId: campaignRecipients.id, campaignId: campaignRecipients.campaignId, employeeId: campaignRecipients.employeeId })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .where(and(eq(campaigns.organizationId, organizationId), sql`coalesce(${campaigns.startedAt}, ${campaigns.createdAt}) < ${cutoff.toISOString()}`, notLike(employees.email, `%${ERASED_EMAIL_SUFFIX}`)))
      .limit(BATCH);

    for (const row of due) {
      await this.database.client.transaction(async (tx) => {
        const placeholderId = randomUUID();
        await tx.insert(employees).values({ id: placeholderId, organizationId, email: `erased-${placeholderId}${ERASED_EMAIL_SUFFIX}`, firstName: 'Anonymisé', lastName: '', status: 'INACTIVE', deletedAt: now });
        await tx.update(campaignRecipients).set({ employeeId: placeholderId, trackingTokenHash: hashToken(generateSecureToken()), passwordStrengthLevel: null }).where(eq(campaignRecipients.id, row.recipientId));
        // Events carry the person too — including the legacy quiz events written without a recipient id.
        await tx
          .update(campaignEvents)
          .set({ employeeId: placeholderId })
          .where(or(eq(campaignEvents.campaignRecipientId, row.recipientId), and(eq(campaignEvents.campaignId, row.campaignId), eq(campaignEvents.employeeId, row.employeeId), isNull(campaignEvents.campaignRecipientId))));
        await tx.delete(learningEvents).where(eq(learningEvents.recipientId, row.recipientId));
        await tx.delete(learningSessions).where(eq(learningSessions.recipientId, row.recipientId));
      });
    }

    if (due.length > 0) {
      await this.audit.record({ organizationId, actorEmail: 'system@phishaware', action: 'RESULTS_RETENTION_APPLIED', resourceType: 'organization', resourceId: organizationId, metadata: { recipients: due.length, months } });
      await this.cache.invalidateDashboard(organizationId);
      // The Human Risk scores of these people no longer include the pseudonymised campaigns.
      this.riskQueue.requestRecalculation(organizationId, 'DAILY');
      this.logger.log(`Pseudonymised ${due.length} result(s) older than ${months} months for organization ${organizationId}.`);
    }
    return due.length;
  }
}
