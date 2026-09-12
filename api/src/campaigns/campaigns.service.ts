import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, employees, scenarios } from '../db/schema';
import { EmployeesService } from '../employees/employees.service';
import { generateSecureToken, hashToken } from '../common/tokens';
import { AppException } from '../common/app-exception';
import { CreateCampaignDto } from './dto';

export type CampaignStatus =
  | 'DRAFT'
  | 'SCHEDULED'
  | 'QUEUED'
  | 'RUNNING'
  | 'PAUSED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED';

@Injectable()
export class CampaignsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly employeesService: EmployeesService,
  ) {}

  async create(organizationId: string, createdBy: string, input: CreateCampaignDto) {
    const [scenario] = await this.database.client
      .select({ id: scenarios.id, organizationId: scenarios.organizationId })
      .from(scenarios)
      .where(eq(scenarios.id, input.scenarioId));

    if (!scenario || (scenario.organizationId !== null && scenario.organizationId !== organizationId)) {
      throw new NotFoundException('Scénario introuvable.');
    }

    const recipients = await this.resolveRecipients(organizationId, input.employeeIds, input.groupIds);
    if (recipients.length === 0) {
      throw new AppException(
        'NO_RECIPIENTS',
        "Sélectionnez au moins un employé ou un groupe pour cette campagne.",
      );
    }

    const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
    const status: CampaignStatus = scheduledAt && scheduledAt > new Date() ? 'SCHEDULED' : 'DRAFT';

    const [campaign] = await this.database.client
      .insert(campaigns)
      .values({
        organizationId,
        name: input.name,
        objective: input.objective,
        scenarioId: input.scenarioId,
        trainingId: input.trainingId,
        status,
        scheduledAt,
        createdBy,
      })
      .returning();

    await this.database.client.insert(campaignRecipients).values(
      recipients.map((employee) => ({
        campaignId: campaign.id,
        employeeId: employee.id,
        trackingTokenHash: hashToken(generateSecureToken()),
      })),
    );

    return { ...campaign, recipientCount: recipients.length };
  }

  async list(organizationId: string) {
    const rows = await this.database.client
      .select()
      .from(campaigns)
      .where(eq(campaigns.organizationId, organizationId))
      .orderBy(campaigns.createdAt);

    return this.attachMetrics(organizationId, rows);
  }

  async get(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    const [withMetrics] = await this.attachMetrics(organizationId, [campaign]);
    return withMetrics;
  }

  async report(organizationId: string, id: string) {
    await this.findOrThrow(organizationId, id);

    const recipients = await this.database.client
      .select({
        id: campaignRecipients.id,
        status: campaignRecipients.status,
        sentAt: campaignRecipients.sentAt,
        deliveredAt: campaignRecipients.deliveredAt,
        employeeId: campaignRecipients.employeeId,
        employeeEmail: employees.email,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
      })
      .from(campaignRecipients)
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .where(eq(campaignRecipients.campaignId, id));

    const statusCounts = recipients.reduce<Record<string, number>>((acc, r) => {
      acc[r.status] = (acc[r.status] ?? 0) + 1;
      return acc;
    }, {});

    return { recipientCount: recipients.length, statusCounts, recipients };
  }

  async launch(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);

    if (!['DRAFT', 'SCHEDULED'].includes(campaign.status)) {
      throw new ConflictException(`Impossible de lancer une campagne au statut ${campaign.status}.`);
    }
    if (!campaign.scenarioId) {
      throw new AppException('SCENARIO_REQUIRED', 'Cette campagne ne possède pas de scénario.');
    }

    const [scenario] = await this.database.client.select().from(scenarios).where(eq(scenarios.id, campaign.scenarioId));
    if (!scenario) {
      throw new AppException('SCENARIO_REQUIRED', 'Le scénario associé est introuvable.');
    }

    const rows = await this.database.client
      .select({ recipient: campaignRecipients, employee: employees })
      .from(campaignRecipients)
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .where(eq(campaignRecipients.campaignId, id));

    if (rows.length === 0) {
      throw new AppException('NO_RECIPIENTS', 'Cette campagne ne comporte aucun destinataire.');
    }

    // Fresh raw tokens are minted here, at send time, and never persisted —
    // only their hash is stored, so a link can't be reconstructed from the DB.
    const recipientsWithTokens = [];
    for (const row of rows) {
      const rawToken = generateSecureToken();
      await this.database.client
        .update(campaignRecipients)
        .set({ trackingTokenHash: hashToken(rawToken) })
        .where(eq(campaignRecipients.id, row.recipient.id));
      recipientsWithTokens.push({
        recipientId: row.recipient.id,
        email: row.employee.email,
        firstName: row.employee.firstName,
        rawToken,
      });
    }

    await this.database.client
      .update(campaigns)
      .set({ status: 'QUEUED', startedAt: new Date(), updatedAt: new Date() })
      .where(eq(campaigns.id, id));

    return {
      campaign: { ...campaign, status: 'QUEUED' as CampaignStatus },
      scenario,
      recipients: recipientsWithTokens,
    };
  }

  async markRunning(id: string) {
    await this.database.client.update(campaigns).set({ status: 'RUNNING', updatedAt: new Date() }).where(eq(campaigns.id, id));
  }

  async markCompleted(id: string) {
    await this.database.client
      .update(campaigns)
      .set({ status: 'COMPLETED', completedAt: new Date(), updatedAt: new Date() })
      .where(eq(campaigns.id, id));
  }

  async pause(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    if (campaign.status !== 'RUNNING') {
      throw new ConflictException('Seule une campagne en cours peut être mise en pause.');
    }
    const [updated] = await this.database.client
      .update(campaigns)
      .set({ status: 'PAUSED', updatedAt: new Date() })
      .where(eq(campaigns.id, id))
      .returning();
    return updated;
  }

  async resume(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    if (campaign.status !== 'PAUSED') {
      throw new ConflictException('Seule une campagne en pause peut être relancée.');
    }
    const [updated] = await this.database.client
      .update(campaigns)
      .set({ status: 'RUNNING', updatedAt: new Date() })
      .where(eq(campaigns.id, id))
      .returning();
    return updated;
  }

  async cancel(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    if (['COMPLETED', 'CANCELLED'].includes(campaign.status)) {
      throw new ConflictException(`Impossible d'annuler une campagne au statut ${campaign.status}.`);
    }
    const [updated] = await this.database.client
      .update(campaigns)
      .set({ status: 'CANCELLED', updatedAt: new Date() })
      .where(eq(campaigns.id, id))
      .returning();
    return updated;
  }

  private async findOrThrow(organizationId: string, id: string) {
    const [campaign] = await this.database.client
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)));

    if (!campaign) {
      throw new NotFoundException('Campagne introuvable.');
    }
    return campaign;
  }

  private async resolveRecipients(organizationId: string, employeeIds?: string[], groupIds?: string[]) {
    const [byId, byGroup] = await Promise.all([
      this.employeesService.listActiveByIds(organizationId, employeeIds ?? []),
      this.employeesService.listActiveByGroups(organizationId, groupIds ?? []),
    ]);
    const byIdMap = new Map([...byId, ...byGroup].map((employee) => [employee.id, employee]));
    return Array.from(byIdMap.values());
  }

  private async attachMetrics(organizationId: string, rows: (typeof campaigns.$inferSelect)[]) {
    if (rows.length === 0) return [];
    const campaignIds = rows.map((row) => row.id);

    const recipientRows = await this.database.client
      .select({ campaignId: campaignRecipients.campaignId, total: count() })
      .from(campaignRecipients)
      .where(inArray(campaignRecipients.campaignId, campaignIds))
      .groupBy(campaignRecipients.campaignId);
    const recipientCounts = new Map(recipientRows.map((row) => [row.campaignId, Number(row.total)]));

    const eventRows = await this.database.client
      .select({
        campaignId: campaignEvents.campaignId,
        eventType: campaignEvents.eventType,
        total: count(),
      })
      .from(campaignEvents)
      .where(and(inArray(campaignEvents.campaignId, campaignIds), eq(campaignEvents.organizationId, organizationId)))
      .groupBy(campaignEvents.campaignId, campaignEvents.eventType);

    const metricsByCampaign = new Map<string, Record<string, number>>();
    for (const row of eventRows) {
      const bucket = metricsByCampaign.get(row.campaignId) ?? {};
      bucket[row.eventType] = Number(row.total);
      metricsByCampaign.set(row.campaignId, bucket);
    }

    return rows.map((row) => {
      const bucket = metricsByCampaign.get(row.id) ?? {};
      return {
        ...row,
        recipientCount: recipientCounts.get(row.id) ?? 0,
        metrics: {
          sent: bucket.SENT ?? 0,
          delivered: bucket.DELIVERED ?? 0,
          opened: bucket.OPENED ?? 0,
          clicked: bucket.CLICKED ?? 0,
          reported: bucket.REPORTED ?? 0,
        },
      };
    });
  }
}
