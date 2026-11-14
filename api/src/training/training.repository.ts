import { Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, isNull, ne, or, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import type { Db } from '../db';
import { courseActivityInstances, trainingModules, trainingVersions, users } from '../db/schema';
import type { CourseDocument } from './course-content';
import { likePattern, type TrainingScope, type TrainingSort, type TrainingStatus } from './library-query';

/** Accepts either the plain client or a transaction handle — every version-mutating method below runs inside one transaction.
 * `Tx` is derived from `Db['transaction']` itself rather than importing drizzle's internal generic types by hand. */
type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];
type Executor = Db | Tx;

export type LibraryFilters = { search?: string; category?: string; status?: TrainingStatus; scope?: TrainingScope; sort?: TrainingSort };

// Only what a card needs: the (potentially large) content and quiz are loaded by id, never in a listing.
const LIBRARY_COLUMNS = {
  id: trainingModules.id,
  scope: trainingModules.scope,
  title: trainingModules.title,
  slug: trainingModules.slug,
  description: trainingModules.description,
  thumbnailUrl: trainingModules.thumbnailUrl,
  category: trainingModules.category,
  difficulty: trainingModules.difficulty,
  durationMinutes: trainingModules.durationMinutes,
  status: trainingModules.status,
  publishedAt: trainingModules.publishedAt,
  createdAt: trainingModules.createdAt,
  updatedAt: trainingModules.updatedAt,
  // A colleague's name is shown for the organization's own courses only; a Humely course has no author to show.
  authorName: sql<string | null>`case when ${trainingModules.scope} = 'ORGANIZATION' then ${users.name} else null end`,
  // A Studio-authored course has a published version: it can be assigned and played (a legacy Humely course, seeded before the
  // Studio existed, has none and stays read-only in the library).
  studio: sql<boolean>`${trainingModules.publishedVersionId} is not null`,
};

@Injectable()
export class TrainingRepository {
  constructor(private readonly database: DatabaseService) {}

  /** Mirrors `isVisibleTo` (library-query.ts): every PUBLISHED Humely course + everything owned by this organization. */
  private visibleTo(organizationId: string): SQL {
    return or(and(eq(trainingModules.scope, 'PLATFORM'), eq(trainingModules.status, 'PUBLISHED')), eq(trainingModules.organizationId, organizationId))!;
  }

  private libraryWhere(organizationId: string, filters: LibraryFilters): SQL {
    const conditions: Array<SQL | undefined> = [
      this.visibleTo(organizationId),
      // Archived courses are hidden unless asked for explicitly.
      filters.status ? eq(trainingModules.status, filters.status) : ne(trainingModules.status, 'ARCHIVED'),
      filters.scope ? eq(trainingModules.scope, filters.scope) : undefined,
      filters.category ? eq(trainingModules.category, filters.category) : undefined,
      filters.search ? or(ilike(trainingModules.title, likePattern(filters.search)), ilike(trainingModules.description, likePattern(filters.search))) : undefined,
    ];
    return and(...conditions)!;
  }

  async findPage(organizationId: string, filters: LibraryFilters, paging: { limit: number; offset: number }) {
    const where = this.libraryWhere(organizationId, filters);
    // Ties always fall back to the id, so a page boundary can never repeat or skip a row between two requests.
    const order = filters.sort === 'name_asc' ? [asc(sql`lower(${trainingModules.title})`), asc(trainingModules.id)]
      : filters.sort === 'name_desc' ? [desc(sql`lower(${trainingModules.title})`), asc(trainingModules.id)]
      : filters.scope === 'PLATFORM' ? [asc(trainingModules.category), asc(trainingModules.title)] : [desc(trainingModules.updatedAt), asc(trainingModules.title)];
    const [rows, [totalRow]] = await Promise.all([
      this.database.client.select(LIBRARY_COLUMNS).from(trainingModules).leftJoin(users, eq(users.id, trainingModules.createdBy)).where(where).orderBy(...order).limit(paging.limit).offset(paging.offset),
      this.database.client.select({ total: count() }).from(trainingModules).where(where),
    ]);
    return { rows, total: Number(totalRow?.total ?? 0) };
  }

