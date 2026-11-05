import { Injectable, Logger } from '@nestjs/common';
import type OpenAI from 'openai';
import { validateBlockDocument, type TemplateBlockDocument } from '../common/template-compiler/block-schema';
import { AI_MODEL, AI_VISION_MODEL, createOpenRouterClient } from './ai-client';
import { buildBlockDocument, type RawTemplate } from './tools/template-draft-mapper';
import { TEMPLATE_BLOCKS_PARAMETERS, TEMPLATE_VARIABLES_NOTE } from './tools/template-draft-schema';

const TOOL_NAME = 'generate_template';

const SYSTEM_PROMPT = `Tu es un générateur de templates de simulation de phishing pour Humely. À partir de la description fournie par l'utilisateur (et, si elle est jointe, d'une image de référence à imiter), génère un template réaliste et bien structuré en un seul appel à l'outil ${TOOL_NAME}. Si une image est jointe, reproduis sa mise en page, son ton et ses éléments visibles en les adaptant aux blocs disponibles, même si la description textuelle est sommaire ou absente. ${TEMPLATE_VARIABLES_NOTE} Réponds uniquement en appelant l'outil, jamais en texte libre.`;

// The page that opens this dialog already knows and fixes `kind` itself (an editor for one or the
// other, never both) — unlike the chat assistant's create_template_draft tool, where the model picks
// `kind` itself from conversation context. The schema still asks for a `kind` field (shared between
// both entry points — see template-draft-schema.ts), but buildBlockDocument/TemplateBlockDocument
// never actually read it back, so nothing stops a weak model from defaulting to e-mail-style phrasing
// out of habit unless told not to in plain language — hence this explicit, kind-specific reminder on
// top of the generic system prompt above, repeated in the user message itself for emphasis.
const KIND_GUIDANCE: Record<'EMAIL' | 'LANDING_PAGE', string> = {
  EMAIL: "Il s'agit d'un e-mail : structure-le comme un vrai message adressé à quelqu'un, avec un objet dans le champ \"subject\".",
  LANDING_PAGE:
    "Il s'agit d'une PAGE WEB autonome (landing page), PAS d'un e-mail : elle n'a ni objet, ni destinataire, ni signature, ni formule de politesse finale (jamais de \"Cordialement\", \"L'équipe support\" ou équivalent). Ignore totalement le champ \"subject\". Structure le contenu comme une vraie page qu'on voit après avoir cliqué sur un lien — un titre, un court message, éventuellement des champs de connexion (CREDENTIALS, OTP ou SSO) et un bouton d'action — jamais comme un message qu'on reçoit dans une boîte mail.",
};

/** A reference image attached to the "Générer avec l'IA" brief (template-generation.controller.ts
 * has already sniffed its real bytes via validateCourseImage before this ever gets built). */
export type GenerationReferenceImage = { mime: string; base64: string };

// Same reason as KIND_GUIDANCE above: "Optimiser le prompt" had the exact same bug — a single
// generic prompt whose wording ("l'expéditeur imité") only makes sense for an e-mail, so it kept
// reformulating a landing-page brief as if it were describing a message to send, never a standalone
// page's own content needs (its headline, its form fields, its button). Two real variants instead of
// one generic prompt — not just an appended reminder — because almost every clause differs: a page has
// no sender to impersonate (it impersonates a SERVICE/SOFTWARE instead), no delivery pretext (it has a
// LANDING pretext — why the person is looking at this page right now), and an "action" that's a form
// submission, not an email action like clicking or replying.
const OPTIMIZE_SYSTEM_PROMPT: Record<'EMAIL' | 'LANDING_PAGE', string> = {
  EMAIL:
    "Tu es un expert en conception de simulations de phishing pour la sensibilisation à la cybersécurité (plateforme Humely). On te donne une description sommaire d'un scénario D'E-MAIL. Réécris-la en un brief détaillé et actionnable, destiné à un générateur de template d'e-mail, en précisant explicitement : l'expéditeur imité (marque, service ou personne), le prétexte exact, le levier psychologique exploité (urgence, autorité, curiosité, peur de manquer quelque chose...), le ton à adopter, l'action précise demandée au destinataire (cliquer sur un lien, répondre...), et deux ou trois détails concrets qui renforcent le réalisme. Réponds UNIQUEMENT avec le brief reformulé, en français, en 3 à 5 phrases, sans préambule, sans guillemets, sans liste à puces, sans rappeler la consigne.",
  LANDING_PAGE:
    "Tu es un expert en conception de simulations de phishing pour la sensibilisation à la cybersécurité (plateforme Humely). On te donne une description sommaire d'une fausse PAGE WEB (landing page) — PAS d'un e-mail : elle n'a ni expéditeur, ni objet, ni signature. Réécris-la en un brief détaillé et actionnable, destiné à un générateur de template de page, en précisant explicitement : le service, logiciel ou marque imité par la page, le prétexte qui justifie qu'on y atterrisse (lien suivi, session expirée, vérification requise...), le levier psychologique exploité (urgence, autorité, curiosité...), le ton à adopter, les informations demandées sur la page (identifiants, code de vérification...) et le texte du bouton d'action principal, et deux ou trois détails concrets qui renforcent le réalisme visuel de la page. Réponds UNIQUEMENT avec le brief reformulé, en français, en 3 à 5 phrases, sans préambule, sans guillemets, sans liste à puces, sans rappeler la consigne, et sans jamais évoquer un e-mail, un expéditeur ou un objet.",
};

