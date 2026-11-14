import { Injectable } from '@nestjs/common';
import type OpenAI from 'openai';
import { validateBlockDocument } from '../../common/template-compiler/block-schema';
import { DatabaseService } from '../../db/database.service';
import { EmailTemplatesService } from '../../email-templates/email-templates.service';
import { PageTemplatesService } from '../../page-templates/page-templates.service';
import { requirePermission } from '../ai-permission';
import type { AiTool, ToolContext } from '../ai-assistant.types';
import { buildBlockDocument, type RawTemplate } from './template-draft-mapper';
import { TEMPLATE_BLOCKS_PARAMETERS, TEMPLATE_VARIABLES_NOTE } from './template-draft-schema';

const asString = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v : fallback);

/**
 * Lets the assistant draft a phishing-simulation template — a fake email or a fake landing page —
 * straight into the template library as a real draft, visual-editor-ready. Palier A (see the plan):
 * creating a draft has no external effect (never sent, never visible to anyone outside the
 * organization's own admins), so the tool executes immediately; using the draft in a real campaign
 * stays a separate, always-manual step through the existing campaign flow.
 */
@Injectable()
export class CreateTemplateDraftTool implements AiTool {
  constructor(
    private readonly database: DatabaseService,
    private readonly emailTemplates: EmailTemplatesService,
    private readonly pageTemplates: PageTemplatesService,
  ) {}

  readonly definition: OpenAI.Chat.Completions.ChatCompletionFunctionTool = {
    type: 'function',
    function: {
      name: 'create_template_draft',
      description: `Crée un brouillon de template de simulation de phishing — un faux e-mail ou une fausse page d'atterrissage (landing page) — directement dans la bibliothèque de templates, prêt à être affiné dans l'éditeur visuel. N'est jamais envoyé ni publié automatiquement : il faut toujours l'associer à une campagne existante pour qu'il serve. ${TEMPLATE_VARIABLES_NOTE} Utilise cet outil dès qu'on te demande de créer, rédiger ou générer un template ou un scénario de phishing.`,
      parameters: TEMPLATE_BLOCKS_PARAMETERS,
    },
  };

  async execute(ctx: ToolContext, input: RawTemplate): Promise<unknown> {
    await requirePermission(this.database, ctx.authUser, ctx.organizationId, 'templates.create');

    const name = asString(input.name).trim();
    if (!name) throw new Error('Un nom est requis pour créer un template.');
    const kind = input.kind === 'LANDING_PAGE' ? 'LANDING_PAGE' : 'EMAIL';

    const document = validateBlockDocument(buildBlockDocument(input));
    // A blank canvas is a valid document, but the assistant must not create an EMPTY draft in the person's name.
    if (document.blocks.length === 0) throw new Error('Le brouillon proposé ne contient aucun bloc.');
    const category = asString(input.category) || undefined;

    if (kind === 'EMAIL') {
      const subject = asString(input.subject) || name;
      const template = await this.emailTemplates.create(ctx.organizationId, ctx.authUser.sub, { name, subject, category, contentType: 'HTML', editorMode: 'VISUAL', blocks: document as unknown as Record<string, unknown> });
      return { templateId: template.id, kind, name, blocksCount: document.blocks.length, editPath: `/email-templates/${template.id}` };
    }

    const template = await this.pageTemplates.create(ctx.organizationId, ctx.authUser.sub, { name, category, contentType: 'HTML', editorMode: 'VISUAL', blocks: document as unknown as Record<string, unknown> });
    return { templateId: template.id, kind, name, blocksCount: document.blocks.length, editPath: `/page-templates/${template.id}` };
  }
}