  async findVisibleById(organizationId: string, id: string) {
    const [row] = await this.database.client
      .select({
        ...LIBRARY_COLUMNS,
        organizationId: trainingModules.organizationId,
        stepCount: sql<number>`case when jsonb_typeof(${trainingModules.content} -> 'steps') = 'array' then jsonb_array_length(${trainingModules.content} -> 'steps') else 0 end`,
        questionCount: sql<number>`case when jsonb_typeof(${trainingModules.quiz} -> 'questions') = 'array' then jsonb_array_length(${trainingModules.quiz} -> 'questions') else 0 end`,
      })
      .from(trainingModules)
      .leftJoin(users, eq(users.id, trainingModules.createdBy))
      .where(and(eq(trainingModules.id, id), this.visibleTo(organizationId)));
    return row;
  }

  /** The owner a write is scoped to: an organization id, or `null` for Humely itself (a PLATFORM course has no organization). */
  private ownedBy(owner: string | null): SQL {
    return owner === null ? and(eq(trainingModules.scope, 'PLATFORM'), isNull(trainingModules.organizationId))! : eq(trainingModules.organizationId, owner);
  }

  /** A course this owner OWNS — the only thing a write may touch. An organization never reaches a Humely course through here. */
  async findOwned(owner: string | null, id: string) {
    const [row] = await this.database.client.select().from(trainingModules).where(and(eq(trainingModules.id, id), this.ownedBy(owner)));
    return row;
  }

  /** Full row of a course this organization can READ (a published Humely course, or its own) — what assigning needs. */
  async findVisibleFull(organizationId: string, id: string) {
    const [row] = await this.database.client.select().from(trainingModules).where(and(eq(trainingModules.id, id), this.visibleTo(organizationId)));
    return row;
  }

