import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { DatabaseService } from '../../db/database.service';
import { ModulesService } from '../../modules/modules.service';
import { RiskInsightsService } from '../../risk/risk-insights.service';
import { RiskQueryService } from '../../risk/risk-query.service';
import { hasPermission, requirePermission } from '../ai-permission';
import type { AiTool, ToolContext } from '../ai-assistant.types';

/**
 * Lets the assistant interpret the organization's Human Risk Engine results — the same data the Risk
 * dashboard and Action Center show, never recomputed or guessed. Read-only: nothing here can change a
 * score or a recommendation. Mirrors exactly what RiskController does for the equivalent endpoints
 * (same permission gate, same `canSeeIndividuals` derivation, same `actionCenter` privacy floor).
 */
@Injectable()
export class RiskSummaryTool implements AiTool {
  constructor(
    private readonly database: DatabaseService,
    private readonly modules: ModulesService,
    private readonly query: RiskQueryService,
    private readonly insights: RiskInsightsService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'get_risk_summary',
      description:
        "Récupère le score de risque humain de l'organisation (tendance sur 90 jours, résumé exécutif) et le centre d'actions prioritaires (recommandations classées par urgence, avec le nombre de personnes concernées quand c'est visible). Utilise cet outil pour toute question sur le niveau de risque de l'organisation, son évolution, ou ce qu'il faudrait prioriser.",
      parameters: { type: 'object', properties: {}, required: [] },
    },
  };

  async execute(ctx: ToolContext): Promise<unknown> {
    await this.modules.assertEnabled(ctx.organizationId, 'RISK');
    const permissions = await requirePermission(this.database, ctx.authUser, ctx.organizationId, 'risk.view');
    const canSeeIndividuals = hasPermission(permissions, 'risk.individual.view');

    const overview = await this.query.getOverview(ctx.organizationId, { period: '90d', canSeeIndividuals });
    const actionCenter = await this.insights.actionCenter(ctx.organizationId, canSeeIndividuals);

    return {
      overview: { state: overview.state, hero: overview.hero, calculatedAt: overview.calculatedAt, executiveSummary: overview.executiveSummary },
      actionCenter: {
        population: actionCenter.population,
        measured: actionCenter.measured,
        bands: actionCenter.bands,
        items: actionCenter.items.map((item) => ({
          title: item.title,
          reason: item.reason,
          expectedOutcome: item.expectedOutcome,
          priority: item.priority,
          affected: item.affected,
          affectedHidden: item.affectedHidden,
          action: item.action,
        })),
      },
    };
  }
}
