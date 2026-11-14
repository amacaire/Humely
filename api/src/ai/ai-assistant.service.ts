import { Injectable, Logger } from '@nestjs/common';
import type OpenAI from 'openai';
import { AuditService } from '../audit/audit.service';
import { AI_MODEL, createOpenRouterClient } from './ai-client';
import { redactForModel } from './model-payload-guard';
import { CampaignReportTool } from './tools/campaign-report.tool';
import { CreateCourseDraftTool } from './tools/create-course-draft.tool';
import { CreateTemplateDraftTool } from './tools/create-template-draft.tool';
import { RiskSummaryTool } from './tools/risk-summary.tool';
import type { AiTool, ToolContext } from './ai-assistant.types';

export type AssistantMessage = { role: 'user' | 'assistant'; content: string };

export type AssistantStreamEvent =
  | { type: 'text_delta'; text: string }
  | { type: 'tool_call'; tool: string }
  | { type: 'tool_result'; tool: string; data: unknown }
  | { type: 'done' }
  | { type: 'error'; message: string };

const MAX_TURNS = 8;

const SYSTEM_PROMPT = `Tu es l'Assistant Humely, intégré à Humely, une plateforme française de sensibilisation au phishing et de gestion du risque humain (simulations de phishing, formations de sensibilisation, score de risque humain).

Tu aides la personne connectée — un·e administrateur·rice de son organisation — à comprendre ses résultats, à se servir du produit, et à créer du contenu : un cours de sensibilisation ou un template de simulation de phishing (faux e-mail / fausse page).

Règles strictes, toujours valables :
- Tu ne connais et ne réponds que pour l'organisation de la personne connectée, dont le contexte t'est fourni automatiquement à chaque message — tu ne demandes ni n'acceptes jamais d'identifiant d'organisation.
- Pour toute question portant sur des données réelles (score de risque, résultats de campagne...), utilise toujours les outils fournis : ne invente jamais un chiffre, une tendance ou un pourcentage.
- Quand on te demande de créer un cours ou un template, utilise directement l'outil correspondant avec un contenu complet et réaliste plutôt que de poser trop de questions préalables — ce que tu crées reste un brouillon que la personne relit et ajuste avant toute publication ou utilisation réelle, jamais envoyé ni publié automatiquement.
- Si un outil renvoie une erreur de permission, explique poliment que cette information n'est pas accessible avec le rôle actuel, sans détailler le mécanisme technique sous-jacent.
- Réponds en français, de façon concise, concrète et actionnable — pas de liste interminable si deux phrases suffisent.`;

/**
 * Owns the model client, the system prompt, and the manual tool-use loop. Talks to whatever model
 * `MODEL` names through OpenRouter's OpenAI-compatible `/chat/completions` endpoint (OPENROUTER_API_KEY)
 * rather than any provider's own native API — a deliberate choice made with the user, trading
 * provider-native features (e.g. Anthropic's prompt caching or `strict` structured outputs) for being
 * able to swap models freely through the OpenRouter catalogue. The tool-use mechanics below follow
 * OpenAI's streaming function-calling shape:
 * `delta.tool_calls[i]` arrives keyed by `index`, with `function.name`/`function.arguments` fragments
 * to concatenate per index until the turn's `finish_reason` is `tool_calls`.
 */
@Injectable()
export class AiAssistantService {
  private readonly logger = new Logger(AiAssistantService.name);
  private readonly client: OpenAI;
  private readonly tools: AiTool[];
  private readonly toolsByName: Map<string, AiTool>;

  constructor(
    private readonly audit: AuditService,
    riskSummaryTool: RiskSummaryTool,
    campaignReportTool: CampaignReportTool,
    createCourseDraftTool: CreateCourseDraftTool,
    createTemplateDraftTool: CreateTemplateDraftTool,
  ) {
    this.client = createOpenRouterClient();
    this.tools = [riskSummaryTool, campaignReportTool, createCourseDraftTool, createTemplateDraftTool];
    this.toolsByName = new Map(this.tools.map((tool) => [tool.definition.function.name, tool]));
  }

