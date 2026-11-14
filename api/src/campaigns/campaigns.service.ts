import { ConflictException, HttpStatus, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, count, countDistinct, desc, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  emailTemplates,
  employees,
  organizations,
  pageTemplates,
  scenarios,
  scenarioVersions,
  learningSessions,
  riskInterventions,
} from '../db/schema';
import { EmployeesService } from '../employees/employees.service';
import { generateSecureToken, hashToken } from '../common/tokens';
import { AppException } from '../common/app-exception';
import { CreateCampaignDto } from './dto';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys, truncate } from '../notifications/notification-rules';
import { GamificationQueueService } from '../gamification/gamification-queue.service';
import { RiskQueueService } from '../risk/risk-queue.service';
import { CacheService } from '../common/cache.service';
import { TrainingService } from '../training/training.service';
import { compileEmailHtml } from '../common/template-compiler/email-compiler';
import { plainTextForTemplate } from '../common/template-compiler/plain-text';
import { EmailTemplateSnapshot, LandingTemplateSnapshot } from './template-snapshot';
import { campaignReportDueAt } from '../reports/campaign-report-timing';
import { sanitizePrivacySettings } from '../common/privacy-settings';
import { sanitizeEmailList } from '../common/email-list';
import { resolveCampaignEmail, type ResolvedCampaignEmail } from './resolve-email';
import { EntitlementsService } from '../commercial/entitlements.service';
import { campaignRecipientLimit } from '../commercial/entitlements';

