import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, lte } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, scenarioVersions } from '../../db/schema';
import { CURRENT_MODEL, normalizeSimulationEvents, type BehavioralSignal, type RawSimulationEvent } from '../engine';
import type { RiskPeriod, RiskSignalProvider, SignalBatch } from './risk-signal-provider';

@Injectable()
export class PhishingSimulationSignalProvider implements RiskSignalProvider {
  readonly name = 'PHISHING_SIMULATION';

  constructor(private readonly database: DatabaseService) {}

  async getSignals(organizationId: string, employeeIds: string[], period: RiskPeriod): Promise<SignalBatch> {
    const byEmployee = new Map<string, BehavioralSignal[]>();
    if (employeeIds.length === 0) return { byEmployee, skipped: 0 };

    // SENT/QUEUED/FAILED events have no employee_id: always resolve the person through campaign_recipients.
    // Both the campaign and the event are tenant-scoped, so a wrong id can never cross organizations.
    const rows = await this.database.client
      .select({
        eventId: campaignEvents.id,
        recipientId: campaignRecipients.id,
        employeeId: campaignRecipients.employeeId,
        campaignId: campaigns.id,
        eventType: campaignEvents.eventType,
        occurredAt: campaignEvents.occurredAt,
        metadata: campaignEvents.metadata,
        scenarioId: campaigns.scenarioId,
        difficulty: scenarioVersions.difficulty,
        landingPageTemplateId: campaigns.landingPageTemplateId,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(campaignEvents, eq(campaignEvents.campaignRecipientId, campaignRecipients.id))
      .leftJoin(scenarioVersions, eq(scenarioVersions.id, campaigns.scenarioVersionId))
      .where(
        and(
          eq(campaigns.organizationId, organizationId),
          eq(campaignEvents.organizationId, organizationId),
          inArray(campaignRecipients.employeeId, employeeIds),
          gte(campaignEvents.occurredAt, period.from),
          lte(campaignEvents.occurredAt, period.to),
        ),
      );

    const raw: RawSimulationEvent[] = rows.map((row) => ({
      eventId: row.eventId,
      organizationId,
      employeeId: row.employeeId,
      recipientId: row.recipientId,
      campaignId: row.campaignId,
      eventType: row.eventType,
      occurredAt: row.occurredAt,
      scenarioId: row.scenarioId,
      scenarioDifficulty: row.difficulty,
      hasLandingPage: Boolean(row.landingPageTemplateId),
      channel: 'EMAIL',
      metadata: row.metadata,
    }));

    const { signals, skipped } = normalizeSimulationEvents(raw, CURRENT_MODEL);
    for (const signal of signals) {
      const list = byEmployee.get(signal.employeeId);
      if (list) list.push(signal);
      else byEmployee.set(signal.employeeId, [signal]);
    }
    return { byEmployee, skipped };
  }
}