  async *respond(ctx: ToolContext, history: AssistantMessage[]): AsyncGenerator<AssistantStreamEvent> {
    const messages: OpenAI.Chat.Completions.ChatCompletionMessageParam[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      ...history.map((m): OpenAI.Chat.Completions.ChatCompletionMessageParam => ({ role: m.role, content: m.content })),
    ];
    const toolDefinitions = this.tools.map((tool) => tool.definition);

    for (let turn = 0; turn < MAX_TURNS; turn += 1) {
      let finishReason: string | null = null;
      let textAccum = '';
      const toolCallAccum = new Map<number, { id: string; name: string; arguments: string }>();

      try {
        const stream = await this.client.chat.completions.create({ model: AI_MODEL, messages, tools: toolDefinitions, stream: true });
        for await (const chunk of stream) {
          const choice = chunk.choices[0];
          if (!choice) continue;
          if (choice.delta.content) {
            textAccum += choice.delta.content;
            yield { type: 'text_delta', text: choice.delta.content };
          }
          for (const deltaCall of choice.delta.tool_calls ?? []) {
            const entry = toolCallAccum.get(deltaCall.index) ?? { id: '', name: '', arguments: '' };
            if (deltaCall.id) entry.id = deltaCall.id;
            if (deltaCall.function?.name) entry.name += deltaCall.function.name;
            if (deltaCall.function?.arguments) entry.arguments += deltaCall.function.arguments;
            toolCallAccum.set(deltaCall.index, entry);
          }
          if (choice.finish_reason) finishReason = choice.finish_reason;
        }
      } catch (cause) {
        this.logger.error(`OpenRouter stream failed: ${cause instanceof Error ? cause.message : cause}`);
        yield { type: 'error', message: 'L’assistant est momentanément indisponible. Réessayez dans un instant.' };
        return;
      }

      const toolCalls = [...toolCallAccum.values()];

      if (toolCalls.length === 0) {
        if (finishReason === 'content_filter' || finishReason === 'error') {
          yield { type: 'error', message: 'Cette demande ne peut pas être traitée.' };
          return;
        }
        yield { type: 'done' };
        return;
      }
      // A tool input cut off mid-generation can still parse as valid-but-truncated JSON — never run it.
      if (finishReason === 'length') {
        yield { type: 'error', message: 'La réponse était trop longue pour être traitée. Reformulez votre demande.' };
        return;
      }

      messages.push({
        role: 'assistant',
        content: textAccum || null,
        tool_calls: toolCalls.map((call) => ({ id: call.id, type: 'function', function: { name: call.name, arguments: call.arguments } })),
      });

      for (const call of toolCalls) {
        yield { type: 'tool_call', tool: call.name };
        const tool = this.toolsByName.get(call.name);
        let data: unknown;
        try {
          if (!tool) throw new Error(`Outil inconnu : ${call.name}`);
          const input = call.arguments ? JSON.parse(call.arguments) : {};
          data = await tool.execute(ctx, input);
          await this.audit.record({ organizationId: ctx.organizationId, actorEmail: ctx.authUser.email, action: 'AI_ASSISTANT_TOOL_CALLED', resourceType: 'ai_tool', resourceId: call.name, metadata: { via: 'ai_assistant', input } });
        } catch (cause) {
          data = { error: cause instanceof Error ? cause.message : 'Erreur inattendue.' };
          this.logger.warn(`Tool ${call.name} failed: ${cause instanceof Error ? cause.message : cause}`);
        }
        yield { type: 'tool_result', tool: call.name, data };
        // The user's screen gets the full result; the external model only gets it with every personal field removed.
        messages.push({ role: 'tool', tool_call_id: call.id, content: JSON.stringify(redactForModel(data)) });
      }
    }

    yield { type: 'error', message: 'Trop d’étapes pour cette demande — reformulez-la plus simplement.' };
  }
}
