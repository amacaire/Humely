import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, pageTemplates, scenarios, scenarioVersions } from '../db/schema';
import { ensureSubmittable, escapeHtml, neuterFormActions, sanitizeTemplateHtmlAllowingStyle } from '../common/html-sanitizer';
import { renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from '../common/template-renderer';
import { wrapLandingDocument } from '../library/landing-css';
import { collectAssetIds, validateBlockDocument } from '../common/template-compiler/block-schema';
import { renderBlocksToLandingHtml } from '../common/template-compiler/blocks-renderer';
import { StudioService } from '../studio/studio.service';
import { CreatePageTemplateDto, UpdatePageTemplateDto } from './dto';
import { journeyWarnings, nextPageProblem } from './page-journey';

type EditorMode = 'HTML' | 'VISUAL';

@Injectable()
export class PageTemplatesService {
  constructor(private readonly database: DatabaseService, private readonly studio: StudioService) {}

  /**
   * VISUAL mode: `body` is never taken from the client — it is always recomputed here from
   * `blocks` (validated, then rendered, then still run through the same sanitizer as HTML mode as
   * defense in depth). This is what makes `blocks` the actual source of truth for a visual
   * template (spec: reopening the editor must not need to reverse-engineer it from HTML) while
   * `body` stays what every existing reader (render/preview/campaign send) already expects.
   */
  private sanitizeBody(input: Pick<CreatePageTemplateDto, 'contentType' | 'body' | 'editorMode' | 'blocks'>): { body: string; editorMode: EditorMode; blocks: unknown } {
    const editorMode: EditorMode = input.editorMode === 'VISUAL' ? 'VISUAL' : 'HTML';
    try {
      if (editorMode === 'VISUAL') {
        const doc = validateBlockDocument(input.blocks);
        // Landing pages are served by this API itself: an asset is a root-relative /studio-assets/<id> (no base needed).
        return { body: sanitizeTemplateHtmlAllowingStyle(renderBlocksToLandingHtml(doc)), editorMode, blocks: doc };
      }
      if (input.contentType !== 'HTML') return { body: input.body ?? '', editorMode, blocks: null };
      // Unlike e-mail, a landing page always renders in a real browser (the preview iframe, or the
      // served page itself) — a <style> block, including media queries and :hover, just works. No
      // CSS inlining step is needed; keeping it intact (instead of the old sanitizeTemplateHtml,
      // which discarded <style> entirely) is the whole fix here.
      return { body: sanitizeTemplateHtmlAllowingStyle(input.body ?? ''), editorMode, blocks: null };
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  /**
   * Renders an ALREADY-STORED template for the "Aperçu" button and the picker thumbnails — unlike
   * PreviewController (draft content that hasn't been validated yet, still run through
   * sanitizeTemplateHtml), this trusts the body exactly as it was sanitized at write time. That
   * matters for a system template imported with the wider sanitizeImportedTemplateHtml (its own
   * <style>/<head> — see library/imported/README.md): re-running the strict tenant sanitizer here
   * would strip that CSS right back out, even though it was safe to store in the first place.
   */
  async renderPreview(organizationId: string, id: string) {
    return this.render(await this.get(organizationId, id));
  }

  /** Platform-admin equivalent (no organization context): renders a SYSTEM template for the admin gallery. */
  async renderSystemPreview(id: string) {
    return this.render(await this.requireSystemTemplate(id));
  }

  private render(template: { name: string; contentType: 'PLAINTEXT' | 'HTML'; body: string }) {
    const rawBody = template.contentType === 'PLAINTEXT' ? escapeHtml(template.body).replace(/\n/g, '<br/>') : template.body;
    const rendered = renderTemplate(rawBody, SAMPLE_TEMPLATE_VARIABLES);
    const withInertForm = neuterFormActions(ensureSubmittable(rendered, '#'), '#');
    return { html: wrapLandingDocument({ title: template.name, body: withInertForm }) };
  }

  /** How many campaigns (any status) have ever used each of these templates — a cheap signal that costs nothing beyond an existing
   * foreign key.
   * `organizationId`: the campaigns of THAT organisation only (a shared platform template is used by every tenant: counting all of
   * them told each organisation how many campaigns the others ran with it); `null` = the platform admin's global count. */
  private async withUsageCounts<T extends { id: string }>(rows: T[], organizationId: string | null): Promise<(T & { usageCount: number })[]> {
    if (rows.length === 0) return [];
    const counts = await this.database.client
      .select({ templateId: campaigns.landingPageTemplateId, count: sql<number>`count(*)` })
      .from(campaigns)
      .where(and(inArray(campaigns.landingPageTemplateId, rows.map((r) => r.id)), organizationId ? eq(campaigns.organizationId, organizationId) : undefined))
      .groupBy(campaigns.landingPageTemplateId);
    const byId = new Map(counts.map((c) => [c.templateId, Number(c.count)]));
    return rows.map((row) => ({ ...row, usageCount: byId.get(row.id) ?? 0 }));
  }

  /** `activeOnly` excludes draft (own) templates — used when picking a template for a campaign,
   * as opposed to the library view where an organization should still see/manage its own drafts. */
  async list(organizationId: string, activeOnly = false) {
    const ownVisibility = activeOnly
      ? and(eq(pageTemplates.organizationId, organizationId), eq(pageTemplates.isActive, true))
      : eq(pageTemplates.organizationId, organizationId);

    const rows = await this.database.client
      .select()
      .from(pageTemplates)
      .where(or(and(isNull(pageTemplates.organizationId), eq(pageTemplates.isActive, true)), ownVisibility))
      .orderBy(desc(pageTemplates.createdAt));
    return this.withUsageCounts(rows, organizationId);
  }

  async get(organizationId: string, id: string) {
    const [template] = await this.database.client
      .select()
      .from(pageTemplates)
      .where(
        and(
          eq(pageTemplates.id, id),
          or(
            and(isNull(pageTemplates.organizationId), eq(pageTemplates.isActive, true)),
            eq(pageTemplates.organizationId, organizationId),
          ),
        ),
      );

    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    return template;
  }

  /** Every Studio asset a visual document refers to must belong to the organisation (or the platform): never another tenant's. */
  private async assertAssets(organizationId: string, blocks: unknown) {
    if (blocks) await this.studio.assertAssetsAccessible(organizationId, collectAssetIds(blocks as Parameters<typeof collectAssetIds>[0]));
  }

  async create(organizationId: string, userId: string, input: CreatePageTemplateDto) {
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    await this.assertAssets(organizationId, blocks);
    const [created] = await this.database.client
      .insert(pageTemplates)
      .values({
        organizationId,
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        isActive: input.isActive ?? true,
        language: input.language ?? 'fr',
        createdBy: userId,
      })
      .returning();
    return created;
  }

  /** Copies an already-stored template's content verbatim — used only by duplicate()/translate()/
   * adminTranslate(), whose source `body` was already sanitized once, by whichever sanitizer was
   * appropriate when it was first saved (the narrow tenant one, or the wider one sanitizeImportedTemplateHtml
   * uses for library/imported/ content at seed time — see that function's own doc comment). Routing it back
   * through sanitizeBody()'s tenant-only allowlist here would silently strip presentational CSS the wider
   * sanitizer allowed (position, overflow, min-height, per-side border-top/left/right/bottom…), visibly
   * breaking the copy's layout even though the source template itself renders correctly — e.g. duplicating
   * an imported system template like "Bitwarden" used to produce a copy with a collapsed layout. Same trust
   * boundary create()/renderPreview() already document: a stored body is sanitized at write time, never
   * again on read or copy. */
  private async insertTrustedCopy(
    organizationId: string | null,
    userId: string,
    input: { name: string; description?: string; category?: string; contentType: 'PLAINTEXT' | 'HTML'; body: string; editorMode: EditorMode; blocks: unknown; language?: string },
  ) {
    const [created] = await this.database.client
      .insert(pageTemplates)
      .values({
        organizationId,
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body: input.body,
        editorMode: input.editorMode,
        blocks: input.blocks,
        isActive: true,
        language: input.language ?? 'fr',
        createdBy: userId,
      })
      .returning();
    return created;
  }

  /** `templates.edit_org` can modify any template belonging to the organization; a caller with
   * only `templates.edit_own` may modify solely the templates they themselves created. */
  private assertCanEdit(actorId: string, actorPermissions: string[], template: { createdBy: string | null }) {
    if (actorPermissions.includes('templates.edit_org')) return;
    if (actorPermissions.includes('templates.edit_own') && template.createdBy === actorId) return;
    throw new ForbiddenException("Vous ne pouvez modifier que vos propres templates.");
  }

  async update(organizationId: string, actorId: string, actorPermissions: string[], id: string, input: UpdatePageTemplateDto) {
    const [existing] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    this.assertCanEdit(actorId, actorPermissions, existing);
    this.studio.assertNoConflict(existing.updatedAt, input.baseUpdatedAt);

    const { body, editorMode, blocks } = this.sanitizeBody(input);
    await this.assertAssets(organizationId, blocks);
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        isActive: input.isActive ?? existing.isActive,
        language: input.language ?? existing.language,
        updatedAt: new Date(),
      })
      // The same check, inside the UPDATE: a save that raced this one and landed first leaves 0 rows here, not a lost update.
      .where(and(eq(pageTemplates.id, id), input.baseUpdatedAt ? sql`date_trunc('milliseconds', ${pageTemplates.updatedAt}) = ${existing.updatedAt.toISOString()}::timestamp` : undefined))
      .returning();
    if (!updated) this.studio.throwConflict(new Date());
    await this.studio.recordAutoVersion('page', organizationId, actorId, updated, existing.blocks, updated.blocks);
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    await this.assertDeletable(id);
    await this.database.client.delete(pageTemplates).where(eq(pageTemplates.id, id));
    await this.studio.onTemplateDeleted('page', id);
    return { id, deleted: true };
  }

  /** campaigns/scenarios/scenario_versions all hold a plain FK to this table with no cascade (deliberately —
   * a launched campaign must keep showing exactly what it sent, see campaigns.landingPageTemplateId's own doc
   * comment), so deleting a referenced row would otherwise surface as a raw, unhandled Postgres foreign-key
   * violation ("Une erreur inattendue est survenue") instead of the actionable message this throws. Checked
   * for both a tenant's own template (only ever referenced by that org's own campaigns/CUSTOM scenarios) and a
   * system one (referenced by campaigns and scenarios across every organization) — same id, same three tables. */
  private async assertDeletable(id: string) {
    const [[campaignRow], [scenarioRow], [versionRow]] = await Promise.all([
      this.database.client.select({ value: count() }).from(campaigns).where(eq(campaigns.landingPageTemplateId, id)),
      this.database.client.select({ value: count() }).from(scenarios).where(eq(scenarios.landingPageTemplateId, id)),
      this.database.client.select({ value: count() }).from(scenarioVersions).where(eq(scenarioVersions.landingPageTemplateId, id)),
    ]);
    const campaignUsage = Number(campaignRow?.value ?? 0);
    const scenarioUsage = Number(scenarioRow?.value ?? 0) + Number(versionRow?.value ?? 0);
    if (campaignUsage === 0 && scenarioUsage === 0) return;
    const parts = [
      campaignUsage > 0 ? `${campaignUsage} campagne${campaignUsage > 1 ? 's' : ''}` : null,
      scenarioUsage > 0 ? `${scenarioUsage > 1 ? 'des scénarios' : 'un scénario'}` : null,
    ].filter(Boolean);
    throw new ForbiddenException(`Ce template est utilisé par ${parts.join(' et ')} et ne peut pas être supprimé — désactivez-le à la place pour qu'il reste disponible pour l'historique.`);
  }

  /** See EmailTemplatesService.importCopy: the reseller's library push, a template of another organisation of the same account copied into this one. */
  async importCopy(organizationId: string, userId: string, source: { name: string; description: string; category: string; contentType: 'PLAINTEXT' | 'HTML'; body: string; editorMode: EditorMode; blocks: unknown; language: string }) {
    return this.insertTrustedCopy(organizationId, userId, source);
  }

  async duplicate(organizationId: string, userId: string, id: string) {
    const source = await this.get(organizationId, id);
    return this.insertTrustedCopy(organizationId, userId, {
      name: `${source.name} (copie)`.slice(0, 255),
      description: source.description,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
      editorMode: source.editorMode,
      blocks: source.blocks,
      language: source.language,
    });
  }

  /** Like duplicate(), but marks the copy as a translation of the source and switches its
   * language — the source content is copied as-is for the caller to translate by hand, not run
   * through any automatic translation. */
  async translate(organizationId: string, userId: string, id: string, language: string) {
    const source = await this.get(organizationId, id);
    const created = await this.insertTrustedCopy(organizationId, userId, {
      name: source.name,
      description: source.description,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
      editorMode: source.editorMode,
      blocks: source.blocks,
      language,
    });
    const [linked] = await this.database.client
      .update(pageTemplates)
      .set({ translationOfId: source.id })
      .where(eq(pageTemplates.id, created.id))
      .returning();
    return linked;
  }

  // --- Platform-admin surface (Humely staff managing the system library) ---

  async adminList() {
    const rows = await this.database.client
      .select()
      .from(pageTemplates)
      .where(isNull(pageTemplates.organizationId))
      .orderBy(desc(pageTemplates.createdAt));
    return this.withUsageCounts(rows, null);
  }

  async adminCreate(userId: string, input: CreatePageTemplateDto) {
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [created] = await this.database.client
      .insert(pageTemplates)
      .values({
        organizationId: null,
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        language: input.language ?? 'fr',
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async adminUpdate(id: string, input: CreatePageTemplateDto) {
    const template = await this.requireSystemTemplate(id);
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({
        name: input.name,
        description: input.description ?? '',
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        language: input.language ?? template.language,
        updatedAt: new Date(),
      })
      .where(eq(pageTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminSetActive(id: string, isActive: boolean) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(pageTemplates.id, template.id))
      .returning();
    return updated;
  }

  /**
   * Makes the page `nextId` the one shown after `id`'s form is submitted (or removes the link with null). A journey is two pages: the
   * rules are in page-journey.ts. The campaigns already created are not affected — each froze its own pages at creation — only the ones
   * created from now on follow the link. Returns the updated page and warnings about what will probably look wrong (never a refusal:
   * the HTML belongs to the admin).
   */
  async adminLinkNextPage(id: string, nextId: string | null) {
    const source = await this.requireSystemTemplate(id);
    let warnings: string[] = [];
    if (nextId !== null) {
      const [target] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, nextId));
      const [asSecond] = await this.database.client.select({ id: pageTemplates.id }).from(pageTemplates).where(eq(pageTemplates.nextPageTemplateId, source.id)).limit(1);
      const problem = nextPageProblem(source.id, target ?? null, Boolean(asSecond));
      if (problem) throw new BadRequestException(problem);
      warnings = journeyWarnings(source, target);
    }
    const [updated] = await this.database.client
      .update(pageTemplates)
      .set({ nextPageTemplateId: nextId, updatedAt: new Date() })
      .where(eq(pageTemplates.id, source.id))
      .returning();
    return { ...updated, warnings };
  }

  async adminDelete(id: string) {
    await this.requireSystemTemplate(id);
    await this.assertDeletable(id);
    await this.database.client.delete(pageTemplates).where(eq(pageTemplates.id, id));
    return { id, deleted: true };
  }

  async adminTranslate(userId: string, id: string, language: string) {
    const source = await this.requireSystemTemplate(id);
    const created = await this.insertTrustedCopy(null, userId, {
      name: source.name,
      description: source.description,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
      editorMode: source.editorMode,
      blocks: source.blocks,
      language,
    });
    const [linked] = await this.database.client
      .update(pageTemplates)
      .set({ translationOfId: source.id })
      .where(eq(pageTemplates.id, created.id))
      .returning();
    return linked;
  }

  private async requireSystemTemplate(id: string) {
    const [template] = await this.database.client.select().from(pageTemplates).where(eq(pageTemplates.id, id));
    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    if (template.organizationId !== null) {
      throw new ForbiddenException("Ce template appartient à une organisation cliente.");
    }
    return template;
  }
}
