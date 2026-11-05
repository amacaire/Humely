import { createHash } from 'node:crypto';
import { renderEmailHtml, renderEmailText } from './email-kit';
import { simulationAddress } from './simulation-domain';
import type { LibraryTemplateDefinition, TemplateContext } from './types';

/** Everything the database needs for one library template, computed from its definition (pure). */
export interface MaterializedTemplate {
  def: LibraryTemplateDefinition;
  senderEmail: string;
  replyTo: string;
  emailHtml: string;
  emailText: string;
  contentHash: string;
  library: Record<string, unknown>;
}

const key = (slug: string) => slug.replace(/[^a-z0-9]/gi, '').toUpperCase();

export function materialize(def: LibraryTemplateDefinition, ctx: TemplateContext): MaterializedTemplate {
  const senderEmail = simulationAddress(ctx.domain, def.sender.subdomain, def.sender.local);
  const replyTo = simulationAddress(ctx.domain, def.sender.subdomain, def.sender.replyToLocal ?? def.sender.local);
  const emailHtml = renderEmailHtml(def.email);
  const emailText = renderEmailText(def.email);
  const contentHash = createHash('sha256').update(JSON.stringify({ def, senderEmail, emailHtml, emailText })).digest('hex').slice(0, 32);
  const library = {
    slug: def.slug,
    description: def.description,
    libraryVersion: def.version,
    libraryCategory: def.libraryCategory,
    motivations: def.motivations,
    targetAudience: def.targetAudience,
    estimatedMinutes: def.estimatedMinutes,
    learningObjectiveKeys: def.learningObjectiveKeys,
    learningObjectives: def.curated.learningObjectives,
    preheader: def.email.preheader,
    replyTo,
    senderAddress: senderEmail,
    emailText,
    documentName: def.landing.documentName ?? null,
    redFlagCount: def.curated.redFlags.length,
    riskSignals: def.riskSignals,
    retest: def.retest,
    qualityScore: def.qualityScore,
    simulationDomain: ctx.domain,
    recommendation: def.curated.recommendation,
    contentHash,
    // Curated learning content (red flags, quiz with answer key…): admin/engine only, never sent to tenants' lists.
    teachable: { key: key(def.slug), version: def.version, locale: 'fr', ...def.curated },
  };
  return { def, senderEmail, replyTo, emailHtml, emailText, contentHash, library };
}

/** What a tenant may see of a library snapshot: card metadata, no answer key and no clue text. */
export function publicLibrary(library: unknown): Record<string, unknown> {
  if (!library || typeof library !== 'object') return {};
  const { teachable: _teachable, emailText: _emailText, ...rest } = library as Record<string, unknown>;
  void _teachable;
  void _emailText;
  return rest;
}
