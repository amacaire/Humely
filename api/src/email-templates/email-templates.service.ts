import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, emailTemplates, scenarios, scenarioVersions } from '../db/schema';
import { escapeHtml, sanitizeTemplateHtmlAllowingStyle } from '../common/html-sanitizer';
import { compileEmailHtml } from '../common/template-compiler/email-compiler';
import { validateBlockDocument } from '../common/template-compiler/block-schema';
import { renderBlocksToEmailHtml } from '../common/template-compiler/blocks-renderer';
import { renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from '../common/template-renderer';
import { EmailService } from '../campaigns/email.service';
import { SmtpConfigService } from '../smtp/smtp-config.service';
import { CreateEmailTemplateDto } from './dto';

type EditorMode = 'HTML' | 'VISUAL';

@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly emailService: EmailService,
    private readonly smtpConfigService: SmtpConfigService,
  ) {}

  /** Same reasoning as PageTemplatesService.sanitizeBody: for a VISUAL template, `body` is always
   * recomputed here from `blocks`, never taken from the client. */
  private sanitizeBody(input: Pick<CreateEmailTemplateDto, 'contentType' | 'body' | 'editorMode' | 'blocks'>): { body: string; editorMode: EditorMode; blocks: unknown } {
    const editorMode: EditorMode = input.editorMode === 'VISUAL' ? 'VISUAL' : 'HTML';
    try {
      if (editorMode === 'VISUAL') {
        const doc = validateBlockDocument(input.blocks);
        return { body: sanitizeTemplateHtmlAllowingStyle(compileEmailHtml(renderBlocksToEmailHtml(doc))), editorMode, blocks: doc };
      }
      if (input.contentType !== 'HTML') return { body: input.body ?? '', editorMode, blocks: null };
      // Kept as the editable source (a pasted <style> block survives here) — see renderPreview/render
      // for where it actually gets compiled (CSS inlined) for display/send.
      return { body: sanitizeTemplateHtmlAllowingStyle(input.body ?? ''), editorMode, blocks: null };
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
  }

  /** Same reasoning as PageTemplatesService.renderPreview: an already-stored e-mail is trusted as
   * sanitized at write time, never re-run through the strict tenant sanitizer here. */
  async renderPreview(organizationId: string, id: string) {
    return this.render(await this.get(organizationId, id));
  }

  /** Platform-admin equivalent (no organization context): renders a SYSTEM template for the admin gallery. */
  async renderSystemPreview(id: string) {
    return this.render(await this.requireSystemTemplate(id));
  }

  /** Temporary admin tool: renders a system template exactly as renderSystemPreview does and ships it to
   * whichever address the admin is checking right now — a one-click way to see a real inbox render instead
   * of only the in-app iframe preview. There's no organization context to send "as," so it borrows any
   * organization's already-verified-working SMTP (see SmtpConfigService.findAnyWorkingOrganizationId); the
   * recipient sees that organization's sending identity, which is fine for an internal spot-check. */
  async sendSystemTemplateTest(id: string, to: string) {
    const { html, subject } = await this.renderSystemPreview(id);
    const organizationId = await this.smtpConfigService.findAnyWorkingOrganizationId();
    if (!organizationId) {
      throw new BadRequestException("Aucune configuration SMTP vérifiée n'est disponible pour envoyer ce test.");
    }
    await this.emailService.sendTransactional({
      organizationId,
      to,
      subject: `[Aperçu Humely] ${subject}`,
      html,
      text: `Aperçu du modèle « ${subject} » — ouvrez cet e-mail dans un client qui affiche le HTML.`,
    });
    return { sent: true };
  }

  private render(template: { subject: string; contentType: 'PLAINTEXT' | 'HTML'; body: string }) {
    const rawBody = template.contentType === 'PLAINTEXT' ? escapeHtml(template.body).replace(/\n/g, '<br/>') : compileEmailHtml(template.body);
    return { html: renderTemplate(rawBody, SAMPLE_TEMPLATE_VARIABLES), subject: renderTemplate(template.subject, SAMPLE_TEMPLATE_VARIABLES) };
  }

  /** How many campaigns have ever used each of these templates — see the identical note on
   * PageTemplatesService.withUsageCounts. */
  private async withUsageCounts<T extends { id: string }>(rows: T[]): Promise<(T & { usageCount: number })[]> {
    if (rows.length === 0) return [];
    const counts = await this.database.client
      .select({ templateId: campaigns.emailTemplateId, count: sql<number>`count(*)` })
      .from(campaigns)
      .where(inArray(campaigns.emailTemplateId, rows.map((r) => r.id)))
      .groupBy(campaigns.emailTemplateId);
    const byId = new Map(counts.map((c) => [c.templateId, Number(c.count)]));
    return rows.map((row) => ({ ...row, usageCount: byId.get(row.id) ?? 0 }));
  }

  /** `activeOnly` excludes draft (own) templates — used when picking a template for a campaign,
   * as opposed to the library view where an organization should still see/manage its own drafts. */
  async list(organizationId: string, activeOnly = false) {
    const ownVisibility = activeOnly
      ? and(eq(emailTemplates.organizationId, organizationId), eq(emailTemplates.isActive, true))
      : eq(emailTemplates.organizationId, organizationId);

    const rows = await this.database.client
      .select()
      .from(emailTemplates)
      .where(or(and(isNull(emailTemplates.organizationId), eq(emailTemplates.isActive, true)), ownVisibility))
      .orderBy(desc(emailTemplates.createdAt));
    return this.withUsageCounts(rows);
  }

  async get(organizationId: string, id: string) {
    const [template] = await this.database.client
      .select()
      .from(emailTemplates)
      .where(
        and(
          eq(emailTemplates.id, id),
          or(
            and(isNull(emailTemplates.organizationId), eq(emailTemplates.isActive, true)),
            eq(emailTemplates.organizationId, organizationId),
          ),
        ),
      );

    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    return template;
  }

  async create(organizationId: string, userId: string, input: CreateEmailTemplateDto) {
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [created] = await this.database.client
      .insert(emailTemplates)
      .values({
        organizationId,
        name: input.name,
        subject: input.subject,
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
   * uses for library/imported/ content at seed time — see that function's own doc comment, and the identical
   * reasoning on PageTemplatesService.insertTrustedCopy). Routing it back through sanitizeBody()'s tenant-only
   * allowlist here would silently strip presentational CSS the wider sanitizer allowed, visibly breaking the
   * copy's layout even though the source template itself renders correctly. */
  private async insertTrustedCopy(
    organizationId: string | null,
    userId: string,
    input: { name: string; subject: string; category?: string; contentType: 'PLAINTEXT' | 'HTML'; body: string; editorMode: EditorMode; blocks: unknown; language?: string },
  ) {
    const [created] = await this.database.client
      .insert(emailTemplates)
      .values({
        organizationId,
        name: input.name,
        subject: input.subject,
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

  async update(organizationId: string, actorId: string, actorPermissions: string[], id: string, input: CreateEmailTemplateDto) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    this.assertCanEdit(actorId, actorPermissions, existing);

    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        isActive: input.isActive ?? existing.isActive,
        language: input.language ?? existing.language,
        updatedAt: new Date(),
      })
      .where(eq(emailTemplates.id, id))
      .returning();
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    await this.assertDeletable(id);
    await this.database.client.delete(emailTemplates).where(eq(emailTemplates.id, id));
    return { id, deleted: true };
  }

  /** Same reasoning as PageTemplatesService.assertDeletable: campaigns/scenarios/scenario_versions all hold a
   * plain, non-cascading FK to this table (a launched campaign must keep showing exactly what it sent), so an
   * in-use template would otherwise fail deletion with a raw, unhandled Postgres foreign-key violation instead
   * of an actionable message. */
  private async assertDeletable(id: string) {
    const [[campaignRow], [scenarioRow], [versionRow]] = await Promise.all([
      this.database.client.select({ value: count() }).from(campaigns).where(eq(campaigns.emailTemplateId, id)),
      this.database.client.select({ value: count() }).from(scenarios).where(eq(scenarios.emailTemplateId, id)),
      this.database.client.select({ value: count() }).from(scenarioVersions).where(eq(scenarioVersions.emailTemplateId, id)),
    ]);
    const campaignUsage = Number(campaignRow?.value ?? 0);
    const scenarioUsage = Number(scenarioRow?.value ?? 0) + Number(versionRow?.value ?? 0);
    if (campaignUsage === 0 && scenarioUsage === 0) return;
    const parts = [
      campaignUsage > 0 ? `${campaignUsage} campagne${campaignUsage > 1 ? 's' : ''}` : null,
      scenarioUsage > 0 ? `${scenarioUsage > 1 ? 'des scénarios' : 'un scénario'}` : null,
    ].filter(Boolean);
    throw new ForbiddenException(`Ce modèle est utilisé par ${parts.join(' et ')} et ne peut pas être supprimé — désactivez-le à la place pour qu'il reste disponible pour l'historique.`);
  }

  /**
   * A copy of a template that belongs to ANOTHER organisation of the same account, written into this one (the reseller's library push,
   * portfolio/portfolio-library.service.ts). The caller has already proven the source is theirs and that they may create here; the content was
   * sanitised when the source was written, so it is copied as it is (insertTrustedCopy's reasoning). Same name, no "(copie)": it is the client's own.
   */
  async importCopy(organizationId: string, userId: string, source: { name: string; subject: string; category: string; contentType: 'PLAINTEXT' | 'HTML'; body: string; editorMode: EditorMode; blocks: unknown; language: string }) {
    return this.insertTrustedCopy(organizationId, userId, source);
  }

  async duplicate(organizationId: string, userId: string, id: string) {
    const source = await this.get(organizationId, id);
    return this.insertTrustedCopy(organizationId, userId, {
      name: `${source.name} (copie)`,
      subject: source.subject,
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
      subject: source.subject,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
      editorMode: source.editorMode,
      blocks: source.blocks,
      language,
    });
    const [linked] = await this.database.client
      .update(emailTemplates)
      .set({ translationOfId: source.id })
      .where(eq(emailTemplates.id, created.id))
      .returning();
    return linked;
  }

  // --- Platform-admin surface ---

  async adminList() {
    const rows = await this.database.client
      .select()
      .from(emailTemplates)
      .where(isNull(emailTemplates.organizationId))
      .orderBy(desc(emailTemplates.createdAt));
    return this.withUsageCounts(rows);
  }

  async adminCreate(userId: string, input: CreateEmailTemplateDto) {
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [created] = await this.database.client
      .insert(emailTemplates)
      .values({
        organizationId: null,
        name: input.name,
        subject: input.subject,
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

  async adminUpdate(id: string, input: CreateEmailTemplateDto) {
    const template = await this.requireSystemTemplate(id);
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({
        name: input.name,
        subject: input.subject,
        category: input.category ?? 'Général',
        contentType: input.contentType,
        body,
        editorMode,
        blocks,
        language: input.language ?? template.language,
        updatedAt: new Date(),
      })
      .where(eq(emailTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminSetActive(id: string, isActive: boolean) {
    const template = await this.requireSystemTemplate(id);
    const [updated] = await this.database.client
      .update(emailTemplates)
      .set({ isActive, updatedAt: new Date() })
      .where(eq(emailTemplates.id, template.id))
      .returning();
    return updated;
  }

  async adminDelete(id: string) {
    await this.requireSystemTemplate(id);
    await this.assertDeletable(id);
    await this.database.client.delete(emailTemplates).where(eq(emailTemplates.id, id));
    return { id, deleted: true };
  }

  async adminTranslate(userId: string, id: string, language: string) {
    const source = await this.requireSystemTemplate(id);
    const created = await this.insertTrustedCopy(null, userId, {
      name: source.name,
      subject: source.subject,
      category: source.category,
      contentType: source.contentType,
      body: source.body,
      editorMode: source.editorMode,
      blocks: source.blocks,
      language,
    });
    const [linked] = await this.database.client
      .update(emailTemplates)
      .set({ translationOfId: source.id })
      .where(eq(emailTemplates.id, created.id))
      .returning();
    return linked;
  }

  private async requireSystemTemplate(id: string) {
    const [template] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!template) {
      throw new NotFoundException('Template introuvable.');
    }
    if (template.organizationId !== null) {
      throw new ForbiddenException("Ce template appartient à une organisation cliente.");
    }
    return template;
  }
}
