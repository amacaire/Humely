import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { DatabaseService } from '../../db/database.service';
import { ReportsService } from '../../reports/reports.service';
import { loadReportAudience } from '../../reports/report-audience';
import { requirePermission } from '../ai-permission';
import type { AiTool, ToolContext } from '../ai-assistant.types';

/**
 * Lets the assistant interpret a phishing-simulation campaign's results (click/submission/report rates)
 * — a specific campaign by id, or an aggregated overview of the last 30 days of campaigns when none is
 * given. Read-only, same permission (`reports.view`) and same service (ReportsService) ReportsController
 * itself uses — no parallel reporting logic.
 */
@Injectable()
export class CampaignReportTool implements AiTool {
  constructor(
    private readonly database: DatabaseService,
    private readonly reports: ReportsService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'get_campaign_report',
      description:
        "Récupère le rapport d'une campagne de simulation de phishing (taux d'ouverture, de clic, de soumission d'identifiants, de signalement, score de vigilance) à partir de son identifiant, ou un aperçu agrégé des campagnes des 30 derniers jours si aucun identifiant n'est fourni. Utilise cet outil pour toute question sur les résultats d'une campagne précise ou récente.",
      parameters: {
        type: 'object',
        properties: { campaignId: { type: 'string', description: "Identifiant UUID d'une campagne précise. Omettre pour un aperçu agrégé des campagnes récentes." } },
        required: [],
      },
    },
  };

  async execute(ctx: ToolContext, input: { campaignId?: string }): Promise<unknown> {
    await requirePermission(this.database, ctx.authUser, ctx.organizationId, 'reports.view');

    // The assistant answers with what this person may see on the Reports page — their groups only when limited (S5).
    const audience = await loadReportAudience(this.database, ctx.authUser.sub, ctx.organizationId);
    const overview = input.campaignId
      ? await this.reports.getCampaignOverview(ctx.organizationId, input.campaignId, audience)
      : await this.reports.getOverview(ctx.organizationId, { period: '30d' }, audience);

    return {
      scope: overview.scope,
      campaignName: overview.campaignName,
      period: overview.period,
      hasData: overview.hasData,
      restrictedToGroups: overview.restrictedToGroups ?? null,
      hiddenBelowConfidentialityThreshold: overview.privacy?.suppressedGroup ?? false,
      kpis: overview.kpis,
      scoreExplanation: overview.scoreExplanation,
    };
  }
}
