import { GoneException, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  employees,
  organizations,
  pageTemplates,
  scenarios,
  trainingAssignments,
  trainingModules,
} from '../db/schema';
import { hashToken } from '../common/tokens';
import { TrainingService } from '../training/training.service';
import { escapeHtml, neuterFormActions } from '../common/html-sanitizer';
import { renderTemplate } from '../common/template-renderer';

const STATUS_RANK: Record<string, number> = {
  PENDING: 0,
  SENT: 1,
  DELIVERED: 2,
  OPENED: 3,
  CLICKED: 4,
  REPORTED: 5,
};

@Injectable()
export class TrackingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly trainingService: TrainingService,
  ) {}

  private async resolve(rawToken: string) {
    const tokenHash = hashToken(rawToken);
    const [row] = await this.database.client
      .select({
        recipient: campaignRecipients,
        campaign: campaigns,
        employee: employees,
        organization: organizations,
        scenario: scenarios,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .innerJoin(organizations, eq(organizations.id, campaigns.organizationId))
      .leftJoin(scenarios, eq(scenarios.id, campaigns.scenarioId))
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
    await this.database.client.update(campaignRecipients).set(patch).where(eq(campaignRecipients.id, recipientId));
  }

  async recordOpen(rawToken: string) {
    const { recipient, campaign, employee } = await this.resolve(rawToken);
    await this.bumpStatus(recipient.id, recipient.status, 'OPENED');
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'OPENED',
    });
  }

  async recordClickAndGetRedirect(rawToken: string, appUrl: string, apiUrl: string) {
    const { recipient, campaign, employee } = await this.resolve(rawToken);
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

    // A configured landing page template is shown first (the realistic replica); it always funnels
    // into the pedagogical reveal (/s/:token) either via its neutered form or the injected footer link.
    if (campaign.landingPageTemplateId) {
      return `${apiUrl.replace(/\/$/, '')}/p/${rawToken}`;
    }
    return `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
  }

  async getLandingPage(rawToken: string, apiUrl: string, appUrl: string) {
    const { campaign, employee, organization } = await this.resolve(rawToken);
    if (!campaign.landingPageTemplateId) {
      throw new GoneException('Cette campagne ne propose pas de page de simulation.');
    }

    const [template] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, campaign.landingPageTemplateId));
    if (!template) {
      throw new GoneException('Le template de page associé est introuvable.');
    }

    const variables = {
      first_name: employee.firstName,
      last_name: employee.lastName,
      company_name: organization.name,
      campaign_name: campaign.name,
    };

    const submitUrl = `${apiUrl.replace(/\/$/, '')}/p/${rawToken}/submit`;
    const revealUrl = `${appUrl.replace(/\/$/, '')}/s/${rawToken}`;
    const rawBody = template.contentType === 'PLAINTEXT' ? escapeHtml(template.body).replace(/\n/g, '<br/>') : template.body;
    const rendered = renderTemplate(rawBody, variables);
    const withNeuteredForms = neuterFormActions(rendered, submitUrl);
    const hasForm = /<form\b/i.test(withNeuteredForms);

    const footer = hasForm
      ? ''
      : `<div style="position:fixed;bottom:16px;right:16px;font-family:sans-serif;"><a href="${revealUrl}" style="background:#0f172a;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-size:13px;">Continuer</a></div>`;

    return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(campaign.name)}</title></head><body>${withNeuteredForms}${footer}</body></html>`;
  }

  async recordFormSubmission(rawToken: string, appUrl: string) {
    const { recipient, campaign, employee } = await this.resolve(rawToken);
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
          durationMinutes: module.durationMinutes,
          questions: (module.quiz as { questions: unknown[] })?.questions ?? [],
        };
      }
    }

    return {
      organizationName: organization.name,
      scenario: scenario
        ? { name: scenario.name, category: scenario.category, redFlags: scenario.redFlags }
        : null,
      training,
    };
  }

  async reportSuspicious(rawToken: string) {
    const { recipient, campaign, employee } = await this.resolve(rawToken);
    await this.bumpStatus(recipient.id, recipient.status, 'REPORTED');
    await this.database.client.insert(campaignEvents).values({
      organizationId: campaign.organizationId,
      campaignId: campaign.id,
      campaignRecipientId: recipient.id,
      employeeId: employee.id,
      eventType: 'REPORTED',
    });
    return { reported: true };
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

    const questions = ((module?.quiz as { questions: Array<{ correctIndex: number }> })?.questions ?? []);
    const total = questions.length || 1;
    const correct = questions.reduce((acc, question, index) => (answers[index] === question.correctIndex ? acc + 1 : acc), 0);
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

    return { score, passed: score >= 70 };
  }
}
