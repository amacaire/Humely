import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, desc, eq, ilike, inArray, isNull, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { helpArticleFeedback, knowledgeBaseArticles, organizations } from '../db/schema';
import { helpCategoryRank, HELP_CATEGORIES, isHelpCategory } from './help-center/categories';
import { sanitizeArticleHtml } from './article-html';
import { CreateKnowledgeBaseArticleDto } from './dto';

type ListOptions = { category?: string; search?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** What the help centre sends for an article: no author, no organisation, no audience. */
const HELP_COLUMNS = {
  id: knowledgeBaseArticles.id, slug: knowledgeBaseArticles.slug, title: knowledgeBaseArticles.title, category: knowledgeBaseArticles.category,
  summary: knowledgeBaseArticles.summary, body: knowledgeBaseArticles.body, sortOrder: knowledgeBaseArticles.sortOrder,
  createdAt: knowledgeBaseArticles.createdAt, updatedAt: knowledgeBaseArticles.updatedAt,
} as const;
const HELP_SCOPE = [eq(knowledgeBaseArticles.audience, 'ADMIN'), isNull(knowledgeBaseArticles.organizationId), eq(knowledgeBaseArticles.isActive, true)];

/** An article id that is not even a UUID is simply "introuvable" (404) — never a Postgres cast error (500). */
function assertArticleId(id: string) {
  if (!UUID.test(id)) throw new NotFoundException('Article introuvable.');
}

/** Every body leaves the API through the documentation sanitiser (article-html.ts), not only at write time: rows written before
 * it existed — with the far wider phishing-template sanitiser — are rendered as safely as new ones, without a data migration. */
function clean<T extends { body: string }>(article: T): T {
  return { ...article, body: sanitizeArticleHtml(article.body) };
}

@Injectable()
export class KnowledgeBaseService {
  constructor(private readonly database: DatabaseService) {}

  private searchClause(term: string): SQL | undefined {
    const escaped = `%${term.replace(/[%_]/g, (m) => `\\${m}`)}%`;
    return or(ilike(knowledgeBaseArticles.title, escaped), ilike(knowledgeBaseArticles.summary, escaped), ilike(knowledgeBaseArticles.body, escaped));
  }

  // --- Tenant surface: EMPLOYEE-audience articles only (Humely global ∪ this org's own) ---

  async list(organizationId: string, options: ListOptions = {}) {
    const conditions: SQL[] = [
      eq(knowledgeBaseArticles.audience, 'EMPLOYEE'),
      or(and(isNull(knowledgeBaseArticles.organizationId), eq(knowledgeBaseArticles.isActive, true)), eq(knowledgeBaseArticles.organizationId, organizationId))!,
    ];
    if (options.category) conditions.push(eq(knowledgeBaseArticles.category, options.category));
    const search = options.search?.trim();
    if (search) conditions.push(this.searchClause(search)!);

    const rows = await this.database.client
      .select()
      .from(knowledgeBaseArticles)
      .where(and(...conditions))
      .orderBy(desc(knowledgeBaseArticles.createdAt));
    return rows.map(clean);
  }

  async get(organizationId: string, id: string) {
    assertArticleId(id);
    const [article] = await this.database.client
      .select()
      .from(knowledgeBaseArticles)
      .where(
        and(
          eq(knowledgeBaseArticles.id, id),
          eq(knowledgeBaseArticles.audience, 'EMPLOYEE'),
          or(and(isNull(knowledgeBaseArticles.organizationId), eq(knowledgeBaseArticles.isActive, true)), eq(knowledgeBaseArticles.organizationId, organizationId)),
        ),
      );
    if (!article) throw new NotFoundException('Article introuvable.');
    return clean(article);
  }

  async create(organizationId: string, userId: string, input: CreateKnowledgeBaseArticleDto) {
    const [created] = await this.database.client
      .insert(knowledgeBaseArticles)
      .values({
        organizationId,
        audience: 'EMPLOYEE',
        title: input.title,
        category: input.category ?? 'Général',
        summary: input.summary,
        body: sanitizeArticleHtml(input.body),
        isActive: input.isActive ?? true,
        language: input.language ?? 'fr',
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async update(organizationId: string, id: string, input: CreateKnowledgeBaseArticleDto) {
    assertArticleId(id);
    const [existing] = await this.database.client.select().from(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Article introuvable.');
    }
    const [updated] = await this.database.client
      .update(knowledgeBaseArticles)
      .set({
        title: input.title,
        category: input.category ?? 'Général',
        summary: input.summary,
        body: sanitizeArticleHtml(input.body),
        isActive: input.isActive ?? existing.isActive,
        language: input.language ?? existing.language,
        updatedAt: new Date(),
      })
      .where(eq(knowledgeBaseArticles.id, id))
      .returning();
    return updated;
  }

  async delete(organizationId: string, id: string) {
    assertArticleId(id);
    const [existing] = await this.database.client.select().from(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.id, id));
    if (!existing || existing.organizationId !== organizationId) {
      throw new NotFoundException('Article introuvable.');
    }
    await this.database.client.delete(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.id, id));
    return { id, deleted: true };
  }

  async duplicate(organizationId: string, userId: string, id: string) {
    const source = await this.get(organizationId, id);
    return this.create(organizationId, userId, {
      title: `${source.title} (copie)`,
      category: source.category,
      summary: source.summary ?? undefined,
      body: source.body,
      language: source.language,
    });
  }

  // --- Help center: ADMIN-audience articles, always global, read-only to any authenticated member ---

  /** Every published article, in reading order: the closed category list (help-center/categories.ts), then each category's own
   * order. The page searches and filters this list itself (a few dozen articles): no server-side search or filter. */
  async helpCenterList() {
    const rows = await this.database.client.select(HELP_COLUMNS).from(knowledgeBaseArticles).where(and(...HELP_SCOPE));
    return rows.map(clean).sort((a, b) => helpCategoryRank(a.category) - helpCategoryRank(b.category) || a.sortOrder - b.sortOrder || a.title.localeCompare(b.title, 'fr'));
  }

  /** By its slug (/help/<slug>, the readable link) or its id. Anything else — a malformed id included — is "introuvable" (404),
   * never a database error. `userId`: their own "utile ?" answer comes with it. */
  async helpCenterGet(idOrSlug: string, userId?: string) {
    const key = idOrSlug.trim();
    const match = UUID.test(key) ? eq(knowledgeBaseArticles.id, key) : SLUG.test(key) ? eq(knowledgeBaseArticles.slug, key) : null;
    if (!match) throw new NotFoundException('Article introuvable.');
    const [article] = await this.database.client.select(HELP_COLUMNS).from(knowledgeBaseArticles).where(and(match, ...HELP_SCOPE));
    if (!article) throw new NotFoundException('Article introuvable.');
    let myFeedback: boolean | null = null;
    if (userId) {
      const [vote] = await this.database.client.select({ helpful: helpArticleFeedback.helpful }).from(helpArticleFeedback)
        .where(and(eq(helpArticleFeedback.articleId, article.id), eq(helpArticleFeedback.userId, userId)));
      myFeedback = vote?.helpful ?? null;
    }
    return { ...clean(article), myFeedback };
  }

  /** "Cet article vous a-t-il aidé ?" — one answer per person and article, which they can change. */
  async helpCenterFeedback(idOrSlug: string, userId: string, helpful: boolean) {
    const article = await this.helpCenterGet(idOrSlug);
    await this.database.client.insert(helpArticleFeedback).values({ articleId: article.id, userId, helpful })
      .onConflictDoUpdate({ target: [helpArticleFeedback.articleId, helpArticleFeedback.userId], set: { helpful, updatedAt: new Date() } });
    return { helpful };
  }

  // --- Public surface: EMPLOYEE-audience articles, resolved by an organization's public slug ---

  private async resolveOrgIdBySlug(slug: string): Promise<string> {
    const [org] = await this.database.client.select({ id: organizations.id }).from(organizations).where(eq(organizations.slug, slug));
    if (!org) throw new NotFoundException('Organisation introuvable.');
    return org.id;
  }

  async publicList(slug: string, options: ListOptions = {}) {
    const organizationId = await this.resolveOrgIdBySlug(slug);
    const conditions: SQL[] = [
      eq(knowledgeBaseArticles.audience, 'EMPLOYEE'),
      eq(knowledgeBaseArticles.isActive, true),
      or(isNull(knowledgeBaseArticles.organizationId), eq(knowledgeBaseArticles.organizationId, organizationId))!,
    ];
    if (options.category) conditions.push(eq(knowledgeBaseArticles.category, options.category));
    const search = options.search?.trim();
    if (search) conditions.push(this.searchClause(search)!);

    const rows = await this.database.client
      .select()
      .from(knowledgeBaseArticles)
      .where(and(...conditions))
      .orderBy(desc(knowledgeBaseArticles.createdAt));
    return rows.map(clean);
  }

  async publicGet(slug: string, id: string) {
    const organizationId = await this.resolveOrgIdBySlug(slug);
    assertArticleId(id);
    const [article] = await this.database.client
      .select()
      .from(knowledgeBaseArticles)
      .where(
        and(
          eq(knowledgeBaseArticles.id, id),
          eq(knowledgeBaseArticles.audience, 'EMPLOYEE'),
          eq(knowledgeBaseArticles.isActive, true),
          or(isNull(knowledgeBaseArticles.organizationId), eq(knowledgeBaseArticles.organizationId, organizationId)),
        ),
      );
    if (!article) throw new NotFoundException('Article introuvable.');
    return clean(article);
  }

  // --- Platform-admin surface (Humely staff managing global content for both audiences) ---

  /** Help-centre articles come with their "utile ?" totals — to know which ones to rewrite. */
  async adminList(audience?: 'EMPLOYEE' | 'ADMIN') {
    const conditions: SQL[] = [isNull(knowledgeBaseArticles.organizationId)];
    if (audience) conditions.push(eq(knowledgeBaseArticles.audience, audience));
    const rows = await this.database.client
      .select()
      .from(knowledgeBaseArticles)
      .where(and(...conditions))
      .orderBy(desc(knowledgeBaseArticles.createdAt));
    const ids = rows.filter((r) => r.audience === 'ADMIN').map((r) => r.id);
    const totals = ids.length === 0 ? [] : await this.database.client
      .select({ articleId: helpArticleFeedback.articleId, helpful: sql<number>`count(*) filter (where ${helpArticleFeedback.helpful})`, notHelpful: sql<number>`count(*) filter (where not ${helpArticleFeedback.helpful})` })
      .from(helpArticleFeedback).where(inArray(helpArticleFeedback.articleId, ids)).groupBy(helpArticleFeedback.articleId);
    const byArticle = new Map(totals.map((t) => [t.articleId, { helpful: Number(t.helpful), notHelpful: Number(t.notHelpful) }]));
    return rows.map((r) => ({ ...clean(r), feedback: r.audience === 'ADMIN' ? byArticle.get(r.id) ?? { helpful: 0, notHelpful: 0 } : null }));
  }

  /** A help-centre article must sit in one of the help centre's categories (a closed list). */
  private assertHelpCategory(audience: 'EMPLOYEE' | 'ADMIN', category: string | undefined) {
    if (audience === 'ADMIN' && !isHelpCategory(category)) {
      throw new BadRequestException(`Catégorie du centre d’aide invalide : choisissez parmi ${HELP_CATEGORIES.join(', ')}.`);
    }
  }

  /** An article written in the repository (it has a slug) is edited there, in review with the feature it describes: the boot
   * sync would silently undo an edit made here. */
  private assertNotRepositoryManaged(article: { slug: string | null }) {
    if (article.slug) throw new ConflictException('Cet article est géré dans le dépôt (knowledge-base/help-center/content.ts) : modifiez-le là, il sera publié au prochain déploiement.');
  }

  async adminCreate(userId: string, input: CreateKnowledgeBaseArticleDto & { audience: 'EMPLOYEE' | 'ADMIN' }) {
    this.assertHelpCategory(input.audience, input.category);
    const [created] = await this.database.client
      .insert(knowledgeBaseArticles)
      .values({
        organizationId: null,
        audience: input.audience,
        title: input.title,
        category: input.category ?? 'Général',
        summary: input.summary,
        body: sanitizeArticleHtml(input.body),
        isActive: input.isActive ?? true,
        language: input.language ?? 'fr',
        createdBy: userId,
      })
      .returning();
    return created;
  }

  async adminUpdate(id: string, input: CreateKnowledgeBaseArticleDto & { audience: 'EMPLOYEE' | 'ADMIN' }) {
    const article = await this.requireSystemArticle(id);
    this.assertNotRepositoryManaged(article);
    this.assertHelpCategory(input.audience, input.category);
    const [updated] = await this.database.client
      .update(knowledgeBaseArticles)
      .set({
        audience: input.audience,
        title: input.title,
        category: input.category ?? 'Général',
        summary: input.summary,
        body: sanitizeArticleHtml(input.body),
        isActive: input.isActive ?? article.isActive,
        language: input.language ?? article.language,
        updatedAt: new Date(),
      })
      .where(eq(knowledgeBaseArticles.id, article.id))
      .returning();
    return updated;
  }

  async adminDelete(id: string) {
    this.assertNotRepositoryManaged(await this.requireSystemArticle(id));
    await this.database.client.delete(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.id, id));
    return { id, deleted: true };
  }

  private async requireSystemArticle(id: string) {
    if (!UUID.test(id)) throw new NotFoundException('Article introuvable.');
    const [article] = await this.database.client.select().from(knowledgeBaseArticles).where(eq(knowledgeBaseArticles.id, id));
    if (!article) throw new NotFoundException('Article introuvable.');
    if (article.organizationId !== null) throw new ForbiddenException('Cet article appartient à une organisation cliente.');
    return article;
  }
}
