import { Injectable } from '@nestjs/common';
import { and, eq, isNotNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, trainingAssignments } from '../db/schema';
import { computeTrainingImpact, type CampaignOutcomeRow, type TrainingCompletionRow } from './training-impact';

@Injectable()
export class TrainingImpactService {
  constructor(private readonly database: DatabaseService) {}

  /** Everything `computeTrainingImpact` needs, fetched from the organization's real, already-sent
   * campaigns and already-completed trainings — the three reports that already existed separately
   * (campaign comparison, risk score, training report), finally read together instead of apart. */
  async getImpact(organizationId: string) {
    const campaignRows = await this.database.client
      .select({
        employeeId: campaignRecipients.employeeId,
        campaignId: campaigns.id,
        completedAt: campaigns.completedAt,
        sent: sql<boolean>`bool_or(${campaignEvents.eventType} = 'SENT')`,
        clickedOrSubmitted: sql<boolean>`bool_or(${campaignEvents.eventType} in ('CLICKED', 'FORM_SUBMITTED'))`,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .leftJoin(campaignEvents, eq(campaignEvents.campaignRecipientId, campaignRecipients.id))
      .where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED'), isNotNull(campaigns.completedAt)))
      .groupBy(campaignRecipients.employeeId, campaigns.id, campaigns.completedAt);

    const trainingRows = await this.database.client
      .select({ employeeId: trainingAssignments.employeeId, completedAt: trainingAssignments.completedAt })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.status, 'COMPLETED'), isNotNull(trainingAssignments.completedAt)));

    // A recipient whose employee has since been erased (RGPD) keeps their row for aggregate counts
    // elsewhere, but has no employeeId left to pair across campaigns here — excluded, never paired
    // against the wrong person. Likewise, never a trigger/retest for someone the e-mail never
    // actually reached (bounced, queued-but-not-sent).
    const campaignOutcomes: CampaignOutcomeRow[] = campaignRows
      .filter((r): r is typeof r & { employeeId: string; completedAt: Date } => r.employeeId !== null && r.completedAt !== null && r.sent)
      .map((r) => ({ employeeId: r.employeeId, campaignId: r.campaignId, completedAt: r.completedAt, clickedOrSubmitted: r.clickedOrSubmitted }));

    const trainingCompletions: TrainingCompletionRow[] = trainingRows
      .filter((r): r is typeof r & { employeeId: string; completedAt: Date } => r.employeeId !== null && r.completedAt !== null)
      .map((r) => ({ employeeId: r.employeeId, completedAt: r.completedAt }));

    return computeTrainingImpact(campaignOutcomes, trainingCompletions);
  }
}