  /** The content of the version currently PUBLISHED, for a course this organization can read. */
  async findPublishedVersionOf(organizationId: string, id: string) {
    const [row] = await this.database.client
      .select({ id: trainingVersions.id, versionNumber: trainingVersions.versionNumber, content: trainingVersions.content, publishedAt: trainingVersions.publishedAt })
      .from(trainingModules)
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingModules.publishedVersionId))
      .where(and(eq(trainingModules.id, id), this.visibleTo(organizationId)));
    return row;
  }

  /** Fingerprints of the interactive activities the library handed out for this course (training/course-activity.ts). */
  async findActivityFingerprints(trainingId: string): Promise<string[]> {
    const rows = await this.database.client.select({ fingerprint: courseActivityInstances.fingerprint }).from(courseActivityInstances).where(eq(courseActivityInstances.trainingId, trainingId));
    return rows.map((r) => r.fingerprint);
  }

  /** The published Humely courses a new course can start from, with the content of their published version (summarised by the caller). */
  async findPlatformModels() {
    return this.database.client
      .select({
        id: trainingModules.id,
        title: trainingModules.title,
        description: trainingModules.description,
        category: trainingModules.category,
        difficulty: trainingModules.difficulty,
        durationMinutes: trainingModules.durationMinutes,
        thumbnailUrl: trainingModules.thumbnailUrl,
        publishedAt: trainingModules.publishedAt,
        content: trainingVersions.content,
      })
      .from(trainingModules)
      .innerJoin(trainingVersions, eq(trainingVersions.id, trainingModules.publishedVersionId))
      .where(and(eq(trainingModules.scope, 'PLATFORM'), eq(trainingModules.status, 'PUBLISHED')))
      .orderBy(trainingModules.title);
  }

  async slugExists(owner: string | null, slug: string) {
    const [row] = await this.database.client.select({ id: trainingModules.id }).from(trainingModules).where(and(this.ownedBy(owner), eq(trainingModules.slug, slug)));
    return Boolean(row);
  }

  /** Humely's own catalogue for its staff: every PLATFORM course whatever its status (drafts included), archived ones aside. */
  async findPlatformAll(filters: { search?: string; status?: TrainingStatus }) {
    const conditions: Array<SQL | undefined> = [
      eq(trainingModules.scope, 'PLATFORM'),
      filters.status ? eq(trainingModules.status, filters.status) : ne(trainingModules.status, 'ARCHIVED'),
      filters.search ? or(ilike(trainingModules.title, likePattern(filters.search)), ilike(trainingModules.description, likePattern(filters.search))) : undefined,
    ];
    return this.database.client
      .select({ ...LIBRARY_COLUMNS, studioDraft: sql<boolean>`${trainingModules.draftVersionId} is not null` })
      .from(trainingModules)
      .leftJoin(users, eq(users.id, trainingModules.createdBy))
      .where(and(...conditions))
      .orderBy(desc(trainingModules.updatedAt), asc(trainingModules.title));
  }

  async findPlatformById(id: string) {
    const [row] = await this.database.client
      .select({
        ...LIBRARY_COLUMNS,
        organizationId: trainingModules.organizationId,
        stepCount: sql<number>`case when jsonb_typeof(${trainingModules.content} -> 'steps') = 'array' then jsonb_array_length(${trainingModules.content} -> 'steps') else 0 end`,
        questionCount: sql<number>`case when jsonb_typeof(${trainingModules.quiz} -> 'questions') = 'array' then jsonb_array_length(${trainingModules.quiz} -> 'questions') else 0 end`,
      })
      .from(trainingModules)
      .leftJoin(users, eq(users.id, trainingModules.createdBy))
      .where(and(eq(trainingModules.id, id), eq(trainingModules.scope, 'PLATFORM')));
    return row;
  }

  /** Versions that reached learners (PUBLISHED or ARCHIVED): a course that was ever published is never hard-deleted. */
  async countPublishedVersions(trainingId: string) {
    const [row] = await this.database.client.select({ n: count() }).from(trainingVersions).where(and(eq(trainingVersions.trainingId, trainingId), ne(trainingVersions.state, 'DRAFT')));
    return row?.n ?? 0;
  }

  /** Hard delete of an owned course; its versions, images, files and activity copies go with it (ON DELETE CASCADE). */
  async deleteOwned(owner: string | null, id: string) {
    const deleted = await this.database.client.delete(trainingModules).where(and(eq(trainingModules.id, id), this.ownedBy(owner))).returning({ id: trainingModules.id });
    return deleted.length > 0;
  }

  async insert(values: typeof trainingModules.$inferInsert) {
    const [created] = await this.database.client.insert(trainingModules).values(values).returning();
    return created;
  }

  /** The training row and its version-1 draft, created together — a training never exists for a moment without a draft to
   * edit. The unique-slug retry loop in TrainingService wraps this call, so a slug collision here still rolls back cleanly. */
  async insertDraftWithFirstVersion(values: typeof trainingModules.$inferInsert, authorId: string, firstContent?: CourseDocument) {
    return this.database.client.transaction(async (tx) => {
      const [created] = await tx.insert(trainingModules).values(values).returning();
      const version = await this.insertFirstVersion(tx, created.id, values.organizationId ?? null, authorId, firstContent);
      return { ...created, draftVersionId: version.id };
    });
  }

  async update(owner: string | null, id: string, set: Partial<typeof trainingModules.$inferInsert>) {
    const [updated] = await this.database.client
      .update(trainingModules)
      .set({ ...set, updatedAt: new Date() })
      .where(and(eq(trainingModules.id, id), this.ownedBy(owner)))
      .returning();
    return updated;
  }

  // --- Course Studio versioning -------------------------------------------------------------------------------------

  /** Creates version 1 (DRAFT, empty content) for a freshly created training, and points the training at it. Always called
   * inside the same transaction as the training's own insert (see TrainingService.createDraft). */
  async insertFirstVersion(tx: Executor, trainingId: string, organizationId: string | null, createdBy: string, content: CourseDocument = { version: 1, objectives: [], sections: [] }) {
    const [version] = await tx.insert(trainingVersions).values({ trainingId, organizationId, versionNumber: 1, state: 'DRAFT', content, createdBy }).returning();
    await tx.update(trainingModules).set({ draftVersionId: version.id }).where(eq(trainingModules.id, trainingId));
    return version;
  }

  async findDraftVersion(trainingId: string) {
    const [row] = await this.database.client.select().from(trainingVersions).where(and(eq(trainingVersions.trainingId, trainingId), eq(trainingVersions.state, 'DRAFT')));
    return row;
  }

  async findVersionById(trainingId: string, versionId: string) {
    const [row] = await this.database.client.select().from(trainingVersions).where(and(eq(trainingVersions.id, versionId), eq(trainingVersions.trainingId, trainingId)));
    return row;
  }

  /** Optimistic-lock write: succeeds (and bumps `revision`) only if the row's revision still matches what the client last
   * saw. Returns undefined on a stale write — the caller turns that into a 409, never a silent overwrite. */
  async writeDraftContent(versionId: string, expectedRevision: number, content: CourseDocument) {
    const [updated] = await this.database.client
      .update(trainingVersions)
      .set({ content, revision: expectedRevision + 1, updatedAt: new Date() })
      .where(and(eq(trainingVersions.id, versionId), eq(trainingVersions.state, 'DRAFT'), eq(trainingVersions.revision, expectedRevision)))
      .returning();
    return updated;
  }

  async listVersions(trainingId: string) {
    return this.database.client
      .select({ id: trainingVersions.id, versionNumber: trainingVersions.versionNumber, state: trainingVersions.state, createdAt: trainingVersions.createdAt, publishedAt: trainingVersions.publishedAt })
      .from(trainingVersions)
      .where(eq(trainingVersions.trainingId, trainingId))
      .orderBy(desc(trainingVersions.versionNumber));
  }

  /** The whole publish transition: the current draft becomes PUBLISHED, any previously-published version is superseded to
   * ARCHIVED, the training's pointers move, and a fresh DRAFT (a copy of what was just published) is created in the same
   * transaction — so a draft to keep editing always exists, and no route ever needs to write to a PUBLISHED row. */
  async publishDraft(trainingId: string, organizationId: string | null, draftId: string, createdBy: string) {
    return this.database.client.transaction(async (tx) => {
      const [draft] = await tx.select().from(trainingVersions).where(and(eq(trainingVersions.id, draftId), eq(trainingVersions.state, 'DRAFT'))).for('update');
      if (!draft) return null;

      const now = new Date();
      await tx.update(trainingVersions).set({ state: 'ARCHIVED' }).where(and(eq(trainingVersions.trainingId, trainingId), eq(trainingVersions.state, 'PUBLISHED')));
      await tx.update(trainingVersions).set({ state: 'PUBLISHED', publishedAt: now }).where(eq(trainingVersions.id, draftId));
      const [nextDraft] = await tx
        .insert(trainingVersions)
        .values({ trainingId, organizationId, versionNumber: draft.versionNumber + 1, state: 'DRAFT', content: draft.content, createdBy })
        .returning();
      const [training] = await tx
        .update(trainingModules)
        .set({ status: 'PUBLISHED', publishedAt: now, publishedVersionId: draftId, draftVersionId: nextDraft.id, updatedAt: now })
        .where(eq(trainingModules.id, trainingId))
        .returning();
      return { training, published: { ...draft, state: 'PUBLISHED' as const, publishedAt: now }, nextDraft };
    });
  }

  /** The training's own `status` only — never touches `trainingVersions`. The PUBLISHED version stays exactly as it is (still
   * reachable as "Aperçu", and `publishedVersionId` still points at it), and the DRAFT version this training already has keeps
   * accepting edits exactly as before: nothing here was ever version-specific, so there is nothing to restore when publishing
   * again later. Course playback never re-checks this flag either (see course-learning.service's token resolution, which joins
   * straight from `trainingAssignments.versionId` — a status flip can never strand someone mid-course). */
  async unpublish(trainingId: string) {
    const [training] = await this.database.client
      .update(trainingModules)
      .set({ status: 'DRAFT', updatedAt: new Date() })
      .where(and(eq(trainingModules.id, trainingId), eq(trainingModules.status, 'PUBLISHED')))
      .returning();
    return training;
  }
}
