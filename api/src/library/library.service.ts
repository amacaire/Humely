import { Injectable, NotFoundException } from '@nestjs/common';
import { and, eq, inArray, isNull } from 'drizzle-orm';
import { ensureSubmittable, neuterFormActions, sanitizeTemplateHtmlAllowingStyle } from '../common/html-sanitizer';
import { renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from '../common/template-renderer';
import { DatabaseService } from '../db/database.service';
import { pageTemplates, scenarioTags, scenarios, scenarioVersions, tags } from '../db/schema';
import type { CuratedContent } from '../learning/engine';
import { wrapLandingDocument } from './landing-css';

type LibraryJson = Partial<{
  libraryCategory: string; motivations: string[]; targetAudience: string; estimatedMinutes: number; learningObjectives: string[];
  preheader: string; replyTo: string; senderAddress: string; emailText: string; documentName: string | null; redFlagCount: number;
  riskSignals: string[]; retest: unknown; recommendation: string; libraryVersion: number; qualityScore: number; teachable: CuratedContent;
}>;

@Injectable()
export class LibraryService {
  constructor(private readonly database: DatabaseService) {}

  /** Published platform templates as library cards (no clue text, no answer key) — every global
   * PUBLISHED scenario, whether it came from the curated seed library or was authored and
   * published by a Humely admin through /admin/scenarios. The slug (assigned on first publish,
   * see ScenariosService.publish) is carried through as a stable identifier, not a visibility
   * gate: a scenario is listed here purely because it's global and published. */
  async list() {
    const rows = await this.database.client
      .select()
      .from(scenarios)
      .where(and(isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')));
    // What the person will actually receive, in two lines: the subject and who it comes from (of the published version, merge fields filled with the sample person as in the preview).
    const versionIds = rows.map((r) => r.publishedVersionId).filter((v): v is string => Boolean(v));
    const versionRows = versionIds.length
      ? await this.database.client.select({ id: scenarioVersions.id, subject: scenarioVersions.subject, senderName: scenarioVersions.senderName }).from(scenarioVersions).where(inArray(scenarioVersions.id, versionIds))
      : [];
    const sample = { ...SAMPLE_TEMPLATE_VARIABLES, first_name: 'Camille' };
    const tagRows = rows.length
      ? await this.database.client.select({ scenarioId: scenarioTags.scenarioId, name: tags.name }).from(scenarioTags).innerJoin(tags, eq(tags.id, scenarioTags.tagId)).where(inArray(scenarioTags.scenarioId, rows.map((r) => r.id)))
      : [];
    return rows
      .map((row) => {
        const lib = (row.library ?? {}) as LibraryJson;
        return {
          id: row.id,
          slug: row.slug,
          name: row.name,
          description: (row.library as { description?: string })?.description ?? '',
          subject: (() => { const v = versionRows.find((x) => x.id === row.publishedVersionId); return v ? renderTemplate(v.subject, sample).trim() : null; })(),
          senderName: versionRows.find((x) => x.id === row.publishedVersionId)?.senderName ?? null,
          category: row.category,
          libraryCategory: lib.libraryCategory ?? 'General',
          difficulty: row.difficulty,
          channel: row.channel,
          estimatedMinutes: lib.estimatedMinutes ?? null,
          objective: row.objective,
          learningObjectives: lib.learningObjectives ?? [],
          redFlagCount: lib.redFlagCount ?? (Array.isArray(row.redFlags) ? row.redFlags.length : 0),
          motivations: lib.motivations ?? [],
          targetAudience: lib.targetAudience ?? null,
          tags: tagRows.filter((t) => t.scenarioId === row.id).map((t) => t.name),
          recommended: row.isRecommended,
          version: lib.libraryVersion ?? 1,
          landingPageTemplateId: row.landingPageTemplateId,
          trainingId: row.trainingId,
          riskSignals: lib.riskSignals ?? [],
          publishedAt: row.publishedAt,
        };
      })
      .sort((a, b) => Number(b.recommended) - Number(a.recommended) || a.libraryCategory.localeCompare(b.libraryCategory) || a.name.localeCompare(b.name));
  }

  /** The landing page as served (stylesheet included) with an inert form: nothing can be submitted
   * from a preview. Uses the style-preserving sanitizer (same one PageTemplatesService.render uses
   * for its own "Aperçu") — the curated seed pages carry no <style> of their own (styled entirely
   * by wrapLandingDocument's base sheet, via the hx-* class convention) so this is a no-op for
   * them, but an admin-authored page built in the HTML editor keeps its own CSS instead of being
   * stripped down to unstyled text. */
  private async renderLanding(pageId: string | null, sample: typeof SAMPLE_TEMPLATE_VARIABLES): Promise<string | null> {
    if (!pageId) return null;
    const [page] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, pageId));
    if (!page) return null;
    const body = neuterFormActions(ensureSubmittable(renderTemplate(sanitizeTemplateHtmlAllowingStyle(page.body), sample), '#'), '#');
    return wrapLandingDocument({ title: page.name, body });
  }

  /** Card thumbnail. `view` 'landing' (the default, as before): the landing page, falling back to the e-mail when a template has no page; 'email': the e-mail itself — what the person receives. */
  async thumbnail(id: string, view: 'landing' | 'email' = 'landing') {
    const [scenario] = await this.database.client.select().from(scenarios).where(and(eq(scenarios.id, id), isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')));
    if (!scenario?.publishedVersionId) throw new NotFoundException('Template introuvable.');
    const [version] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, scenario.publishedVersionId));
    if (!version) throw new NotFoundException('Template introuvable.');
    const sample = { ...SAMPLE_TEMPLATE_VARIABLES, first_name: 'Camille' };
    const emailHtml = renderTemplate(version.bodyHtml, sample).replaceAll('{{link}}', '#');
    const html = view === 'email' ? emailHtml : (await this.renderLanding(version.landingPageTemplateId, sample)) ?? emailHtml;
    return { html };
  }

  /** Everything needed to look at a template without launching anything. Read-only, tenant-safe (global content only). */
  async preview(id: string) {
    const [scenario] = await this.database.client.select().from(scenarios).where(and(eq(scenarios.id, id), isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')));
    if (!scenario?.publishedVersionId) throw new NotFoundException('Template introuvable.');
    const [version] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, scenario.publishedVersionId));
    if (!version) throw new NotFoundException('Template introuvable.');
    const lib = (version.library ?? {}) as LibraryJson;

    const sample = { ...SAMPLE_TEMPLATE_VARIABLES, first_name: 'Camille' };
    const emailHtml = renderTemplate(version.bodyHtml, sample).replaceAll('{{link}}', '#');
    const emailText = lib.emailText ? renderTemplate(lib.emailText, sample).replaceAll('{{link}}', '(lien de la simulation)') : null;

    const landingHtml = await this.renderLanding(version.landingPageTemplateId, sample);

    const teachable = lib.teachable;
    return {
      id: scenario.id,
      name: scenario.name,
      version: lib.libraryVersion ?? 1,
      email: { subject: renderTemplate(version.subject, sample), preheader: lib.preheader ?? '', senderName: version.senderName, senderAddress: version.senderEmail, replyTo: lib.replyTo ?? null, html: emailHtml, text: emailText },
      landing: landingHtml ? { html: landingHtml, documentName: lib.documentName ?? null } : null,
      // Clue texts help a customer understand the scenario; the quiz answer key stays server-side.
      redFlags: (teachable?.redFlags ?? []).map((f) => ({ code: f.code, where: f.where, severity: f.severity, subtle: Boolean(f.subtle), label: f.label, description: f.description, recommendedAction: f.recommendedAction })),
      learningObjectives: lib.learningObjectives ?? [],
      recommendation: lib.recommendation ?? null,
      riskSignals: lib.riskSignals ?? [],
      retest: lib.retest ?? null,
    };
  }
}
