import type { CourseDocument } from '../training/course-content';
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { copyFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { emailTemplates, organizationPrivateMeta, pageTemplates, portfolioLibraryCopies, scenarioVersions, scenarios, trainingModules, trainingVersions } from '../db/schema';
import { COURSE_IMAGES_DIR } from '../common/storage-paths';
import { EmailTemplatesService } from '../email-templates/email-templates.service';
import { ModulesService } from '../modules/modules.service';
import { PageTemplatesService } from '../page-templates/page-templates.service';
import { ScenariosService } from '../scenarios/scenarios.service';
import { TrainingService } from '../training/training.service';
import { reasonOf } from './bulk-actions';
import { MFA_REQUIRED_MESSAGE, loadAccess } from './portfolio-access';
import { applyScope, type Scope } from './portfolio-scope';
import { PortfolioBulkService, ok, refused, skipped, type Actor, type BulkRun, type OrgContext, type OrgVerdict } from './portfolio-bulk.service';
import {
  CREATE_PERMISSION, LIBRARY_TYPES, READ_PERMISSION, REQUIRED_MODULE, TYPE_LABELS, cleanItems, courseImageRefs, resolveLink, rewriteCourseImages,
  type LibraryItemRef, type LibraryType,
} from './library-rules';

type SourceItem = LibraryItemRef & {
  name: string;
  /** Per type, what is needed to write the copy (read once from the source, never again per client). */
  data: Record<string, unknown>;
  /** The ids this item points at (a scenario's page, e-mail and course), with who owns each — to re-point or drop them in the copy. */
  links: Array<{ field: string; id: string | null; owner: string | null | undefined }>;
};

export type ItemLine = { type: LibraryType; name: string; status: 'COPIED' | 'WOULD_COPY' | 'ALREADY' | 'REFUSED'; message?: string };

/**
 * The reseller's LIBRARY: content written once, in one of THEIR organisations, and pushed BY COPY to N clients — a scenario, an e-mail template,
 * a landing page, a course. Never shared live: each copy is a row of the client's own, with its own id and owner, and editing or deleting either
 * side never touches the other. That is what preserves the isolation between clients (and from the cabinet's own organisation).
 *
 * Each client is decided by that client's own rules: the caller needs the right to create that kind of content THERE and the module must be open
 * there. What the copy points at is re-checked: a link to a platform item stays, a link to an item pushed in the same batch is re-pointed at its
 * copy, anything else is dropped (and said). A course arrives as a DRAFT the client reviews and publishes; its images are copied into the client's
 * own folder. Pushing the same item to the same client twice does nothing (`portfolio_library_copies`): the client may have edited its copy.
 */
@Injectable()
export class PortfolioLibraryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly bulk: PortfolioBulkService,
    private readonly emailTemplates: EmailTemplatesService,
    private readonly pageTemplates: PageTemplatesService,
    private readonly scenarioService: ScenariosService,
    private readonly training: TrainingService,
    private readonly modules: ModulesService,
  ) {}

  // ── What the source holds ────────────────────────────────────────────────────────────────────────────────────────────────────

  /** The caller's access to the source organisation: the organisation must be theirs (404 otherwise). */
  private async sourceAccess(userId: string, sourceOrganizationId: string) {
    const { byId } = await loadAccess(this.database, userId, [sourceOrganizationId]);
    const access = byId.get(sourceOrganizationId);
    if (!access) throw new NotFoundException('Organisation introuvable.');
    if (access.mfaBlocked) throw new ForbiddenException({ code: 'MFA_SETUP_REQUIRED', message: MFA_REQUIRED_MESSAGE });
    return access;
  }

  /** The library of one organisation: what the caller may read there, and to how many clients each item was already pushed. */
  async list(userId: string, sourceOrganizationId: string) {
    const access = await this.sourceAccess(userId, sourceOrganizationId);
    const can = (type: LibraryType) => access.permissions.has(READ_PERMISSION[type]);
    const db = this.database.client;
    const [emails, pages, scens, courses, pushed] = await Promise.all([
      can('EMAIL_TEMPLATE') ? db.select({ id: emailTemplates.id, name: emailTemplates.name, category: emailTemplates.category }).from(emailTemplates).where(and(eq(emailTemplates.organizationId, sourceOrganizationId), eq(emailTemplates.isActive, true))) : [],
      can('PAGE_TEMPLATE') ? db.select({ id: pageTemplates.id, name: pageTemplates.name, category: pageTemplates.category }).from(pageTemplates).where(and(eq(pageTemplates.organizationId, sourceOrganizationId), eq(pageTemplates.isActive, true))) : [],
      can('SCENARIO') ? db.select({ id: scenarios.id, name: scenarios.name, category: scenarios.category, published: scenarios.publishedVersionId }).from(scenarios).where(and(eq(scenarios.organizationId, sourceOrganizationId), eq(scenarios.status, 'PUBLISHED'))) : [],
      can('COURSE') ? db.select({ id: trainingModules.id, name: trainingModules.title, category: trainingModules.category, published: trainingModules.publishedVersionId, status: trainingModules.status }).from(trainingModules).where(and(eq(trainingModules.organizationId, sourceOrganizationId), eq(trainingModules.scope, 'ORGANIZATION'))) : [],
      db.select({ itemType: portfolioLibraryCopies.itemType, sourceId: portfolioLibraryCopies.sourceId, clients: sql<number>`count(*)::int` }).from(portfolioLibraryCopies).where(eq(portfolioLibraryCopies.sourceOrganizationId, sourceOrganizationId)).groupBy(portfolioLibraryCopies.itemType, portfolioLibraryCopies.sourceId),
    ]);
    const pushedTo = new Map(pushed.map((p) => [`${p.itemType}:${p.sourceId}`, Number(p.clients)]));
    const line = <T extends { id: string; name: string; category: string }>(type: LibraryType, row: T, available = true, reason?: string) => ({ type, id: row.id, name: row.name, category: row.category, available, reason: available ? undefined : reason, pushedTo: pushedTo.get(`${type}:${row.id}`) ?? 0 });
    const items = [
      ...pages.map((r) => line('PAGE_TEMPLATE', r)),
      ...emails.map((r) => line('EMAIL_TEMPLATE', r)),
      ...courses.filter((r) => r.status !== 'ARCHIVED').map((r) => line('COURSE', r, Boolean(r.published), 'Pas encore publiée : publiez-la avant de la pousser.')),
      ...scens.map((r) => line('SCENARIO', r, Boolean(r.published), 'Sans version publiée.')),
    ];
    return { source: { id: access.organizationId, name: access.name }, types: LIBRARY_TYPES.map((type) => ({ type, label: TYPE_LABELS[type], readable: can(type) })), items };
  }

  /**
   * Where each item of this library already is, among the clients of the scope: read from the memory of what was pushed (`portfolio_library_copies`). It says
   * where a COPY was made — not what a client has since edited, renamed or deleted (a client owns its copy), and never anything about content a client created on
   * its own. Only the caller's own clients appear, and only for a source the caller may read.
   */
  async distribution(userId: string, sourceOrganizationId: string, scope: Scope) {
    await this.sourceAccess(userId, sourceOrganizationId);
    const { byId } = await loadAccess(this.database, userId);
    const meta = scope.tag ? await this.database.client.select({ id: organizationPrivateMeta.organizationId, tags: organizationPrivateMeta.tags }).from(organizationPrivateMeta).where(eq(organizationPrivateMeta.userId, userId)) : [];
    const tags = new Map(meta.map((m) => [m.id, Array.isArray(m.tags) ? (m.tags as string[]) : []]));
    const clients = applyScope([...byId.values()].filter((a) => a.status !== 'ARCHIVED' && a.organizationId !== sourceOrganizationId).map((a) => ({ id: a.organizationId, tags: tags.get(a.organizationId) ?? [], name: a.name, status: a.status, canCreate: a.permissions.has('templates.create') })), scope);
    if (clients.length === 0) return { clients: [], items: [] };
    const copies = await this.database.client.select({ itemType: portfolioLibraryCopies.itemType, sourceId: portfolioLibraryCopies.sourceId, target: portfolioLibraryCopies.targetOrganizationId })
      .from(portfolioLibraryCopies).where(and(eq(portfolioLibraryCopies.sourceOrganizationId, sourceOrganizationId), inArray(portfolioLibraryCopies.targetOrganizationId, clients.map((c) => c.id))));
    const byItem = new Map<string, string[]>();
    for (const c of copies) byItem.set(`${c.itemType}:${c.sourceId}`, [...(byItem.get(`${c.itemType}:${c.sourceId}`) ?? []), c.target]);
    return {
      clients: clients.map(({ id, name, status, canCreate }) => ({ id, name, status, canCreate })).sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' })),
      items: [...byItem.entries()].map(([key, presentIn]) => { const [type, id] = key.split(':'); return { type, id, presentIn }; }),
    };
  }

  /** Reads the items asked for from the source, once. An item that is not the source's, or not ready, refuses the WHOLE request (nothing is half-pushed). */
  private async loadSource(sourceOrganizationId: string, refs: LibraryItemRef[]): Promise<SourceItem[]> {
    const db = this.database.client;
    const out: SourceItem[] = [];
    const missing = () => new BadRequestException('Un ou plusieurs éléments sont introuvables dans l’organisation source.');
    for (const ref of refs) {
      if (ref.type === 'EMAIL_TEMPLATE') {
        const [r] = await db.select().from(emailTemplates).where(and(eq(emailTemplates.id, ref.id), eq(emailTemplates.organizationId, sourceOrganizationId)));
        if (!r) throw missing();
        out.push({ ...ref, name: r.name, links: [], data: { name: r.name, subject: r.subject, category: r.category, contentType: r.contentType, body: r.body, editorMode: r.editorMode, blocks: r.blocks, language: r.language } });
      } else if (ref.type === 'PAGE_TEMPLATE') {
        const [r] = await db.select().from(pageTemplates).where(and(eq(pageTemplates.id, ref.id), eq(pageTemplates.organizationId, sourceOrganizationId)));
        if (!r) throw missing();
        out.push({ ...ref, name: r.name, links: [], data: { name: r.name, description: r.description, category: r.category, contentType: r.contentType, body: r.body, editorMode: r.editorMode, blocks: r.blocks, language: r.language } });
      } else if (ref.type === 'COURSE') {
        const [r] = await db.select().from(trainingModules).where(and(eq(trainingModules.id, ref.id), eq(trainingModules.organizationId, sourceOrganizationId), eq(trainingModules.scope, 'ORGANIZATION')));
        if (!r) throw missing();
        if (!r.publishedVersionId) throw new BadRequestException(`« ${r.title} » n’est pas publiée : publiez la formation avant de la pousser.`);
        const [version] = await db.select({ content: trainingVersions.content }).from(trainingVersions).where(and(eq(trainingVersions.id, r.publishedVersionId), eq(trainingVersions.trainingId, r.id)));
        if (!version) throw missing();
        out.push({ ...ref, name: r.title, links: [], data: { title: r.title, description: r.description, category: r.category, difficulty: r.difficulty, durationMinutes: r.durationMinutes, thumbnailUrl: r.thumbnailUrl, content: version.content } });
      } else {
        const [r] = await db.select().from(scenarios).where(and(eq(scenarios.id, ref.id), eq(scenarios.organizationId, sourceOrganizationId)));
        if (!r) throw missing();
        if (!r.publishedVersionId) throw new BadRequestException(`« ${r.name} » n’a pas de version publiée.`);
        const [v] = await db.select().from(scenarioVersions).where(and(eq(scenarioVersions.id, r.publishedVersionId), eq(scenarioVersions.scenarioId, r.id)));
        if (!v) throw missing();
        const ownerOf = async (table: typeof pageTemplates | typeof emailTemplates | typeof trainingModules, id: string | null) => {
          if (!id) return undefined;
          const [row] = await db.select({ owner: table.organizationId }).from(table).where(eq(table.id, id));
          return row ? row.owner : undefined;
        };
        const library = { ...(((v.library ?? {}) as Record<string, unknown>)) };
        delete library.slug;
        out.push({
          ...ref, name: r.name,
          links: [
            { field: 'landingPageTemplateId', id: v.landingPageTemplateId, owner: await ownerOf(pageTemplates, v.landingPageTemplateId) },
            { field: 'emailTemplateId', id: v.emailTemplateId, owner: await ownerOf(emailTemplates, v.emailTemplateId) },
            { field: 'trainingId', id: r.trainingId, owner: await ownerOf(trainingModules, r.trainingId) },
          ],
          data: { name: r.name, category: r.category, difficulty: r.difficulty, objective: r.objective ?? undefined, channel: r.channel, language: r.language, subject: v.subject, senderName: v.senderName, senderEmail: v.senderEmail, bodyHtml: v.bodyHtml, redFlags: v.redFlags as string[], library },
        });
      }
    }
    return out;
  }

  // ── The push ─────────────────────────────────────────────────────────────────────────────────────────────────────────────────

  async push(actor: Actor, input: { sourceOrganizationId: string; items: unknown; organizationIds: unknown }, dryRun: boolean): Promise<BulkRun & { items: Array<{ type: LibraryType; name: string }> }> {
    const sourceAccess = await this.sourceAccess(actor.sub, input.sourceOrganizationId);
    const { items: refs, tooMany } = cleanItems(input.items);
    if (refs.length === 0) throw new BadRequestException('Choisissez au moins un élément à pousser.');
    if (tooMany) throw new BadRequestException('Trop d’éléments à la fois : poussez-les en plusieurs fois.');
    for (const ref of refs) {
      if (!sourceAccess.permissions.has(READ_PERMISSION[ref.type])) throw new NotFoundException('Un ou plusieurs éléments sont introuvables dans l’organisation source.');
    }
    const source = await this.loadSource(input.sourceOrganizationId, refs);

    const run = await this.bulk.runPerOrganization(actor, input.organizationIds, 'PUSH_LIBRARY', dryRun, (ctx) => this.pushToOne(ctx, actor, input.sourceOrganizationId, source), {
      source: input.sourceOrganizationId, items: source.map((s) => ({ type: s.type, name: s.name.slice(0, 80) })),
    });
    return { ...run, items: source.map((s) => ({ type: s.type, name: s.name })) };
  }

  /** One client: each item in dependency order, each decided separately; the client's verdict sums them up. */
  private async pushToOne(ctx: OrgContext, actor: Actor, sourceOrganizationId: string, source: SourceItem[]): Promise<OrgVerdict> {
    const target = ctx.access.organizationId;
    if (target === sourceOrganizationId) return skipped('C’est l’organisation source.');
    if (ctx.access.status !== 'ACTIVE') return refused('Organisation suspendue ou archivée : réactivez-la avant d’y pousser du contenu.');

    const done = await this.database.client.select({ itemType: portfolioLibraryCopies.itemType, sourceId: portfolioLibraryCopies.sourceId, targetId: portfolioLibraryCopies.targetId })
      .from(portfolioLibraryCopies).where(and(eq(portfolioLibraryCopies.sourceOrganizationId, sourceOrganizationId), eq(portfolioLibraryCopies.targetOrganizationId, target), inArray(portfolioLibraryCopies.sourceId, source.map((s) => s.id))));
    // Source id -> its copy in THIS client (already there, or made earlier in this very push).
    const copies = new Map(done.map((d) => [d.sourceId, d.targetId]));
    const already = new Set(done.map((d) => `${d.itemType}:${d.sourceId}`));
    const lines: ItemLine[] = [];
    const dropped: string[] = [];

    for (const item of source) {
      const line = (status: ItemLine['status'], message?: string) => { lines.push({ type: item.type, name: item.name.slice(0, 60), status, message }); };
      if (already.has(`${item.type}:${item.id}`)) { line('ALREADY', 'Déjà poussé : la copie du client n’est pas écrasée.'); continue; }
      if (!ctx.can(CREATE_PERMISSION[item.type])) { line('REFUSED', 'Vous n’avez pas le droit d’y créer ce type de contenu.'); continue; }
      const module = REQUIRED_MODULE[item.type];
      if (module) {
        try { await this.modules.assertEnabled(target, module); } catch (error) { line('REFUSED', reasonOf(error).message); continue; }
      }
      if (ctx.dryRun) { line('WOULD_COPY'); continue; }
      try {
        const newId = await this.copyOne(target, actor.sub, sourceOrganizationId, item, copies, dropped);
        copies.set(item.id, newId);
        await this.database.client.insert(portfolioLibraryCopies).values({ userId: actor.sub, sourceOrganizationId, targetOrganizationId: target, itemType: item.type, sourceId: item.id, targetId: newId, batchId: ctx.batchId });
        line('COPIED');
      } catch (error) {
        line('REFUSED', reasonOf(error).message);
      }
    }
    return this.verdict(lines, dropped, ctx.dryRun);
  }

  private verdict(lines: ItemLine[], dropped: string[], dryRun: boolean): OrgVerdict {
    const count = (s: ItemLine['status']) => lines.filter((l) => l.status === s).length;
    const copied = count('COPIED') + count('WOULD_COPY');
    const detail = { items: lines, dropped: [...new Set(dropped)] };
    const extra = detail.dropped.length ? ` · liens retirés (non poussés avec) : ${detail.dropped.join(', ')}` : '';
    if (copied > 0) {
      const refusedCount = count('REFUSED');
      return ok(`${copied} élément${copied > 1 ? 's' : ''} ${dryRun ? 'à copier' : 'copié' + (copied > 1 ? 's' : '')}${count('ALREADY') ? ` · ${count('ALREADY')} déjà présent${count('ALREADY') > 1 ? 's' : ''}` : ''}${refusedCount ? ` · ${refusedCount} refusé${refusedCount > 1 ? 's' : ''}` : ''}${extra}`, detail);
    }
    if (count('REFUSED') > 0) return { outcome: 'REFUSED', message: lines.find((l) => l.status === 'REFUSED')?.message ?? 'Refusé.', detail };
    return skipped('Tout est déjà présent chez ce client.', detail);
  }

  /** Writes ONE copy in the client, through the owning service. Returns the copy's id. */
  private async copyOne(target: string, userId: string, sourceOrganizationId: string, item: SourceItem, copies: ReadonlyMap<string, string>, dropped: string[]): Promise<string> {
    const d = item.data as Record<string, never>;
    if (item.type === 'EMAIL_TEMPLATE') return (await this.emailTemplates.importCopy(target, userId, d as never)).id;
    if (item.type === 'PAGE_TEMPLATE') return (await this.pageTemplates.importCopy(target, userId, d as never)).id;
    if (item.type === 'COURSE') return this.copyCourse(target, userId, sourceOrganizationId, d as never);

    // A scenario: what it points at is re-pointed at the copy made in this batch, kept when it is the platform's, dropped otherwise.
    const link = (field: string) => {
      const l = item.links.find((x) => x.field === field)!;
      const out = resolveLink(l.id, l.owner, sourceOrganizationId, copies);
      if (out.dropped) dropped.push({ landingPageTemplateId: 'page d’atterrissage', emailTemplateId: 'modèle d’e-mail', trainingId: 'formation' }[field] as string);
      return out.id;
    };
    const landingPageTemplateId = link('landingPageTemplateId');
    const emailTemplateId = link('emailTemplateId');
    const trainingId = link('trainingId');
    const s = d as unknown as { name: string; category: string; difficulty: string; objective?: string; channel: string; language: string; subject: string; senderName: string; senderEmail: string; bodyHtml: string; redFlags: string[]; library: Record<string, unknown> };
    const created = await this.scenarioService.create(target, userId, {
      name: s.name, category: s.category, difficulty: s.difficulty, objective: s.objective, channel: s.channel, language: s.language, subject: s.subject, senderName: s.senderName, senderEmail: s.senderEmail, bodyHtml: s.bodyHtml, redFlags: s.redFlags,
      trainingId: trainingId ?? undefined, landingPageTemplateId: landingPageTemplateId ?? undefined,
    } as never);
    // Same as ScenariosService.duplicate: the e-mail template pointer and the learning content travel with the copy.
    if (emailTemplateId || Object.keys(s.library ?? {}).length > 0) {
      await this.database.client.update(scenarios).set({ emailTemplateId, library: s.library ?? {} }).where(eq(scenarios.id, created.id));
      await this.database.client.update(scenarioVersions).set({ emailTemplateId, library: s.library ?? {} }).where(eq(scenarioVersions.scenarioId, created.id));
    }
    return created.id;
  }

  /** A course: a new DRAFT in the client with the source's PUBLISHED content, its images copied into the client's own folder. */
  private async copyCourse(target: string, userId: string, sourceOrganizationId: string, d: { title: string; description: string; category: string; difficulty: 'EASY' | 'MEDIUM' | 'HARD' | null; durationMinutes: number | null; thumbnailUrl: string | null; content: unknown }): Promise<string> {
    const refs = courseImageRefs({ content: d.content, thumbnailUrl: d.thumbnailUrl }, sourceOrganizationId);
    const mapping = new Map<string, string>();
    if (refs.length > 0) {
      const dir = join(COURSE_IMAGES_DIR, target);
      await mkdir(dir, { recursive: true });
      for (const ref of refs) {
        // ref.fileName is a uuid + image extension (library-rules.ts), never a path: nothing client-supplied reaches the file system.
        const extension = ref.fileName.slice(ref.fileName.lastIndexOf('.'));
        const fileName = `${randomUUID()}${extension}`;
        try {
          await copyFile(join(COURSE_IMAGES_DIR, sourceOrganizationId, ref.fileName), join(dir, fileName));
          mapping.set(ref.url, `/uploads/course-images/${target}/${fileName}`);
        } catch {
          // The source file is gone: the copy keeps working without that picture rather than pointing at another organisation's folder.
          mapping.set(ref.url, '');
        }
      }
    }
    const rewritten = rewriteCourseImages({ content: d.content, thumbnailUrl: d.thumbnailUrl }, mapping);
    const draft = await this.training.createDraft(target, userId, { title: d.title, description: d.description ?? '', category: d.category, difficulty: d.difficulty ?? undefined, durationMinutes: d.durationMinutes ?? undefined, thumbnailUrl: rewritten.thumbnailUrl || undefined } as never);
    const current = await this.training.getContent(target, draft.id);
    // Its documents, videos and subtitles too (private files, not images): copied into the client's own storage, as a duplicate does — without it the
    // pushed course pointed at the cabinet's files, which the client can never open, and could not be published.
    const content = await this.training.withOwnFiles(target, draft.id, rewritten.content as CourseDocument, sourceOrganizationId);
    await this.training.updateContent(target, draft.id, current.revision, content, { trusted: true });
    return draft.id;
  }
}
