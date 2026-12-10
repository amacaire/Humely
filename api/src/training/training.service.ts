import { BadRequestException, ConflictException, ForbiddenException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, count, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { COURSE_IMAGES_DIR, courseFilesDirOf } from '../common/storage-paths';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { trainingAssets, trainingAssignments, trainingModules } from '../db/schema';
import { CourseContentError, MAX_COURSE_CONTENT_BYTES, validateCourseDocument, validateForPublish, type CourseDocument } from './course-content';
import { validateCourseImage } from './course-image';
import { assetIdsOf } from './course-file';
import { activityFingerprints } from './course-activity';
import { sanitizeSlideContent } from './rich-text';
import { summarizeModel } from './training-model';
import { CreateTrainingDraftDto, CreateTrainingDto, ListTrainingsQueryDto, UpdateTrainingMetadataDto } from './dto';
import { isEditableBy, normalizePaging, paginationMeta } from './library-query';
import { slugCandidate, slugify } from './slug';
import { TrainingRepository } from './training.repository';

const DEFAULT_CATEGORY = 'Sécurité générale';
const SLUG_ATTEMPTS = 8;

/** A new course that starts with one empty Text content, so the author lands on something to write in rather than on a blank page. */
function firstTextDocument(): CourseDocument {
  return { version: 1, objectives: [], sections: [{ id: `section_${randomUUID().slice(0, 8)}`, title: '', items: [{ id: `item_${randomUUID().slice(0, 8)}`, type: 'SLIDE', title: '', content: '' }] }] };
}

@Injectable()
export class TrainingService {
  constructor(
    private readonly database: DatabaseService,
    private readonly repository: TrainingRepository,
  ) {}

  // --- Library (GET/POST/PATCH/DELETE /trainings) ------------------------------------------------------------------------------

  async listLibrary(organizationId: string, query: ListTrainingsQueryDto) {
    const paging = normalizePaging(query.page, query.limit);
    const { rows, total } = await this.repository.findPage(organizationId, { search: query.search, category: query.category, status: query.status, scope: query.scope, sort: query.sort }, paging);
    return { data: rows.map((row) => ({ ...row, isPlatform: row.scope === 'PLATFORM' })), pagination: paginationMeta(paging.page, paging.limit, total) };
  }

  async getForLibrary(organizationId: string, id: string) {
    const row = await this.repository.findVisibleById(organizationId, id);
    if (!row) throw new NotFoundException('Formation introuvable.');
    const { organizationId: ownerId, stepCount, questionCount, ...metadata } = row;
    return { ...metadata, isPlatform: row.scope === 'PLATFORM', canEdit: isEditableBy(organizationId, { scope: row.scope, organizationId: ownerId }), contentSummary: { steps: Number(stepCount), questions: Number(questionCount) } };
  }

  /** The published content of a course this organization can read (a published Humely course or its own): what "Aperçu" in the library plays. */
  async getPublishedContent(organizationId: string, id: string) {
    const version = await this.repository.findPublishedVersionOf(organizationId, id);
    if (!version) throw new NotFoundException('Ce cours n’a pas encore de contenu publié.');
    return { trainingId: id, versionNumber: version.versionNumber, content: version.content as CourseDocument, publishedAt: version.publishedAt };
  }

  /** The Humely courses a new course can start from: published, with a Studio version, summarised for the gallery. Only what any organisation may already
   * read in the library — never a draft. */
  async listModels() {
    const rows = await this.repository.findPlatformModels();
    return rows.map(({ content, ...row }) => ({ ...row, ...summarizeModel(content as CourseDocument) }));
  }

  /** A new draft for this organisation made from a Humely model: the author's title, the model's metadata and a copy of its published content (files included). */
  async createFromModel(owner: string, authorId: string, modelId: string, title: string) {
    await this.libraryCourseForCopy(owner, modelId);
    return this.duplicate(owner, authorId, modelId, title);
  }

  // --- Humely staff: the platform catalogue (POST/GET/PATCH /admin/trainings) ---------------------------------------------------

  async listPlatform(query: { search?: string; status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED' }) {
    const rows = await this.repository.findPlatformAll(query);
    return { data: rows.map((row) => ({ ...row, isPlatform: true })) };
  }

  /** Same shape as the library's detail (so the very same studio reads it), with `canEdit` true: staff own the platform catalogue. */
  async getPlatform(id: string) {
    const row = await this.repository.findPlatformById(id);
    if (!row) throw new NotFoundException('Formation introuvable.');
    const { organizationId: _owner, stepCount, questionCount, ...metadata } = row;
    void _owner;
    return { ...metadata, isPlatform: true, canEdit: true, contentSummary: { steps: Number(stepCount), questions: Number(questionCount) } };
  }

  /** Always a DRAFT owned by the caller: an organization's own course (scope, tenant and author come from the session, never from
   * the request body), or — `owner === null`, only ever reached from the Humely-staff admin API — a PLATFORM course. */
  async createDraft(owner: string | null, authorId: string, input: Omit<CreateTrainingDraftDto, 'withFirstText'> & { withFirstText?: boolean }) {
    const base = slugify(input.title);
    for (let attempt = 0; attempt < SLUG_ATTEMPTS; attempt += 1) {
      const slug = slugCandidate(base, attempt);
      if (await this.repository.slugExists(owner, slug)) continue;
      try {
        return await this.repository.insertDraftWithFirstVersion(
          {
            organizationId: owner,
            scope: owner === null ? 'PLATFORM' : 'ORGANIZATION',
            status: 'DRAFT',
            title: input.title,
            slug,
            description: input.description ?? '',
            category: input.category ?? DEFAULT_CATEGORY,
            difficulty: input.difficulty ?? null,
            durationMinutes: input.durationMinutes ?? null,
            thumbnailUrl: input.thumbnailUrl ?? null,
            createdBy: authorId,
          },
          authorId,
          input.withFirstText ? firstTextDocument() : undefined,
        );
      } catch (error) {
        // Two requests racing for the same slug: the unique index decides, the loser simply takes the next suffix.
        if ((error as { code?: string })?.code === '23505') continue;
        throw error;
      }
    }
    throw new ConflictException('Impossible de générer un identifiant unique pour cette formation. Modifiez légèrement son titre.');
  }

  async updateMetadata(owner: string | null, id: string, input: UpdateTrainingMetadataDto) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');
    const changes: Partial<typeof trainingModules.$inferInsert> = {};
    if (input.title !== undefined) changes.title = input.title; // the slug is stable: renaming never breaks a link
    if (input.description !== undefined) changes.description = input.description;
    if (input.category !== undefined) changes.category = input.category;
    if (input.durationMinutes !== undefined) changes.durationMinutes = input.durationMinutes;
    if (input.difficulty !== undefined) changes.difficulty = input.difficulty;
    if (input.thumbnailUrl !== undefined) changes.thumbnailUrl = input.thumbnailUrl;
    return this.repository.update(owner, id, changes);
  }

  /** A new DRAFT copy, owned by this organization — of one of its own courses (same content: the draft's if one is open,
   * else the published version), OR of a published course from the Humely library (only ever the published content: an
   * organization never has visibility into a draft Humely staff haven't published yet, so there is nothing else to copy
   * from). Either way the copy is fully independent going forward: editing it never touches the source, and the source's
   * own assignments/campaigns are unaffected. Title suffixed "(copie)". */
  async duplicate(owner: string, authorId: string, id: string, title?: string) {
    const owned = await this.repository.findOwned(owner, id);
    const source = owned ?? (await this.libraryCourseForCopy(owner, id));
    const draft = owned ? await this.repository.findDraftVersion(owned.id) : null;
    const version = draft ?? (await this.repository.findPublishedVersionOf(owner, id));
    const copyTitle = title ?? `${source.title} (copie)`;
    const copy = await this.createDraft(owner, authorId, {
      title: copyTitle,
      description: source.description ?? '',
      category: source.category,
      difficulty: source.difficulty ?? undefined,
      durationMinutes: source.durationMinutes ?? undefined,
      thumbnailUrl: source.thumbnailUrl ?? undefined,
    });
    if (version) {
      const copyDraft = await this.getContent(owner, copy.id);
      // The files a copy may take are those of the course it copies: this organisation's own, or Humely's catalogue for a model.
      await this.updateContent(owner, copy.id, copyDraft.revision, await this.withOwnFiles(owner, copy.id, version.content as CourseDocument, source.organizationId ?? null), { trusted: true });
    }
    return { id: copy.id, title: copyTitle };
  }

  /** A copy must not point at somebody else's files: those of the SOURCE's owner (Humely's catalogue for a model, the cabinet for a portfolio push)
   * are copied into the organisation's own private storage, under new ids, and the copy's content is rewritten to use them. Files already the
   * organisation's own are shared as they are (two of its courses may show the same PDF). Any other id — a file of a third organisation that a
   * draft merely names (a draft is never checked against its files) — is never copied: the copy keeps an id it cannot open, and says so at publish.
   * Without that rule, duplicating a draft naming another organisation's file id handed over a readable copy of it. A file whose bytes are gone is
   * left out the same way. */
  async withOwnFiles(owner: string | null, copyId: string, content: CourseDocument, sourceOwner: string | null): Promise<CourseDocument> {
    const ids = assetIdsOf(content);
    if (ids.length === 0) return content;
    const rows = await this.database.client.select().from(trainingAssets).where(inArray(trainingAssets.id, ids));
    let json = JSON.stringify(content);
    for (const row of rows) {
      if ((row.organizationId ?? null) === owner) continue;
      if ((row.organizationId ?? null) !== sourceOwner) continue;
      const newId = randomUUID();
      const dir = courseFilesDirOf(owner);
      try {
        await mkdir(dir, { recursive: true });
        await copyFile(join(courseFilesDirOf(row.organizationId), row.id), join(dir, newId));
      } catch { continue; }
      await this.database.client.insert(trainingAssets).values({ id: newId, organizationId: owner, trainingId: copyId, kind: row.kind, originalName: row.originalName, mime: row.mime, sizeBytes: row.sizeBytes });
      json = json.split(row.id).join(newId);
    }
    return JSON.parse(json) as CourseDocument;
  }

  /** The Humely-library course a `duplicate()` not owned by this organization must be — anything else (another tenant's
   * course, or a nonexistent id) simply does not exist as far as this organization can tell. */
  private async libraryCourseForCopy(owner: string, id: string) {
    const row = await this.repository.findVisibleFull(owner, id);
    if (!row || row.scope !== 'PLATFORM') throw new NotFoundException('Formation introuvable.');
    if (row.status !== 'PUBLISHED') throw new ForbiddenException('Seul un cours publié peut être copié.');
    return row;
  }

  /** Logical archive (status ARCHIVED): campaigns and assignments that already reference the course keep working. Idempotent. */
  async archive(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') return { id, status: 'ARCHIVED' as const };
    await this.repository.update(owner, id, { status: 'ARCHIVED' });
    return { id, status: 'ARCHIVED' as const };
  }

  /** Hard deletion of a DRAFT that never reached learners. Anything that was published, or is still referenced (campaign, assignment, attempt),
   * can only be archived: the database refuses the delete (23503) and the author is told why. */
  async deleteDraft(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    if (training.status !== 'DRAFT') throw new ConflictException('Seul un brouillon peut être supprimé. Une formation publiée ou archivée se retire par archivage.');
    if ((await this.repository.countPublishedVersions(id)) > 0) throw new ConflictException('Cette formation a déjà été publiée : elle peut seulement être archivée.');
    try {
      await this.repository.deleteOwned(owner, id);
    } catch (error) {
      const code = (error as { code?: string; cause?: { code?: string } }).code ?? (error as { cause?: { code?: string } }).cause?.code;
      if (code === '23503') throw new ConflictException('Cette formation est déjà utilisée par une campagne ou une assignation : elle peut seulement être archivée.');
      throw error;
    }
    return { id, deleted: true as const };
  }

  /** Editable by this caller: owned and not archived — the rule every write to a course (content, images, files) follows. */
  async requireEditable(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');
    return training;
  }

  /** Readable by this caller — their own course, or a published Humely one — with who owns it (null: Humely). What viewing a course's files needs. */
  async requireVisible(owner: string | null, id: string): Promise<{ id: string; ownerId: string | null }> {
    if (owner === null) {
      const own = await this.repository.findOwned(null, id);
      if (!own) throw new NotFoundException('Formation introuvable.');
      return { id: own.id, ownerId: null };
    }
    const row = await this.repository.findVisibleById(owner, id);
    if (!row) throw new NotFoundException('Formation introuvable.');
    return { id: row.id, ownerId: row.organizationId ?? null };
  }

  /** Whether the published version of a course this organisation can read uses this file. */
  async publishedUses(organizationId: string, trainingId: string, assetId: string): Promise<boolean> {
    const version = await this.repository.findPublishedVersionOf(organizationId, trainingId);
    return Boolean(version && assetIdsOf(version.content as CourseDocument).includes(assetId.toLowerCase()));
  }

  private async hasMissingAssets(owner: string | null, content: CourseDocument): Promise<boolean> {
    const ids = assetIdsOf(content);
    if (ids.length === 0) return false;
    const found = await this.database.client.select({ id: trainingAssets.id }).from(trainingAssets).where(and(inArray(trainingAssets.id, ids), owner === null ? isNull(trainingAssets.organizationId) : eq(trainingAssets.organizationId, owner)));
    return found.length !== ids.length;
  }

  /** Owned by this organization, or a clear refusal: a Humely course is visible but not editable (403), another tenant's does not exist (404). */
  private async requireOwned(owner: string | null, id: string) {
    const owned = await this.repository.findOwned(owner, id);
    if (owned) return owned;
    // Humely staff (owner null) only ever see Humely's own catalogue: anything else simply does not exist for them.
    if (owner !== null && (await this.repository.findVisibleById(owner, id))) throw new ForbiddenException('Une formation Humely ne peut pas être modifiée.');
    throw new NotFoundException('Formation introuvable.');
  }

  // --- Course Studio: content & versioning (GET/PATCH .../content, POST .../publish, GET .../versions) --------------------

  /** The editable draft's content, for the studio to load. Same ownership rule as everything else in this section — a Humely
   * course has no studio to open (403), a course reachable only through requireOwned's 404 stays a 404. */
  async getContent(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    const draft = await this.requireDraft(training.id);
    return { trainingId: training.id, content: draft.content as CourseDocument, revision: draft.revision, updatedAt: draft.updatedAt };
  }

  private async assertActivitiesAllowed(trainingId: string, owner: string, incoming: CourseDocument, currentDraft: unknown) {
    const wanted = activityFingerprints(incoming.sections.flatMap((s) => s.items));
    if (wanted.length === 0) return;
    // What this course may already hold: what its draft and published version contain (read back through the same validation, so a round trip never looks like a change),
    // and what the library handed out for it.
    const normalised = (content: unknown): string[] => {
      try { return activityFingerprints(validateCourseDocument(content).sections.flatMap((s) => s.items)); } catch { return []; }
    };
    const published = await this.repository.findPublishedVersionOf(owner, trainingId);
    const known = new Set([...normalised(currentDraft), ...normalised(published?.content), ...(await this.repository.findActivityFingerprints(trainingId))]);
    if (wanted.some((fingerprint) => !known.has(fingerprint))) {
      throw new AppException('ACTIVITY_NOT_ALLOWED', 'Les activités interactives sont créées par Humely : ajoutez-les depuis la bibliothèque d’activités, elles ne peuvent pas être créées ni modifiées ici.', HttpStatus.FORBIDDEN);
    }
  }

  /** Autosave: replaces the draft's content wholesale (never a partial patch — one validated shape, one transaction, the same
   * choice already made for template `blocks`). `expectedRevision` is the optimistic lock: a stale write is refused (409),
   * never silently overwritten by whichever request lands last. */
  async updateContent(owner: string | null, id: string, expectedRevision: number, rawContent: unknown, options: { trusted?: boolean } = {}) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');
    const draft = await this.requireDraft(training.id);

    let content: CourseDocument;
    try {
      content = sanitizeCourseDocument(validateCourseDocument(rawContent));
      if (Buffer.byteLength(JSON.stringify(content), 'utf8') > MAX_COURSE_CONTENT_BYTES) throw new CourseContentError('Cette formation est trop volumineuse : allégez les textes ou les listes.');
    } catch (error) {
      if (error instanceof CourseContentError) throw new BadRequestException(error.message);
      throw error;
    }

    // Interactive activities are designed by Humely: an organisation's course may only hold ones the library handed out (or that were already in it). Enforced here, on the
    // server, whatever the studio shows. Humely's own catalogue (owner null) and the server's own copies (a duplicate, a portfolio push: `trusted`) are not asked.
    if (owner !== null && !options.trusted) await this.assertActivitiesAllowed(training.id, owner, content, draft.content);

    const updated = await this.repository.writeDraftContent(draft.id, expectedRevision, content);
    if (!updated) throw new ConflictException('Cette formation a été modifiée ailleurs. Rechargez son contenu avant de continuer.');
    return { trainingId: training.id, content: updated.content as CourseDocument, revision: updated.revision, updatedAt: updated.updatedAt };
  }

  /** Saves an image uploaded from the studio (a slide image or the course cover) to disk and returns the URL the studio
   * embeds. Same ownership/archived rule as updateContent — an image can't be attached to a course this caller can't edit.
   * The file's own bytes decide its format and extension (see course-image.ts); the client-supplied filename is never used,
   * which also rules out any path-traversal via a crafted filename. */
  async saveContentImage(owner: string | null, id: string, bytes: Buffer) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');

    const validated = validateCourseImage(bytes);
    if (!validated.ok) throw new BadRequestException(validated.error);

    // Humely's own platform catalogue (owner === null) gets its own bucket, same convention as everywhere else this
    // service branches on `owner` — never mixed into a real tenant's folder.
    const ownerDir = owner ?? 'platform';
    const dir = join(COURSE_IMAGES_DIR, ownerDir);
    await mkdir(dir, { recursive: true });
    const filename = `${randomUUID()}.${validated.ext}`;
    await writeFile(join(dir, filename), bytes);

    return { url: `/uploads/course-images/${ownerDir}/${filename}` };
  }

  async listVersions(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    return this.repository.listVersions(training.id);
  }

  /** Read-only: any version's content, including a long-published or archived one — proves (and lets tests prove) that
   * publishing truly never mutates a version once it stops being the draft. No restore-to-draft action exists yet (P0). */
  async getVersionContent(owner: string | null, id: string, versionId: string) {
    const training = await this.requireOwned(owner, id);
    const version = await this.repository.findVersionById(training.id, versionId);
    if (!version) throw new NotFoundException('Version introuvable.');
    return { id: version.id, versionNumber: version.versionNumber, state: version.state, content: version.content as CourseDocument, publishedAt: version.publishedAt, createdAt: version.createdAt };
  }

  /** Validates the draft (a hard block only when there is genuinely nothing to publish — see validateForPublish), then makes
   * it the published version and immediately opens a fresh draft. No route ever writes to a version once it is PUBLISHED. */
  async publish(owner: string | null, actorId: string, id: string) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être publiée.');
    const draft = await this.requireDraft(training.id);

    const content = validateCourseDocument(draft.content);
    const { blocking } = validateForPublish(content);
    // A file the course points at must still exist and belong to this organisation (the rule on the course alone cannot know that).
    if (await this.hasMissingAssets(owner, content)) blocking.push('Un fichier utilisé par la formation est introuvable : importez-le de nouveau.');
    if (blocking.length > 0) throw new AppException('PUBLISH_BLOCKED', blocking.join(' '));

    const result = await this.repository.publishDraft(training.id, owner, draft.id, actorId);
    if (!result) throw new ConflictException('Cette formation a déjà été publiée ou modifiée entre-temps. Réessayez.');
    return { trainingId: training.id, status: result.training.status, publishedAt: result.published.publishedAt, versionNumber: result.published.versionNumber, draftVersionId: result.nextDraft.id };
  }

  /** Reverts a published course to draft: it stops being offered for new assignments or picked up by an AUTO-mode
   * program's pool, but changes nothing for anyone already assigned — their own pinned version keeps playing (see
   * `unpublish`'s own doc comment on the repository side). Publishing again later is instant: the published version
   * and the draft are both left exactly as they were. */
  async unpublish(owner: string | null, id: string) {
    const training = await this.requireOwned(owner, id);
    if (training.status !== 'PUBLISHED') throw new ConflictException('Cette formation n’est pas publiée.');
    const updated = await this.repository.unpublish(training.id);
    if (!updated) throw new ConflictException('Cette formation a déjà été modifiée entre-temps. Réessayez.');
    return { trainingId: updated.id, status: updated.status };
  }

  /** Invariant: `createDraft`/`publishDraft` always leave exactly one DRAFT version behind — this is what fails loudly if that
   * invariant is ever broken, instead of silently handing the studio an undefined draft. */
  private async requireDraft(trainingId: string) {
    const draft = await this.repository.findDraftVersion(trainingId);
    if (!draft) throw new ConflictException('Aucun brouillon éditable pour cette formation.');
    return draft;
  }

  // --- Legacy / pickers (GET /training…): only PUBLISHED courses are selectable in a campaign, scenario or program ------------------

  async list(organizationId: string) {
    const modules = await this.database.client
      .select()
      .from(trainingModules)
      .where(and(eq(trainingModules.status, 'PUBLISHED'), or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, organizationId))))
      .orderBy(trainingModules.category, trainingModules.title);

    const assignmentRows = await this.database.client
      .select({ trainingId: trainingAssignments.trainingId, status: trainingAssignments.status, total: count() })
      .from(trainingAssignments)
      .where(eq(trainingAssignments.organizationId, organizationId))
      .groupBy(trainingAssignments.trainingId, trainingAssignments.status);

    const statsByModule = new Map<string, { assigned: number; completed: number }>();
    for (const row of assignmentRows) {
      const stats = statsByModule.get(row.trainingId) ?? { assigned: 0, completed: 0 };
      stats.assigned += Number(row.total);
      if (row.status === 'COMPLETED') stats.completed += Number(row.total);
      statsByModule.set(row.trainingId, stats);
    }

    return modules.map((module) => ({ ...module, isSystem: module.organizationId === null, stats: statsByModule.get(module.id) ?? { assigned: 0, completed: 0 } }));
  }

  /** Full row (content and quiz included), for the content editor. Same visibility as the library. */
  async get(organizationId: string, id: string) {
    const [module] = await this.database.client
      .select()
      .from(trainingModules)
      .where(and(eq(trainingModules.id, id), or(and(eq(trainingModules.scope, 'PLATFORM'), eq(trainingModules.status, 'PUBLISHED')), eq(trainingModules.organizationId, organizationId))));
    if (!module) throw new NotFoundException('Formation introuvable.');
    return module;
  }

  async update(organizationId: string, id: string, input: CreateTrainingDto) {
    const module = await this.requireOwned(organizationId, id);
    if (module.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');
    // A Studio course is written by the Studio only (validated content, versions, publication): the earlier editor would rename it and
    // write columns the Studio never reads, outside every rule of the Studio — including its offer (course.studio).
    if (module.draftVersionId || module.publishedVersionId) throw new ConflictException('Cette formation se modifie dans le Studio.');
    return this.repository.update(organizationId, id, {
      title: input.title,
      category: input.category,
      durationMinutes: input.durationMinutes ?? module.durationMinutes,
      content: { steps: input.steps ?? [] },
      quiz: { questions: input.questions ?? [] },
    });
  }

  /** A course that can be attached to a campaign: visible to this organization AND published. Throws otherwise. */
  async assertSelectable(organizationId: string, trainingId: string) {
    const [training] = await this.database.client
      .select({ id: trainingModules.id })
      .from(trainingModules)
      .where(and(eq(trainingModules.id, trainingId), eq(trainingModules.status, 'PUBLISHED'), or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, organizationId))));
    if (!training) throw new NotFoundException('Formation introuvable ou non publiée.');
  }

  /**
   * A campaign with a linked training module calls this the moment someone clicks. `versionId` is pinned
   * from the module's own publishedVersionId here — the same rule course-learning.service.ts's bulk-assign
   * already follows — so the assignment is immediately playable through the Course Studio reader (/cours/:token)
   * if that module has ever been published there; left null (same as before this fix) for a module that only
   * ever had the legacy inline training_modules.quiz, which that reader cannot resolve. No access token is
   * generated here: unlike a bulk assignment, nothing e-mails this one out, so a raw token minted now would
   * have nowhere to go — see regenerateAccessToken() for how the person actually reaches it.
   */
  /**
   * The person's assignment of this course outside programs — reused whichever campaign (or manual assignment) created it.
   * The database allows only ONE such assignment of a Studio course per person (training_assignments_course_person_idx, on
   * training + employee, not on campaign): looking it up per campaign used to miss the one made by an earlier campaign or by
   * hand, and the insert then failed on that index — turning the click on a second campaign into a "link no longer valid"
   * page. A concurrent insert (double click) is absorbed by the same index and the row read back.
   */
  async assign(organizationId: string, trainingId: string, employeeId: string, campaignId?: string) {
    const find = async () => {
      const rows = await this.database.client
        .select()
        .from(trainingAssignments)
        .where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.trainingId, trainingId), eq(trainingAssignments.employeeId, employeeId), isNull(trainingAssignments.programId)))
        .orderBy(desc(trainingAssignments.createdAt));
      // Prefer this campaign's own (legacy rows may exist per campaign), else the one that holds the uniqueness slot.
      return rows.find((r) => (campaignId ? r.campaignId === campaignId : r.campaignId === null)) ?? rows.find((r) => r.versionId !== null) ?? rows[0];
    };

    const [module] = await this.database.client.select({ publishedVersionId: trainingModules.publishedVersionId }).from(trainingModules).where(eq(trainingModules.id, trainingId));
    const versionId = module?.publishedVersionId ?? null;
    const existing = await find();
    // A Studio course (versionId) holds one slot per person: reuse it. A legacy module without content keeps its old per-campaign rows.
    if (existing && (versionId !== null || existing.campaignId === (campaignId ?? null))) return existing;

    const [created] = await this.database.client
      .insert(trainingAssignments)
      .values({ organizationId, trainingId, employeeId, campaignId, versionId, status: 'ASSIGNED' })
      .onConflictDoNothing()
      .returning();
    return created ?? (await find())!;
  }

  /**
   * Mints a brand new link for an assignment, unconditionally overwriting any previous one — safe only because
   * the one caller of this (LearningService's post-phishing "your assigned course" redirect) is also the ONLY
   * place this specific assignment's link is ever handed out: it's never e-mailed, so regenerating it here can
   * never break a link sitting in someone's inbox the way course-learning.service's own regenerateLink() would.
   * Written to launchTokenHash so the link of the course e-mail keeps working. A fresh token on every click keeps the course reachable from the post-phishing page indefinitely, instead
   * of a one-shot link that would quietly stop working the moment someone navigated back here a second time.
   */
  async regenerateAccessToken(assignmentId: string): Promise<string | null> {
    const [assignment] = await this.database.client.select({ versionId: trainingAssignments.versionId }).from(trainingAssignments).where(eq(trainingAssignments.id, assignmentId));
    if (!assignment?.versionId) return null;
    const token = generateSecureToken();
    await this.database.client.update(trainingAssignments).set({ launchTokenHash: hashToken(token) }).where(eq(trainingAssignments.id, assignmentId));
    return token;
  }
}

/** Runs every SLIDE's rich-text `content` through sanitizeSlideContent — the one place in the whole write path where that
 * happens. Kept outside course-content.ts (see that file's header) so the pure/Jest-testable validator never imports
 * sanitize-html; called right after validateCourseDocument succeeds, on an already shape-valid document. */
function sanitizeCourseDocument(doc: CourseDocument): CourseDocument {
  return { ...doc, sections: doc.sections.map((section) => ({ ...section, items: section.items.map((item) => (item.type === 'SLIDE' ? { ...item, content: sanitizeSlideContent(item.content) } : item)) })) };
}
