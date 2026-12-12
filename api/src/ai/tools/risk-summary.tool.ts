import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { DatabaseService } from '../../db/database.service';
import { ModulesService } from '../../modules/modules.service';
import { EntitlementsService } from '../../commercial/entitlements.service';
import { RiskInsightsService } from '../../risk/risk-insights.service';
import { RiskQueryService } from '../../risk/risk-query.service';
import { loadScopedEmployeeIds } from '../../employees/employee-scope';
import { individualAccessOf } from '../../risk/individual-access';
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
    private readonly entitlements: EntitlementsService,
    private readonly query: RiskQueryService,
    private readonly insights: RiskInsightsService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'get_risk_summary',
      description:
        "Récupère la maturité cyber humaine de l'organisation (de 0 à 100, plus c'est haut mieux c'est ; niveaux Solide, À pratiquer, À renforcer), ses quatre comportements (reconnaître les leurres, protéger ses identifiants, signaler les menaces, se former et progresser), son évolution sur 90 jours, le résumé exécutif et le centre d'actions prioritaires (recommandations classées par urgence, avec le nombre de personnes concernées quand c'est visible). Utilise cet outil pour toute question sur le niveau de risque de l'organisation, son évolution, ou ce qu'il faudrait prioriser.",
      parameters: { type: 'object', properties: {}, required: [] },
    },
  };

  /** What the assistant reads of the overview: the maturity and the four behaviours — in aggregate, already protected by the confidentiality rules (a suppressed organisation says so). */
  private project(overview: Awaited<ReturnType<RiskQueryService['getOverview']>>) {
    return {
      state: overview.state,
      suppressed: overview.suppressed ?? false,
      maturity: overview.maturity ?? null,
      behaviors: (overview.behaviors ?? []).map((b: { label: string; bandLabel: string; mastery: number | null; evolutionLabel: string; finding: string }) => ({ behavior: b.label, level: b.bandLabel, mastery: b.mastery, evolution: b.evolutionLabel, finding: b.finding })),
      coverage: overview.coverage ?? null,
      calculatedAt: overview.calculatedAt,
      executiveSummary: overview.executiveSummary,
    };
  }

  async execute(ctx: ToolContext): Promise<unknown> {
    await this.modules.assertEnabled(ctx.organizationId, 'RISK');
    const permissions = await requirePermission(this.database, ctx.authUser, ctx.organizationId, 'risk.view');
    const canSeeIndividuals = hasPermission(permissions, 'risk.individual.view');

    const overview = await this.query.getOverview(ctx.organizationId, { period: '90d', canSeeIndividuals });
    // Without `risk.detail` (Essentiel) the assistant reads the global score and its trend only, exactly like the page.
    if (!(await this.entitlements.can(ctx.organizationId, 'risk.detail'))) {
      return { overview: { state: overview.state, suppressed: overview.suppressed ?? false, maturity: overview.maturity ?? null, calculatedAt: overview.calculatedAt, executiveSummary: overview.executiveSummary }, detailIncluded: false, note: 'Le détail (actions prioritaires, groupes) est inclus dans l’offre Pro.' };
    }
    // Same rule as the Action Center endpoint: a member limited to some groups never gets exact small counts about the whole organisation.
    const access = individualAccessOf({ hasIndividualPermission: canSeeIndividuals, isPlatformAdmin: Boolean(ctx.authUser.isPlatformAdmin), scopedIds: await loadScopedEmployeeIds(this.database, ctx.authUser.sub, ctx.organizationId) });
    const actionCenter = await this.insights.actionCenter(ctx.organizationId, access.canSeeIndividuals, access.exactCounts);

    return {
      overview: this.project(overview),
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
          howToKnow: item.howToKnow,
        })),
        effects: actionCenter.effects,
        dataQuality: actionCenter.dataQuality,
      },
    };
  }
}
