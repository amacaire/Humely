import { landingJourneyScript } from './landing-journey-asset';
import { journeyScriptTag } from './landing-journey';
import { GoneException, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  employees,
  learningSessions,
  organizations,
  pageTemplates,
  scenarioVersions,
  trainingAssignments,
  trainingModules,
} from '../db/schema';
import { hashToken } from '../common/tokens';
import { TrainingService } from '../training/training.service';
import { ensureSubmittable, escapeHtml, neuterFormActions } from '../common/html-sanitizer';
import { formatCampaignDate, renderTemplate } from '../common/template-renderer';
import { wrapLandingDocument } from '../library/landing-css';
import { RiskQueueService } from '../risk/risk-queue.service';
import { GamificationService } from '../gamification/gamification.service';
import { PasswordHealthService } from '../password-health/password-health.service';
import { landingStrengthScript } from './landing-strength-asset';
import { LandingTemplateSnapshot } from './template-snapshot';
import { classifyInteraction, minHumanClickSeconds, type InteractionKind } from './interaction-filter';
import { observationDaysOf } from '../reports/campaign-report-timing';
import { EntitlementsService } from '../commercial/entitlements.service';
import { RECIPIENT_STATUS_RANK as STATUS_RANK, statusesBelow } from './delivery-state';

/** What the HTTP request tells about who followed the link (see interaction-filter.ts). */
export type RequestContext = { method?: string; userAgent?: string | null };