export type { ResolvedCampaignEmail } from './resolve-email';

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
  private readonly logger = new Logger(CampaignsService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly employeesService: EmployeesService,
    private readonly notifications: NotificationsService,
    private readonly riskQueue: RiskQueueService,
    private readonly cache: CacheService,
    private readonly gamificationQueue: GamificationQueueService,
    private readonly trainingService: TrainingService,
    private readonly entitlements: EntitlementsService,
  ) {}

  /**
   * Validates a campaign's setup and resolves everything that gets stored: the scenario version, the frozen template
   * snapshots, the resolved recipients and the initial status. Shared by create() and update(), so editing a draft is
   * held to exactly the rules creating one is — no second, laxer path.
   */
  private async prepare(organizationId: string, input: CreateCampaignDto) {
    // Option A (fully custom) supplies its own email template instead of a scenario; Option B
    // (library) supplies a scenario. At least one must resolve the email content, or launch()
    // would have nothing to send.
    if (!input.scenarioId && !input.emailTemplateId) {
      throw new AppException('EMAIL_CONTENT_REQUIRED', "Sélectionnez un scénario de la bibliothèque ou un modèle d'e-mail personnalisé.");
    }

    // The immutability snapshot: a campaign locks in whichever version of the scenario is
    // published *right now*, at creation time — never re-resolved later. Editing or even
    // archiving the scenario afterwards can then never change what this campaign sends or shows,
    // because launch() and the public reveal page both read scenarioVersionId, not scenarioId.
    let scenarioVersionId: string | undefined;
    // The scenario's own coupled landing page (set at scenario-authoring time in /admin/scenarios or
    // /scenarios) — used only as a fallback below, when this campaign doesn't explicitly pick its own.
    let scenarioLandingPageTemplateId: string | null = null;
    if (input.scenarioId) {
      const [scenario] = await this.database.client
        .select({ id: scenarios.id, organizationId: scenarios.organizationId, status: scenarios.status, publishedVersionId: scenarios.publishedVersionId })
        .from(scenarios)
        .where(eq(scenarios.id, input.scenarioId));

      if (!scenario || (scenario.organizationId !== null && scenario.organizationId !== organizationId)) {
        throw new NotFoundException('Scénario introuvable.');
      }
      if (scenario.status !== 'PUBLISHED' || !scenario.publishedVersionId) {
        throw new AppException('SCENARIO_NOT_PUBLISHED', "Ce scénario n'est pas (ou plus) publié et ne peut pas être utilisé pour une nouvelle campagne.");
      }
      scenarioVersionId = scenario.publishedVersionId;
      const [version] = await this.database.client
        .select({ landingPageTemplateId: scenarioVersions.landingPageTemplateId })
        .from(scenarioVersions)
        .where(eq(scenarioVersions.id, scenarioVersionId));
      scenarioLandingPageTemplateId = version?.landingPageTemplateId ?? null;
    }

    // The attached course must be one this organization can see AND that is published: a draft has no playable content, and an
    // identifier from another organization must never be accepted.
    if (input.trainingId) await this.trainingService.assertSelectable(organizationId, input.trainingId);

    const recipients = await this.resolveRecipients(organizationId, input.employeeIds, input.groupIds);
    if (recipients.length === 0) {
      throw new AppException(
        'NO_RECIPIENTS',
        "Sélectionnez au moins un employé ou un groupe pour cette campagne.",
      );
    }

    // During the trial a campaign has at most 50 recipients (founder decision): said now, when the people are chosen, never at the moment of sending.
    const limit = campaignRecipientLimit((await this.entitlements.resolve(organizationId)).phase);
    if (limit !== null && recipients.length > limit) {
      throw new AppException('TRIAL_RECIPIENT_LIMIT', `Pendant l’essai, une campagne compte ${limit} destinataires au plus (vous en avez choisi ${recipients.length}). Choisissez un groupe plus petit, ou une offre pour lever cette limite.`, HttpStatus.CONFLICT, { limit, requested: recipients.length });
    }

    // The same immutability guarantee as scenarioVersionId above, extended to custom (Option A)
    // templates: whatever the template contains RIGHT NOW, at creation time, is frozen into the
    // campaign row. prepareDelivery() (launch, possibly much later for a scheduled campaign) and
    // the landing-page reveal (possibly weeks after send) both read this snapshot, never the live
    // row — see the column comment in db/schema.ts.
    let emailTemplateSnapshot: EmailTemplateSnapshot | undefined;
    if (input.emailTemplateId) {
      const template = await this.assertTemplateAccessible(emailTemplates, organizationId, input.emailTemplateId, 'Template d’e-mail introuvable.');
      emailTemplateSnapshot = {
        templateId: template.id,
        name: template.name,
        subject: template.subject,
        contentType: template.contentType,
        body: template.body,
        ...(plainTextForTemplate(template) ? { text: plainTextForTemplate(template) } : {}),
        capturedAt: new Date().toISOString(),
      };
    }
    // An explicit choice on this campaign always wins; otherwise inherit whichever landing page the
    // scenario itself is coupled to (set in /admin/scenarios or /scenarios) — so picking a scenario
    // with a paired landing page is enough on its own, with no second manual step required.
    const landingPageTemplateId = input.landingPageTemplateId ?? scenarioLandingPageTemplateId ?? undefined;
    let landingPageTemplateSnapshot: LandingTemplateSnapshot | undefined;
    if (landingPageTemplateId) {
      const template = await this.assertTemplateAccessible(pageTemplates, organizationId, landingPageTemplateId, 'Template de page introuvable.');
      // A two-page journey: the second page is frozen with the first, so what a visitor sees on both stays exactly what existed when the
      // campaign was created, whatever the admin links or edits afterwards.
      const [second] = template.nextPageTemplateId ? await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, template.nextPageTemplateId)) : [];
      landingPageTemplateSnapshot = {
        templateId: template.id,
        name: template.name,
        contentType: template.contentType,
        body: template.body,
        capturedAt: new Date().toISOString(),
        ...(second ? { next: { templateId: second.id, name: second.name, contentType: second.contentType, body: second.body } } : {}),
      };
    }

    const scheduledAt = input.scheduledAt ? new Date(input.scheduledAt) : null;
    const status: CampaignStatus = scheduledAt && scheduledAt > new Date() ? 'SCHEDULED' : 'DRAFT';

    return {
      recipients,
      status,
      // Every column the setup decides, in one place: create() inserts it, update() overwrites it.
      fields: {
        name: input.name,
        // The field is no longer asked in the UI (it never drove sending, delivery or reports): the column keeps its default.
        ...(input.objective ? { objective: input.objective } : {}),
        scenarioId: input.scenarioId ?? null,
        scenarioVersionId: scenarioVersionId ?? null,
        trainingId: input.trainingId ?? null,
        emailTemplateId: input.emailTemplateId ?? null,
        landingPageTemplateId: landingPageTemplateId ?? null,
        emailTemplateSnapshot: emailTemplateSnapshot ?? null,
        landingPageTemplateSnapshot: landingPageTemplateSnapshot ?? null,
        status,
        scheduledAt,
        // Sanitized the same way as the organization-wide ReportSettings.recipients (common/email-list.ts):
        // validated, deduplicated, capped — never trust that class-validator's @IsEmail alone was enough.
        sendReportEmail: input.sendReportEmail ?? false,
        reportRecipients: input.sendReportEmail ? sanitizeEmailList(input.reportRecipients) : [],
      },
    };
  }

  async create(organizationId: string, createdBy: string, input: CreateCampaignDto) {
    const { recipients, fields } = await this.prepare(organizationId, input);

    const [campaign] = await this.database.client
      .insert(campaigns)
      .values({ organizationId, createdBy, ...fields })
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

  /**
   * Edits a DRAFT campaign in place: the payload is the full setup (same shape and same validation as creation), so what is
   * not sent is cleared rather than kept. Only a draft can change — once a campaign is scheduled, sending or finished, its
   * template snapshots and recipients are what the results are measured against. The status check is part of the UPDATE
   * itself, so a launch racing this edit can never be overwritten.
   */
  async update(organizationId: string, id: string, input: CreateCampaignDto) {
    const existing = await this.findOrThrow(organizationId, id);
    if (existing.status !== 'DRAFT') {
      throw new ConflictException('Seule une campagne en brouillon peut être modifiée.');
    }
    const { recipients, fields } = await this.prepare(organizationId, input);

    const updated = await this.database.client.transaction(async (tx) => {
      const [row] = await tx
        .update(campaigns)
        .set({ ...fields, updatedAt: new Date() })
        .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'DRAFT')))
        .returning();
      if (!row) return null;
      await tx.delete(campaignRecipients).where(eq(campaignRecipients.campaignId, id));
      await tx.insert(campaignRecipients).values(
        recipients.map((employee) => ({ campaignId: id, employeeId: employee.id, trackingTokenHash: hashToken(generateSecureToken()) })),
      );
      return row;
    });
    if (!updated) throw new ConflictException('Cette campagne n’est plus un brouillon : elle ne peut plus être modifiée.');

    return { ...updated, recipientCount: recipients.length };
  }

  /** "Relaunch a variant" — a fresh DRAFT with the same setup as an existing campaign (scenario
   * or custom template, attached course, landing page, and report-email preferences), re-sent to
   * exactly who the original campaign actually reached, not whatever a group happens to contain
   * today: campaigns never store the groupIds they were created from (only the resolved
   * employeeIds, in campaign_recipients), so duplicating by employeeIds is both the only option
   * and the more faithful one — it reproduces the audience that was actually targeted, including
   * anyone since removed from the group that first brought them in. Goes through create() like
   * any other new campaign, so it gets its own fresh immutable template snapshot (reflecting
   * whatever that template contains right now) and re-validates the scenario is still published —
   * a duplicate of a since-unpublished scenario fails the same way creating a new campaign with it
   * would, which is correct: there is nothing left to send. */
  async duplicate(organizationId: string, id: string, createdBy: string) {
    const original = await this.findOrThrow(organizationId, id);

    const recipientRows = await this.database.client
      .select({ employeeId: campaignRecipients.employeeId })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, original.id));

    return this.create(organizationId, createdBy, {
      name: `${original.name} (copie)`,
      // `campaigns.objective` is a plain varchar (not a DB enum — see its schema comment on why),
      // but every row was itself written through this same DTO's validation, so the cast only
      // restates a guarantee that already held.
      objective: original.objective as CreateCampaignDto['objective'],
      scenarioId: original.scenarioId ?? undefined,
      trainingId: original.trainingId ?? undefined,
      emailTemplateId: original.emailTemplateId ?? undefined,
      landingPageTemplateId: original.landingPageTemplateId ?? undefined,
      employeeIds: recipientRows.map((r) => r.employeeId),
      sendReportEmail: original.sendReportEmail,
      reportRecipients: (original.reportRecipients as string[] | null) ?? [],
    });
  }

  async list(organizationId: string) {
    const rows = await this.database.client
      .select()
      .from(campaigns)
      .where(eq(campaigns.organizationId, organizationId))
      .orderBy(desc(campaigns.createdAt));

    return this.attachMetrics(organizationId, rows);
  }

  async get(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    const [withMetrics] = await this.attachMetrics(organizationId, [campaign]);
    return withMetrics;
  }

  /** What the edit form needs to prefill a DRAFT: the setup as stored (names of the chosen content, resolved recipients). */
  async getEditSetup(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    if (campaign.status !== 'DRAFT') {
      throw new ConflictException('Seule une campagne en brouillon peut être modifiée.');
    }
    const nameOf = async (table: typeof scenarios | typeof emailTemplates | typeof pageTemplates, rowId: string | null) => {
      if (!rowId) return null;
      const [row] = await this.database.client.select({ name: table.name }).from(table).where(eq(table.id, rowId));
      return row?.name ?? null;
    };
    const recipientRows = await this.database.client
      .select({ employeeId: campaignRecipients.employeeId })
      .from(campaignRecipients)
      .where(eq(campaignRecipients.campaignId, campaign.id));
    return {
      id: campaign.id,
      name: campaign.name,
      scenarioId: campaign.scenarioId,
      scenarioName: await nameOf(scenarios, campaign.scenarioId),
      emailTemplateId: campaign.emailTemplateId,
      emailTemplateName: await nameOf(emailTemplates, campaign.emailTemplateId),
      landingPageTemplateId: campaign.landingPageTemplateId,
      landingPageTemplateName: await nameOf(pageTemplates, campaign.landingPageTemplateId),
      trainingId: campaign.trainingId,
      employeeIds: recipientRows.map((r) => r.employeeId),
      sendReportEmail: campaign.sendReportEmail,
      reportRecipients: (campaign.reportRecipients as string[] | null) ?? [],
    };
  }

  async launch(organizationId: string, id: string) {
    // Atomic claim: the status check and the transition out of it happen in one statement, so two
    // overlapping callers (a double-click, or this same campaign also being due on the scheduled-
    // campaign cron) can never both pass the check and both send — only the request whose UPDATE
    // actually matches a row (still DRAFT/SCHEDULED at that instant) proceeds; the other gets 0 rows
    // back and reports the conflict below instead of duplicating delivery.
    const [claimed] = await this.database.client
      .update(campaigns)
      .set({ status: 'QUEUED', startedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId), inArray(campaigns.status, ['DRAFT', 'SCHEDULED'])))
      .returning();

    if (!claimed) {
      // Distinguishes "doesn't exist / belongs to another org" (404, via findOrThrow) from
      // "exists but is no longer launchable" (409) without revealing which case to a cross-tenant caller.
      const campaign = await this.findOrThrow(organizationId, id);
      throw new ConflictException(`Impossible de lancer une campagne au statut ${campaign.status}.`);
    }

    return this.prepareDelivery(organizationId, claimed);
  }

  /** Used by the scheduled-campaign cron, which claims its own due campaigns in one atomic
   * bulk UPDATE before calling this — see CampaignSchedulerService. */
  async launchClaimed(organizationId: string, claimed: typeof campaigns.$inferSelect) {
    return this.prepareDelivery(organizationId, claimed);
  }

  private async prepareDelivery(organizationId: string, campaign: typeof campaigns.$inferSelect) {
    if (!campaign.scenarioId && !campaign.emailTemplateId) {
      throw new AppException('EMAIL_CONTENT_REQUIRED', "Cette campagne ne possède ni scénario ni modèle d'e-mail.");
    }

    // A fully custom campaign (Option A) has no scenario at all — its email template is the
    // only source of content. Otherwise the scenario supplies the default email content, which
    // an email template (when also set) overrides; the scenario still supplies the pedagogical
    // category/red flags shown on the post-click reveal page either way.
    //
    // Content is read from scenarioVersionId — the immutable snapshot taken at create() — never
    // by re-reading the live scenarios row. This is what makes a scenario safe to edit or archive
    // after a campaign referencing it already exists: this campaign keeps sending exactly what it
    // was configured with, regardless of what happens to the scenario afterwards.
    let scenarioVersion: typeof scenarioVersions.$inferSelect | null = null;
    if (campaign.scenarioId) {
      if (!campaign.scenarioVersionId) {
        throw new AppException('SCENARIO_VERSION_MISSING', "Cette campagne n'a pas de version de scénario associée.");
      }
      [scenarioVersion = null] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, campaign.scenarioVersionId));
      if (!scenarioVersion) {
        throw new AppException('SCENARIO_REQUIRED', 'Le scénario associé est introuvable.');
      }
    }
    // An e-mail template, when the campaign has one, overrides the scenario's content — from the frozen snapshot, and only a campaign
    // created before snapshots existed still reads the live row. The same rule is shared with the page that replays the message to
    // the person afterwards (resolve-email.ts), so the two can never disagree.
    const snapshot = campaign.emailTemplateId ? (campaign.emailTemplateSnapshot as EmailTemplateSnapshot | null) : null;
    let liveTemplate: typeof emailTemplates.$inferSelect | null = null;
    if (campaign.emailTemplateId && !snapshot) {
      [liveTemplate = null] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, campaign.emailTemplateId));
    }
    let email: ResolvedCampaignEmail | null = resolveCampaignEmail({ scenarioVersion, snapshot, liveTemplate });
    if (!email) {
      throw new AppException('EMAIL_CONTENT_REQUIRED', "Impossible de résoudre le contenu de l'e-mail pour cette campagne.");
    }

    // The one canonical compile step (CSS inlining for HTML e-mails) — the exact same function a
    // preview call goes through, run once per campaign here rather than once per recipient in the
    // delivery worker (recipient-level personalization is a cheap {{variable}} substitution on top
    // of this, see CampaignQueueService). A no-op for content with no <style> block (scenario
    // bodies, PLAINTEXT), so applying it uniformly costs nothing for those.
    if (email.contentType === 'HTML') {
      email = { ...email, bodyHtml: compileEmailHtml(email.bodyHtml) };
    }

    const [organization] = await this.database.client.select({ name: organizations.name }).from(organizations).where(eq(organizations.id, organizationId));

    const rows = await this.database.client
      .select({ recipient: campaignRecipients, employee: employees })
      .from(campaignRecipients)
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .where(eq(campaignRecipients.campaignId, campaign.id));

    // Recipients are frozen at create(), but a scheduled campaign can launch days later: someone
    // deactivated (or a leaver disabled in Entra) or deleted in between must not be sent anything.
    // They are dropped from the campaign rather than left PENDING, so they don't skew its rates.
    const dropped = rows.filter((row) => row.employee.status !== 'ACTIVE' || row.employee.deletedAt !== null);
    if (dropped.length > 0) {
      await this.database.client
        .delete(campaignRecipients)
        .where(and(eq(campaignRecipients.campaignId, campaign.id), inArray(campaignRecipients.id, dropped.map((row) => row.recipient.id))));
    }
    const sendable = rows.filter((row) => !dropped.includes(row));

    if (sendable.length === 0) {
      throw new AppException('NO_RECIPIENTS', 'Cette campagne ne comporte aucun destinataire.');
    }

    // Fresh raw tokens are minted here, at send time, and never persisted —
    // only their hash is stored, so a link can't be reconstructed from the DB.
    const recipientsWithTokens = [];
    for (const row of sendable) {
      const rawToken = generateSecureToken();
      await this.database.client
        .update(campaignRecipients)
        .set({ trackingTokenHash: hashToken(rawToken) })
        .where(eq(campaignRecipients.id, row.recipient.id));
      recipientsWithTokens.push({
        recipientId: row.recipient.id,
        email: row.employee.email,
        firstName: row.employee.firstName,
        lastName: row.employee.lastName,
        rawToken,
      });
    }

    return {
      campaign,
      email,
      landingPageTemplateId: campaign.landingPageTemplateId,
      companyName: organization?.name ?? '',
      recipients: recipientsWithTokens,
    };
  }

  // organizationId is redundant today — the worker only ever calls these with a job.campaignId it
  // already resolved from that same organizationId (see CampaignQueueService) — but scoping the
  // WHERE clause by it anyway costs nothing and means these can never become a cross-tenant write
  // primitive if a future caller ever builds a job from less-trusted input.
  async markRunning(organizationId: string, id: string) {
    await this.database.client
      .update(campaigns)
      .set({ status: 'RUNNING', updatedAt: new Date() })
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)));
  }

  async markCompleted(organizationId: string, id: string) {
    const completedAt = new Date();
    const [organization] = await this.database.client.select({ privacySettings: organizations.privacySettings }).from(organizations).where(eq(organizations.id, organizationId));
    const { observationDays } = sanitizePrivacySettings(organization?.privacySettings);
    await this.database.client
      .update(campaigns)
      // The report e-mail is only scheduled here: it goes out once the observation window is over (CampaignReportSchedulerService).
      .set({ status: 'COMPLETED', completedAt, updatedAt: completedAt, observationDays, reportEmailDueAt: campaignReportDueAt(completedAt, observationDays), reportEmailSentAt: null })
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)));

    // A finished campaign is the main source of new behavioural data: refresh the risk scores (async, debounced).
    this.riskQueue.requestRecalculation(organizationId, 'CAMPAIGN_COMPLETED');
    // A finished campaign turns "no interaction" into a rewardable success: derive it (async, debounced, idempotent).
    this.gamificationQueue.requestReconcile(organizationId);
    // No report e-mail now: "completed" means "all e-mails SENT" — nobody has had time to react, so it would say "0 % of
    // clicks". It is sent at reportEmailDueAt, after the observation window (see reports/campaign-report-timing.ts).
    // No notification here: "completed" only means every e-mail was SENT, nobody has had time to react. The person is told when the report is
    // final (CampaignReportMailerService.announceReportReady, once the observation window is over), with its figures.
  }

  async markFailed(organizationId: string, id: string, reason: string) {
    const [campaign] = await this.database.client
      .update(campaigns)
      .set({ status: 'FAILED', failureReason: reason, completedAt: new Date(), updatedAt: new Date() })
      .where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)))
      .returning({ name: campaigns.name, createdBy: campaigns.createdBy });
    if (!campaign) return;
    // A campaign that stopped is the one thing nobody notices by looking at a list: whoever can launch campaigns is told, and its creator.
    try {
      await this.notifications.notifyUsersWithPermission(organizationId, 'campaigns.launch', {
        type: 'CAMPAIGN_FAILED',
        title: `La campagne « ${campaign.name} » s’est arrêtée`,
        body: `L’envoi a échoué : ${truncate(reason, 160)}`,
        link: `/campaigns/${id}`,
        groupKey: groupKeys.campaignFailed(id),
      }, { alsoUserIds: campaign.createdBy ? [campaign.createdBy] : [] });
    } catch (error) {
      this.logger.warn(`campaign failure notification not sent (org=${organizationId}, campaign=${id}): ${(error as Error).message}`);
    }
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

  /** Campaigns that are sending right now cannot be deleted: pause or cancel them first. */
  static readonly UNDELETABLE_STATUSES = ['RUNNING', 'QUEUED'];

  /**
   * Permanently deletes a campaign of the organisation with everything that hangs off it: recipients, tracking events,
   * post-phishing learning sessions/events (all ON DELETE CASCADE). The Human Risk interventions mirrored from those
   * learning sessions have no foreign key, so they are removed here, then the risk scores are recalculated asynchronously
   * because the behaviour they were built from is gone. Training assignments are kept (their campaign link is nulled).
   */
  async delete(organizationId: string, id: string) {
    const campaign = await this.findOrThrow(organizationId, id);
    if (CampaignsService.UNDELETABLE_STATUSES.includes(campaign.status)) {
      throw new ConflictException('Cette campagne est en cours d’envoi : mettez-la en pause ou annulez-la avant de la supprimer.');
    }

    const [recipients] = await this.database.client.select({ n: count() }).from(campaignRecipients).where(eq(campaignRecipients.campaignId, id));
    const [events] = await this.database.client.select({ n: count() }).from(campaignEvents).where(eq(campaignEvents.campaignId, id));

    await this.database.client.transaction(async (tx) => {
      const sessions = await tx.select({ id: learningSessions.id }).from(learningSessions).where(and(eq(learningSessions.campaignId, id), eq(learningSessions.organizationId, organizationId)));
      if (sessions.length > 0) {
        await tx.delete(riskInterventions).where(and(eq(riskInterventions.organizationId, organizationId), eq(riskInterventions.source, 'LEARNING_SESSION'), inArray(riskInterventions.sourceId, sessions.map((s) => s.id))));
      }
      await tx.delete(campaigns).where(and(eq(campaigns.id, id), eq(campaigns.organizationId, organizationId)));
    });

    await this.cache.invalidateDashboard(organizationId);
    const recipientCount = Number(recipients?.n ?? 0);
    const eventCount = Number(events?.n ?? 0);
    // Only behaviour that was really recorded changes the scores.
    if (eventCount > 0) this.riskQueue.requestRecalculation(organizationId, 'MANUAL');
    return { id, name: campaign.name, status: campaign.status, recipients: recipientCount, events: eventCount, deleted: true as const };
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

  /** Both page_templates and email_templates share the same "system (org_id null) or own org"
   * visibility rule. Returns the full row (not just a validity check) so the caller can freeze it
   * into an immutable campaign snapshot — see the emailTemplateSnapshot/landingPageTemplateSnapshot
   * comment in db/schema.ts. */
  private async assertTemplateAccessible<T extends typeof emailTemplates | typeof pageTemplates>(
    table: T,
    organizationId: string,
    id: string,
    notFoundMessage: string,
  ): Promise<T['$inferSelect']> {
    const [row] = await this.database.client
      .select()
      .from(table as typeof emailTemplates)
      .where(eq(table.id, id));
    if (!row || (row.organizationId !== null && row.organizationId !== organizationId)) {
      throw new NotFoundException(notFoundMessage);
    }
    if (!row.isActive) {
      throw new AppException('TEMPLATE_INACTIVE', 'Ce template est en brouillon et ne peut pas être utilisé dans une campagne.');
    }
    return row as T['$inferSelect'];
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
        // People, not raw events: someone who clicks twice is still one person who clicked.
        // Counting rows here made rates exceed 100 % (200 % clicked, 500 % compromised).
        total: countDistinct(campaignEvents.campaignRecipientId),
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
          submitted: bucket.FORM_SUBMITTED ?? 0,
          reported: bucket.REPORTED ?? 0,
        },
      };
    });
  }
}
