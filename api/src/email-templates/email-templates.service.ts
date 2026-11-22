import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, count, desc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { auditLogs, campaigns, emailTemplates, organizationMembers, scenarios, scenarioVersions, users } from '../db/schema';
import { escapeHtml, sanitizeTemplateHtmlAllowingStyle } from '../common/html-sanitizer';
import { compileEmailHtml } from '../common/template-compiler/email-compiler';
import { collectAssetIds, validateBlockDocument } from '../common/template-compiler/block-schema';
import { renderBlocksToEmailHtml } from '../common/template-compiler/blocks-renderer';
import { renderPlainTemplate, renderTemplate, SAMPLE_TEMPLATE_VARIABLES } from '../common/template-renderer';
import { checkTestRecipient, TEST_SUBJECT_PREFIX, testBanner, testLimitReached, testText, wrapEmailDocument } from '../common/template-compiler/email-document';
import { hashText, plainTextOf, plainTextState, renderBlocksToPlainText } from '../common/template-compiler/plain-text';
import { EmailService } from '../campaigns/email.service';
import { SmtpConfigService } from '../smtp/smtp-config.service';
import { StudioService } from '../studio/studio.service';
import { CreateEmailTemplateDto, UpdateEmailTemplateDto } from './dto';

type EditorMode = 'HTML' | 'VISUAL';

@Injectable()
export class EmailTemplatesService {
  constructor(
    private readonly database: DatabaseService,
    private readonly emailService: EmailService,
    private readonly smtpConfigService: SmtpConfigService,
    private readonly studio: StudioService,
  ) {}

