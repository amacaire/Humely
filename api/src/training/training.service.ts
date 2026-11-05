import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { and, count, desc, eq, isNull, or } from 'drizzle-orm';
import { AppException } from '../common/app-exception';
import { COURSE_IMAGES_DIR } from '../common/storage-paths';
import { generateSecureToken, hashToken } from '../common/tokens';
import { DatabaseService } from '../db/database.service';
import { trainingAssignments, trainingModules } from '../db/schema';
import { CourseContentError, validateCourseDocument, validateForPublish, type CourseDocument } from './course-content';
import { validateCourseImage } from './course-image';
import { sanitizeSlideContent } from './rich-text';
import { CreateTrainingDraftDto, CreateTrainingDto, ListTrainingsQueryDto, UpdateTrainingMetadataDto } from './dto';
import { isEditableBy, normalizePaging, paginationMeta } from './library-query';
import { slugCandidate, slugify } from './slug';
import { TrainingRepository } from './training.repository';

const DEFAULT_CATEGORY = 'Sécurité générale';
const SLUG_ATTEMPTS = 8;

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
  async createDraft(owner: string | null, authorId: string, input: CreateTrainingDraftDto) {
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
  async duplicate(owner: string, authorId: string, id: string) {
    const owned = await this.repository.findOwned(owner, id);
    const source = owned ?? (await this.libraryCourseForCopy(owner, id));
    const draft = owned ? await this.repository.findDraftVersion(owned.id) : null;
    const version = draft ?? (await this.repository.findPublishedVersionOf(owner, id));
    const copy = await this.createDraft(owner, authorId, {
      title: `${source.title} (copie)`,
      description: source.description ?? '',
      category: source.category,
      difficulty: source.difficulty ?? undefined,
      durationMinutes: source.durationMinutes ?? undefined,
      thumbnailUrl: source.thumbnailUrl ?? undefined,
    });
    if (version) {
      const copyDraft = await this.getContent(owner, copy.id);
      await this.updateContent(owner, copy.id, copyDraft.revision, version.content);
    }
    return { id: copy.id, title: `${source.title} (copie)` };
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

  /** Autosave: replaces the draft's content wholesale (never a partial patch — one validated shape, one transaction, the same
   * choice already made for template `blocks`). `expectedRevision` is the optimistic lock: a stale write is refused (409),
   * never silently overwritten by whichever request lands last. */
  async updateContent(owner: string | null, id: string, expectedRevision: number, rawContent: unknown) {
    const training = await this.requireOwned(owner, id);
    if (training.status === 'ARCHIVED') throw new ConflictException('Cette formation est archivée et ne peut plus être modifiée.');
    const draft = await this.requireDraft(training.id);

    let content: CourseDocument;
    try {
      content = sanitizeCourseDocument(validateCourseDocument(rawContent));
    } catch (error) {
      if (error instanceof CourseContentError) throw new BadRequestException(error.message);
      throw error;
    }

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