@Injectable()
export class TrackingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainingService: TrainingService,
    private readonly riskQueue: RiskQueueService,
    private readonly gamification: GamificationService,
    private readonly passwordHealth: PasswordHealthService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private async resolve(rawToken: string) {
    const tokenHash = hashToken(rawToken);
    // Joins the immutable scenario_versions snapshot (via campaigns.scenarioVersionId), not the
    // live scenarios row — a recipient can click days or weeks after send, long after an admin
    // may have edited or archived the scenario; the red flags shown here must stay exactly what
    // was true when this specific email was actually sent, matching launch()'s own resolution.
    const [row] = await this.database.client
      .select({
        recipient: campaignRecipients,
        campaign: campaigns,
        employee: employees,
        organization: organizations,
        scenario: scenarioVersions,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .innerJoin(organizations, eq(organizations.id, campaigns.organizationId))
      .leftJoin(scenarioVersions, eq(scenarioVersions.id, campaigns.scenarioVersionId))
      .where(eq(campaignRecipients.trackingTokenHash, tokenHash));

    if (!row) {
      throw new GoneException('Ce lien de simulation n’est plus valide.');
    }
    return row;
  }

  private async bumpStatus(recipientId: string, currentStatus: string, nextStatus: keyof typeof STATUS_RANK) {
    if (STATUS_RANK[nextStatus] <= STATUS_RANK[currentStatus]) return;
    const patch: Record<string, unknown> = { status: nextStatus };
    if (nextStatus === 'DELIVERED') patch.deliveredAt = new Date();
    // Forward only, decided by the UPDATE itself: a click and a report landing at the same instant both read SENT, and the click's
    // write could otherwise land last and turn a REPORTED person back into CLICKED.
    await this.database.client
      .update(campaignRecipients)
      .set(patch)
      .where(and(eq(campaignRecipients.id, recipientId), inArray(campaignRecipients.status, statusesBelow(nextStatus) as (typeof campaignRecipients.status.enumValues)[number][])));
  }

  /**
   * Whether this interaction counts as the person's behaviour. When it does not (a link scanner, or after the observation
   * window), it is recorded as EXCLUDED_INTERACTION — never as the event itself — so no rate, score, risk signal, status or
   * course assignment ever follows from it, while the report can still say how many were set aside.
   */
  private async counts(row: Awaited<ReturnType<TrackingService['resolve']>>, kind: InteractionKind, context: RequestContext = {}): Promise<boolean> {
    const verdict = classifyInteraction({ kind, method: context.method, userAgent: context.userAgent, sentAt: row.recipient.sentAt, completedAt: row.campaign.completedAt, observationDays: observationDaysOf(row.campaign), now: new Date() }, minHumanClickSeconds());
    if (verdict.counted) return true;
    await this.database.client.insert(campaignEvents).values({
      organizationId: row.campaign.organizationId,
      campaignId: row.campaign.id,
      campaignRecipientId: row.recipient.id,
      employeeId: row.employee.id,
      eventType: 'EXCLUDED_INTERACTION',
      metadata: { kind, reason: verdict.reason, detail: verdict.detail },
    });
    return false;
  }

  async recordOpen(rawToken: string, context: RequestContext = {}) {
    const row = await this.resolve(rawToken);
    const { recipient, campaign, employee } = row;
    if (!(await this.counts(row, 'OPENED', context))) return;
    await this.bumpStatus(recipient.id, recipient.status, 'OPENED');
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'OPENED',
    });
  }

  /** A person's click: status, event and — when the campaign has one — the remedial course. */
  private async recordHumanClick(row: Awaited<ReturnType<TrackingService['resolve']>>) {
    const { recipient, campaign, employee } = row;
    await this.bumpStatus(recipient.id, recipient.status, 'CLICKED');
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'CLICKED',
    });
    if (campaign.trainingId) {
      await this.trainingService.assign(campaign.organizationId, campaign.trainingId, employee.id, campaign.id);
    }
  }

  async recordClickAndGetRedirect(rawToken: string, appUrl: string, apiUrl: string, context: RequestContext = {}) {
    const row = await this.resolve(rawToken);
    const { campaign } = row;
    // A scanner is sent where a person would go (so nothing looks different to it), but nothing is counted for anybody.
    if (await this.counts(row, 'CLICKED', context)) await this.recordHumanClick(row);

    // A configured landing page template is shown first (the realistic replica); it always funnels
    // into the pedagogical reveal (/s/:token) either via its neutered form or the injected footer link.
    if (campaign.landingPageTemplateId) {
      return `${apiUrl.replace(/\/$/, '')}/p/${rawToken}`;
    }
    return `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
  }

  /**
   * `step` 1 is the page the campaign link leads to; `step` 2 is the second page of a two-page journey (only for a campaign whose
   * snapshot froze one — every campaign created before has a single page and gets a 410 for step 2, which the controller turns into
   * the usual fallback). Only the first page counts as the visit; the form of the first page hands over to the second, and the form
   * of the last page is the one existing submission mechanism.
   */
  async getLandingPage(rawToken: string, apiUrl: string, appUrl: string, context: RequestContext = {}, step: 1 | 2 = 1) {
    const row = await this.resolve(rawToken);
    const { recipient, campaign, employee, organization } = row;
    if (!campaign.landingPageTemplateId) {
      throw new GoneException('Cette campagne ne propose pas de page de simulation.');
    }

    if (step === 1 && (await this.counts(row, 'VISITED', context))) {
      await this.database.client.insert(campaignEvents).values({
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        campaignRecipientId: recipient.id,
        employeeId: employee.id,
        eventType: 'VISITED',
      });
    }

    // The immutable content captured at campaign creation (see the column comment in db/schema.ts)
    // — a recipient can click days or weeks after send, long after an admin may have edited the
    // page template; what they see here must stay exactly what existed when the campaign was
    // created, matching prepareDelivery()'s own resolution of the e-mail content.
    const snapshot = campaign.landingPageTemplateSnapshot as LandingTemplateSnapshot | null;
    const second = snapshot?.next ?? null;
    if (step === 2 && !second) {
      throw new GoneException('Cette campagne ne propose pas de deuxième page.');
    }
    let template: { name: string; contentType: 'PLAINTEXT' | 'HTML'; body: string };
    if (step === 2) {
      template = second!;
    } else if (snapshot) {
      template = snapshot;
    } else {
      // Campaign created before landingPageTemplateSnapshot existed: known, documented fallback to the live row.
      const [live] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, campaign.landingPageTemplateId));
      if (!live) {
        throw new GoneException('Le template de page associé est introuvable.');
      }
      template = live;
    }

    const variables = {
      first_name: employee.firstName,
      last_name: employee.lastName,
      email: employee.email,
      company_name: organization.name,
      campaign_name: campaign.name,
      campaign_date: formatCampaignDate(campaign.startedAt ?? new Date()),
    };

    const apiBase = apiUrl.replace(/\/$/, '');
    const handsOver = step === 1 && second !== null;
    // The first page of a journey submits to /continue (which goes on to the second page); the last page submits to the one existing
    // /submit (which records the submission and goes on to the reveal page).
    const submitUrl = handsOver ? `${apiBase}/p/${rawToken}/continue` : `${apiBase}/p/${rawToken}/submit`;
    const revealUrl = `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
    const rawBody = template.contentType === 'PLAINTEXT' ? escapeHtml(template.body).replace(/\n/g, '<br/>') : template.body;
    const rendered = renderTemplate(rawBody, variables);
    const withNeuteredForms = neuterFormActions(ensureSubmittable(rendered, submitUrl), submitUrl);
    const hasForm = /<form\b/i.test(withNeuteredForms);

    const footer = hasForm
      ? ''
      : `<div style="position:fixed;bottom:16px;right:16px;font-family:sans-serif;"><a href="${handsOver ? `${apiBase}/p/${rawToken}/next` : revealUrl}" style="background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:13px;">Continuer</a></div>`;

    // Opt-in (per organisation) local strength measurement: our own fixed script is added ONLY when the page really has a
    // password field. User-authored scripts are still stripped by the sanitizer at save time, so this is the only script.
    const hasPasswordField = /<input\b[^>]*\btype\s*=\s*["']?password/i.test(withNeuteredForms);
    const withScript = hasPasswordField && (await this.passwordHealth.config(campaign.organizationId)).campaignStrengthEnabled && (await this.entitlements.can(campaign.organizationId, 'password.health')) && landingStrengthScript().available;
    const scriptTag = withScript
      ? `<script defer src="${escapeHtml(`${apiUrl.replace(/\/$/, '')}/p/_assets/landing-strength.js?v=${landingStrengthScript().version}`)}" data-endpoint="${escapeHtml(`${apiUrl.replace(/\/$/, '')}/p/${rawToken}/strength`)}"></script>`
      : '';

    // A page of a two-page journey also gets the small script that carries the typed e-mail from the first page to the second, in the
    // browser only. A single-page campaign is served exactly as before.
    const journeyScript = landingJourneyScript();
    const withJourney = second !== null && journeyScript.available;
    let journeyTag = '';
    if (withJourney) {
      const [pageRow] = await this.database.client.select({ language: pageTemplates.language }).from(pageTemplates).where(eq(pageTemplates.id, step === 2 ? second!.templateId : campaign.landingPageTemplateId));
      journeyTag = journeyScriptTag({ apiUrl, version: journeyScript.version, role: step === 2 ? 'second' : 'first', backUrl: step === 2 ? `${apiBase}/p/${rawToken}` : undefined, language: pageRow?.language });
    }

    // Humely library pages (`.hx-page`) get their trusted stylesheet; every other template is served exactly as before.
    return { html: wrapLandingDocument({ title: campaign.name, body: withNeuteredForms, footer: footer + scriptTag + journeyTag }), withScript, withJourney };
  }

  /**
   * A simulated login page reports how strong the typed value is (one of five levels), measured in the browser. The
   * server never receives the value: this method only ever sees the level. Always answers the same way (no oracle).
   */
  async recordPasswordStrength(rawToken: string, level: string) {
    const { recipient, campaign } = await this.resolve(rawToken);
    await this.passwordHealth.recordCampaignStrength({ organizationId: campaign.organizationId, campaignId: campaign.id, recipientId: recipient.id, level });
  }

  async recordFormSubmission(rawToken: string, appUrl: string, context: RequestContext = {}) {
    const row = await this.resolve(rawToken);
    const { recipient, campaign, employee } = row;
    if (!(await this.counts(row, 'FORM_SUBMITTED', context))) return `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
    // Typing into the page means a person followed the link, even if the only click recorded so far was set aside as a
    // scanner's (the scanner was first, the person came after): the click is counted now, before the submission.
    const [click] = await this.database.client
      .select({ id: campaignEvents.id })
      .from(campaignEvents)
      .where(and(eq(campaignEvents.campaignRecipientId, recipient.id), eq(campaignEvents.eventType, 'CLICKED')))
      .limit(1);
    if (!click) await this.recordHumanClick(row);
    // Deliberately: no posted field values are read, logged, or stored — only the fact that a
    // submission happened. This is what makes it architecturally impossible for a simulated
    // "password" to ever reach our database, regardless of what the template author configured.
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'FORM_SUBMITTED',
    });

    return `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
  }

  async getSimulationView(rawToken: string) {
    const { campaign, organization, scenario } = await this.resolve(rawToken);

    let training: { id: string; title: string; durationMinutes: number; questions: unknown[] } | null = null;
    if (campaign.trainingId) {
      const [module] = await this.database.client
        .select()
        .from(trainingModules)
        .where(eq(trainingModules.id, campaign.trainingId));
      if (module) {
        training = {
          id: module.id,
          title: module.title,
          durationMinutes: module.durationMinutes ?? 5,
          // The correct answers stay on the server: only the wording and options are exposed.
          questions: ((module.quiz as { questions?: Array<{ question?: string; text?: string; options?: string[] }> })?.questions ?? []).map((q) => ({
            ...(q.question !== undefined ? { question: q.question } : {}),
            ...(q.text !== undefined ? { text: q.text } : {}),
            options: q.options ?? [],
          })),
        };
      }
    }

    return {
      organizationName: organization.name,
      organizationSlug: organization.slug,
      scenario: scenario
        ? { name: scenario.name, category: scenario.category, redFlags: scenario.redFlags }
        : null,
      training,
    };
  }

  async reportSuspicious(rawToken: string) {
    const row = await this.resolve(rawToken);
    const { recipient, campaign, employee } = row;
    // Once the person has started the learning page they know it is a simulation: reporting it then, whatever the route,
    // detects nothing. Kept out of the report rate and of the rewards; the page explains how to report a real message.
    const [session] = await this.database.client.select({ startedAt: learningSessions.startedAt }).from(learningSessions).where(eq(learningSessions.recipientId, recipient.id));
    if (session?.startedAt && recipient.status === 'REPORTED') return { reported: false, reward: null };
    if (session?.startedAt) {
      await this.database.client.insert(campaignEvents).values({
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        campaignRecipientId: recipient.id,
        employeeId: employee.id,
        eventType: 'EXCLUDED_INTERACTION',
        metadata: { kind: 'REPORTED', reason: 'after-reveal', detail: 'reported-after-learning-page' },
      });
      return { reported: false, reward: null };
    }
    // A report after the observation window is still a good reflex (rewarded below) but no longer moves the campaign's figures.
    if (!(await this.counts(row, 'REPORTED'))) {
      const reward = await this.gamification.awardXP({ organizationId: campaign.organizationId, employeeId: employee.id, eventType: 'PHISHING_REPORTED', sourceId: recipient.id });
      return { reported: true, reward };
    }
    await this.bumpStatus(recipient.id, recipient.status, 'REPORTED');
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'REPORTED',
    });
    this.riskQueue.requestRecalculation(campaign.organizationId, 'REPORT');
    // Immediate reward, derived by the server from the recorded facts (never from anything the client sent). Never blocks the report.
    const reward = await this.gamification.awardXP({ organizationId: campaign.organizationId, employeeId: employee.id, eventType: 'PHISHING_REPORTED', sourceId: recipient.id });
    return { reported: true, reward };
  }

  async submitQuiz(rawToken: string, answers: number[]) {
    const { campaign, employee } = await this.resolve(rawToken);

    if (!campaign.trainingId) {
      return { score: null, passed: false };
    }

    const [module] = await this.database.client
      .select()
      .from(trainingModules)
      .where(eq(trainingModules.id, campaign.trainingId));

    // Idempotent: a reload/double submit must not create duplicate events nor re-trigger the risk recalculation.
    const [alreadyDone] = await this.database.client
      .select({ id: campaignEvents.id, metadata: campaignEvents.metadata })
      .from(campaignEvents)
      .where(and(eq(campaignEvents.campaignId, campaign.id), eq(campaignEvents.employeeId, employee.id), eq(campaignEvents.eventType, 'QUIZ_COMPLETED')))
      .limit(1);
    const questions = ((module?.quiz as { questions: Array<{ correctIndex: number }> })?.questions ?? []);
    const total = questions.length || 1;
    const correct = questions.reduce((acc, question, index) => (answers[index] === question.correctIndex ? acc + 1 : acc), 0);
    if (alreadyDone) {
      const previous = (alreadyDone.metadata as { score?: number } | null)?.score;
      const kept = typeof previous === 'number' ? previous : Math.round((correct / total) * 100);
      return { score: kept, passed: kept >= 70, alreadyCompleted: true };
    }
    const score = Math.round((correct / total) * 100);

    await this.database.client.insert(campaignEvents).values([
      {
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        employeeId: employee.id,
        eventType: 'QUIZ_STARTED',
      },
      {
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        employeeId: employee.id,
        eventType: 'QUIZ_COMPLETED',
        metadata: { score },
      },
      {
        organizationId: campaign.organizationId,
        campaignId: campaign.id,
        employeeId: employee.id,
        eventType: 'TRAINING_COMPLETED',
      },
    ]);

    const assignment = await this.trainingService.assign(campaign.organizationId, campaign.trainingId, employee.id, campaign.id);
    await this.database.client
      .update(trainingAssignments)
      .set({ status: 'COMPLETED', completedAt: new Date(), score })
      .where(eq(trainingAssignments.id, assignment.id));

    this.riskQueue.requestRecalculation(campaign.organizationId, 'TRAINING_COMPLETED');
    const reward = await this.gamification.awardXP({ organizationId: campaign.organizationId, employeeId: employee.id, eventType: 'TRAINING_COMPLETED', sourceId: assignment.id });
    return { score, passed: score >= 70, reward };
  }
}