  /** Same reasoning as PageTemplatesService.sanitizeBody: for a VISUAL template, `body` is always
   * recomputed here from `blocks`, never taken from the client. */
  private sanitizeBody(input: Pick<CreateEmailTemplateDto, 'contentType' | 'body' | 'editorMode' | 'blocks'>): { body: string; editorMode: EditorMode; blocks: unknown } {
    const editorMode: EditorMode = input.editorMode === 'VISUAL' ? 'VISUAL' : 'HTML';
    try {
      if (editorMode === 'VISUAL') {
        const doc = validateBlockDocument(input.blocks);
        // A mail client has no base URL: an uploaded asset must be an absolute URL on this API's public origin.
        return { body: sanitizeTemplateHtmlAllowingStyle(compileEmailHtml(renderBlocksToEmailHtml(doc, { assetBase: process.env.API_URL ?? 'http://localhost:3001' }))), editorMode, blocks: doc };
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

  /**
   * The message exactly as a recipient would get it for a draft that is not saved yet: the real renderer, the real sanitiser and CSS
   * inliner, the document wrapper, the subject and text part. Variables are replaced by fixed fictitious data, never by a real person.
   * Nothing is stored and nothing is sent.
   */
  private assemble(input: { blocks: unknown; subject: string; language?: string }, variables: typeof SAMPLE_TEMPLATE_VARIABLES) {
    let doc;
    try {
      doc = validateBlockDocument(input.blocks);
    } catch (error) {
      throw new BadRequestException((error as Error).message);
    }
    const fragment = sanitizeTemplateHtmlAllowingStyle(compileEmailHtml(renderBlocksToEmailHtml(doc, { assetBase: process.env.API_URL ?? 'http://localhost:3001' })));
    const subject = renderPlainTemplate(input.subject ?? '', variables);
    const body = renderTemplate(fragment, variables);
    return {
      doc,
      subject,
      preheader: doc.preheader ? renderPlainTemplate(doc.preheader, variables) : '',
      body,
      html: wrapEmailDocument({ body, subject, language: input.language ?? 'fr', backgroundColor: doc.designTokens.backgroundColor }),
      text: renderPlainTemplate(plainTextOf(doc), variables),
    };
  }

  async previewMessage(organizationId: string, input: { blocks: unknown; subject: string; language?: string }) {
    const m = this.assemble(input, SAMPLE_TEMPLATE_VARIABLES);
    const sender = await this.emailService.senderFor(organizationId);
    return {
      subject: m.subject,
      preheader: m.preheader,
      html: m.html,
      text: m.text,
      sender: sender.mode === 'none' ? null : { name: sender.fromName, email: sender.fromEmail },
      sampleVariables: SAMPLE_TEMPLATE_VARIABLES,
      // What the editor needs to offer the text version: the text as written (variables intact), what the blocks would generate, the
      // fingerprint of that generation (to know later whether a hand-written text has fallen behind), and which of the three states applies.
      plainText: (() => {
        const generated = renderBlocksToPlainText(m.doc);
        return { current: plainTextOf(m.doc), generated, hash: hashText(generated), state: plainTextState(m.doc) };
      })(),
    };
  }

  /** Who a test message may go to: the author, and the active members of the organisation. */
  private async allowedTestRecipients(organizationId: string, authorEmail: string): Promise<string[]> {
    const rows = await this.database.client
      .select({ email: users.email })
      .from(organizationMembers)
      .innerJoin(users, eq(users.id, organizationMembers.userId))
      .where(and(eq(organizationMembers.organizationId, organizationId), eq(organizationMembers.status, 'ACTIVE')));
    return [authorEmail, ...rows.map((r) => r.email)];
  }

  /**
   * A real test message, separate from any campaign: sent through the organisation's own SMTP with the transactional path (no tracking
   * pixel, no click rewriting, no phishing-report header, no campaign event), clearly marked as a test, only to the author or a member of
   * the organisation, and counted against an hourly cap. The caller records the audit entry.
   */
  async sendTest(organizationId: string, actorId: string, actorEmail: string, actorPermissions: string[], input: { blocks: unknown; subject: string; language?: string; to: string }) {
    if (!actorPermissions.includes('templates.edit_org') && !actorPermissions.includes('templates.edit_own')) {
      throw new ForbiddenException('Vous n’avez pas le droit d’envoyer un message de test.');
    }
    const verdict = checkTestRecipient(input.to, await this.allowedTestRecipients(organizationId, actorEmail));
    if (!verdict.ok) throw new BadRequestException(verdict.reason);

    const since = new Date(Date.now() - 60 * 60 * 1000);
    const [{ n }] = await this.database.client.select({ n: count() }).from(auditLogs).where(and(eq(auditLogs.organizationId, organizationId), eq(auditLogs.action, 'EMAIL_TEST_SENT'), gte(auditLogs.createdAt, since)));
    if (testLimitReached(Number(n))) throw new BadRequestException('Trop de messages de test envoyés depuis une heure : réessayez un peu plus tard.');

    const sender = await this.emailService.senderFor(organizationId);
    if (sender.mode === 'none') {
      throw new BadRequestException('Aucun serveur d’envoi n’est configuré pour votre organisation : ajoutez-le dans Paramètres › Messagerie pour envoyer un test.');
    }
    // Example.com is reserved and inert: a test message never carries a link that could lead anywhere real.
    const m = this.assemble(input, { ...SAMPLE_TEMPLATE_VARIABLES, link: 'https://example.com/lien-de-test' });
    const subject = `${TEST_SUBJECT_PREFIX}${m.subject}`;
    const html = wrapEmailDocument({ body: testBanner(actorEmail) + m.body, subject, language: input.language ?? 'fr', backgroundColor: m.doc.designTokens.backgroundColor });
    const result = await this.emailService.sendTransactional({ organizationId, to: verdict.address, subject, html, text: testText(m.text, actorEmail) });
    if (!result.delivered) throw new BadRequestException('Le message n’a pas pu être envoyé : aucun serveur d’envoi n’a répondu.');
    return { sent: true, to: verdict.address, from: sender.fromEmail };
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
  /** `organizationId`: the campaigns of THAT organisation only (a shared platform template is used by every tenant: counting all of
   * them told each organisation how many campaigns the others ran with it); `null` = the platform admin's global count. */
  private async withUsageCounts<T extends { id: string }>(rows: T[], organizationId: string | null): Promise<(T & { usageCount: number })[]> {
    if (rows.length === 0) return [];
    const counts = await this.database.client
      .select({ templateId: campaigns.emailTemplateId, count: sql<number>`count(*)` })
      .from(campaigns)
      .where(and(inArray(campaigns.emailTemplateId, rows.map((r) => r.id)), organizationId ? eq(campaigns.organizationId, organizationId) : undefined))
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
    return this.withUsageCounts(rows, organizationId);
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

  private async assertAssets(organizationId: string, blocks: unknown) {
    if (blocks) await this.studio.assertAssetsAccessible(organizationId, collectAssetIds(blocks as Parameters<typeof collectAssetIds>[0]));
  }

  async create(organizationId: string, userId: string, input: CreateEmailTemplateDto) {
    const { body, editorMode, blocks } = this.sanitizeBody(input);
    await this.assertAssets(organizationId, blocks);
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

  async update(organizationId: string, actorId: string, actorPermissions: string[], id: string, input: UpdateEmailTemplateDto) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    this.assertCanEdit(actorId, actorPermissions, existing);
    this.studio.assertNoConflict(existing.updatedAt, input.baseUpdatedAt);

    const { body, editorMode, blocks } = this.sanitizeBody(input);
    await this.assertAssets(organizationId, blocks);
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
      .where(and(eq(emailTemplates.id, id), input.baseUpdatedAt ? sql`date_trunc('milliseconds', ${emailTemplates.updatedAt}) = ${existing.updatedAt.toISOString()}::timestamp` : undefined))
      .returning();
    if (!updated) this.studio.throwConflict(new Date());
    await this.studio.recordAutoVersion('email', organizationId, actorId, updated, existing.blocks, updated.blocks);
    return updated;
  }

  async delete(organizationId: string, id: string) {
    const [existing] = await this.database.client.select().from(emailTemplates).where(eq(emailTemplates.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Template introuvable.');
    }
    await this.assertDeletable(id);
    await this.database.client.delete(emailTemplates).where(eq(emailTemplates.id, id));
    await this.studio.onTemplateDeleted('email', id);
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
      name: `${source.name} (copie)`.slice(0, 255),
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
    return this.withUsageCounts(rows, null);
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