export type GeneratedTemplate = { name: string; subject: string; blocks: TemplateBlockDocument };

/**
 * The one-shot "Générer avec l'IA" action on a template's own edit page — distinct from the chat
 * assistant's `create_template_draft` tool (tools/create-template-draft.tool.ts), which persists a
 * brand new template record. This only ever returns generated content for the page's own editor state
 * (BlockEditor's `value`); nothing is written anywhere until the person reviews it and hits that page's
 * existing Save button, under whatever edit permission that save already enforces — generating a
 * preview has no need to duplicate that check beyond the `templates.create` gate its controller applies.
 */
@Injectable()
export class TemplateGenerationService {
  private readonly logger = new Logger(TemplateGenerationService.name);
  private readonly client: OpenAI;

  constructor() {
    this.client = createOpenRouterClient();
  }

  async generate(kind: 'EMAIL' | 'LANDING_PAGE', brief: string, referenceImage?: GenerationReferenceImage): Promise<GeneratedTemplate> {
    const briefLine = brief ? `Description demandée par l'utilisateur : ${brief}` : "Aucune description textuelle : reproduisez le template visible sur l'image jointe.";
    const text = `Type de template : ${kind === 'EMAIL' ? 'e-mail' : "page d'atterrissage (landing page)"}. ${KIND_GUIDANCE[kind]}\n${briefLine}`;

    // AI_MODEL (the default, free, text-only model used everywhere else in this app) has no vision
    // input — an attached reference image needs AI_VISION_MODEL instead, a separate free model picked
    // specifically for still honoring the forced tool_choice below (see its own comment in ai-client.ts).
    const userContent: OpenAI.Chat.Completions.ChatCompletionUserMessageParam['content'] = referenceImage
      ? [{ type: 'text', text }, { type: 'image_url', image_url: { url: `data:${referenceImage.mime};base64,${referenceImage.base64}` } }]
      : text;

    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.client.chat.completions.create({
        model: referenceImage ? AI_VISION_MODEL : AI_MODEL,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: userContent },
        ],
        tools: [{ type: 'function', function: { name: TOOL_NAME, description: 'Génère le contenu structuré du template.', parameters: TEMPLATE_BLOCKS_PARAMETERS } }],
        tool_choice: { type: 'function', function: { name: TOOL_NAME } },
      });
    } catch (cause) {
      this.logger.error(`OpenRouter call failed: ${cause instanceof Error ? cause.message : cause}`);
      throw new Error('L’assistant est momentanément indisponible. Réessayez dans un instant.');
    }

    const call = response.choices[0]?.message.tool_calls?.[0];
    if (!call || call.type !== 'function') throw new Error('Le modèle n’a renvoyé aucun contenu exploitable.');

    let raw: RawTemplate;
    try {
      raw = JSON.parse(call.function.arguments) as RawTemplate;
    } catch {
      throw new Error('Réponse du modèle invalide.');
    }

    const blocks = validateBlockDocument(buildBlockDocument({ ...raw, kind }));
    const name = typeof raw.name === 'string' ? raw.name : '';
    const subject = typeof raw.subject === 'string' ? raw.subject : '';
    return { name, subject, blocks };
  }

  /** "Optimiser le prompt" — turns a rough, short brief into a detailed one the person can review and
   * tweak before generating the actual template with it. Plain text in, plain text out: no tool-call
   * schema needed here, unlike `generate`. */
  async optimizeBrief(kind: 'EMAIL' | 'LANDING_PAGE', brief: string): Promise<string> {
    const userContent = `Type de template : ${kind === 'EMAIL' ? 'e-mail' : "page d'atterrissage (landing page)"}.\nDescription initiale : ${brief}`;

    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.client.chat.completions.create({
        model: AI_MODEL,
        messages: [
          { role: 'system', content: OPTIMIZE_SYSTEM_PROMPT[kind] },
          { role: 'user', content: userContent },
        ],
      });
    } catch (cause) {
      this.logger.error(`OpenRouter call failed: ${cause instanceof Error ? cause.message : cause}`);
      throw new Error('L’assistant est momentanément indisponible. Réessayez dans un instant.');
    }

    const text = response.choices[0]?.message.content?.trim();
    if (!text) throw new Error('Le modèle n’a renvoyé aucun contenu exploitable.');
    return text;
  }
}
