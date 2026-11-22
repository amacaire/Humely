import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull, or } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaigns, emailTemplates, pageTemplates, scenarios, scenarioTags, scenarioVersions, tags, trainingModules } from '../db/schema';
import { sanitizeTemplateHtmlAllowingStyle } from '../common/html-sanitizer';
import { AppException } from '../common/app-exception';
import { CacheService } from '../common/cache.service';
import { slugCandidate, slugify } from '../training/slug';
import { CreateScenarioDto, UpdateScenarioContentDto, UpdateScenarioMetadataDto } from './dto';

import { publicLibrary } from '../library/library-content';

/** Tenants see a library template's card metadata, never its answer key or clue text. */
const withPublicLibrary = <T extends { library?: unknown }>(row: T): T => ({ ...row, library: publicLibrary(row.library) });

const CATALOG_CACHE_KEY = 'scenarios:catalog:published';
const CATALOG_CACHE_TTL_SECONDS = 300;

type ScenarioRow = typeof scenarios.$inferSelect;
type VersionRow = typeof scenarioVersions.$inferSelect;

@Injectable()
export class ScenariosService {
  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
  ) {}

  // ------------------------------------------------------------------------------------------
  // Tenant-facing catalog
  // ------------------------------------------------------------------------------------------

  /** Global PUBLISHED scenarios (the shared catalog) plus the caller's own scenarios of any
   * status — an organization always sees and can keep using its own drafts/customizations, but
   * never another organization's, and never a global scenario that isn't (or is no longer)
   * offered. The global half is identical for every organization and is the expensive/shared part
   * worth caching (see getCachedGlobalCatalog); the tenant's own handful of scenarios is always
   * read fresh and merged in, then filters/search are applied in memory over the combined —
   * still small at this product's scale — result set. */
  async list(organizationId: string, filters: { search?: string; category?: string; difficulty?: string; objective?: string; tag?: string } = {}) {
    const [globalPublished, ownRows] = await Promise.all([
      this.getCachedGlobalCatalog(),
      this.database.client.select().from(scenarios).where(eq(scenarios.organizationId, organizationId)),
    ]);
    let combined = [...globalPublished, ...ownRows].sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name));

    if (filters.category) combined = combined.filter((r) => r.category === filters.category);
    if (filters.difficulty) combined = combined.filter((r) => r.difficulty === filters.difficulty);
    if (filters.objective) combined = combined.filter((r) => r.objective === filters.objective);
    if (filters.search) {
      const term = filters.search.toLowerCase();
      combined = combined.filter((r) => r.name.toLowerCase().includes(term) || r.category.toLowerCase().includes(term) || r.subject.toLowerCase().includes(term));
    }

    const withTags = (await this.attachTags(combined)).map(withPublicLibrary);
    if (filters.tag) {
      return withTags.filter((r) => r.tags.includes(filters.tag!));
    }
    return withTags;
  }

  /** The one query every organization's catalog view shares — read-through cached, invalidated by
   * publish/unpublish/archive/metadata-update (see invalidateCatalogCache). */
  private async getCachedGlobalCatalog(): Promise<ScenarioRow[]> {
    const cached = await this.cache.get<ScenarioRow[]>(CATALOG_CACHE_KEY);
    if (cached) return cached;
    const rows = await this.database.client.select().from(scenarios).where(and(isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')));
    await this.cache.set(CATALOG_CACHE_KEY, rows, CATALOG_CACHE_TTL_SECONDS);
    return rows;
  }

  async get(organizationId: string, id: string) {
    const scenario = await this.findVisible(organizationId, id);
    const [withTags] = await this.attachTags([scenario]);
    return withPublicLibrary(withTags);
  }

  async getVersion(organizationId: string, scenarioId: string, versionId: string) {
    await this.findVisible(organizationId, scenarioId);
    const [version] = await this.database.client
      .select()
      .from(scenarioVersions)
      .where(and(eq(scenarioVersions.id, versionId), eq(scenarioVersions.scenarioId, scenarioId)));
    if (!version) throw new NotFoundException('Version introuvable.');
    return version;
  }

  /** A tenant's own scenario is immediately usable — no draft/publish ceremony, matching the
   * simplicity tenants already had before this feature. Under the hood it still goes through the
   * exact same versioning machinery as a platform-curated one (create() → v1 PUBLISHED
   * immediately), so a campaign that later references it snapshots a real, immutable version like
   * any other. */
  async create(organizationId: string, userId: string, input: CreateScenarioDto) {
    if (input.trainingId) await this.assertTrainingVisible(organizationId, input.trainingId);
    const content = await this.resolveNewEmailContent(organizationId, input);
    const landingPageTemplateId = await this.resolveNewLandingPageTemplateId(organizationId, input.landingPageTemplateId);

    const [created] = await this.database.client
      .insert(scenarios)
      .values({
        organizationId,
        source: 'CUSTOM',
        name: input.name,
        category: input.category,
        difficulty: input.difficulty ?? 'MEDIUM',
        objective: input.objective,
        channel: input.channel ?? 'EMAIL',
        language: input.language ?? 'fr',
        trainingId: input.trainingId,
        isRecommended: false,
        subject: content.subject,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        bodyHtml: content.bodyHtml,
        redFlags: input.redFlags ?? [],
        landingPageTemplateId,
        emailTemplateId: content.emailTemplateId,
        status: 'PUBLISHED',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    const version = await this.insertVersion(created.id, userId, 1, 'PUBLISHED', {
      name: created.name,
      category: created.category,
      difficulty: created.difficulty,
      objective: created.objective,
      subject: created.subject,
      senderName: created.senderName,
      senderEmail: created.senderEmail,
      bodyHtml: created.bodyHtml,
      redFlags: created.redFlags as string[],
      trainingId: created.trainingId,
      landingPageTemplateId: created.landingPageTemplateId,
      emailTemplateId: created.emailTemplateId,
    });

    await this.database.client.update(scenarios).set({ publishedVersionId: version.id }).where(eq(scenarios.id, created.id));
    if (input.tags?.length) await this.setTags(created.id, input.tags);

    return this.get(organizationId, created.id);
  }

  /** "Utiliser" (reference the global version directly) vs "Dupliquer" (this method): a full,
   * independent copy owned by the caller's organization, editable without ever touching the
   * original. Copies the source's *published* content — never a draft the admin hasn't finished. */
  async duplicate(organizationId: string, userId: string, sourceId: string) {
    const source = await this.findVisible(organizationId, sourceId);
    if (!source.publishedVersionId) {
      throw new AppException('SCENARIO_NOT_PUBLISHED', "Ce scénario n'a pas encore de contenu publié à dupliquer.");
    }
    const [version] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, source.publishedVersionId));
    if (!version) throw new NotFoundException('Version introuvable.');

    const copy = await this.create(organizationId, userId, {
      name: `${source.name} (copie)`.slice(0, 255),
      category: source.category,
      difficulty: source.difficulty,
      objective: source.objective ?? undefined,
      trainingId: source.trainingId ?? undefined,
      subject: version.subject,
      senderName: version.senderName,
      senderEmail: version.senderEmail,
      bodyHtml: version.bodyHtml,
      redFlags: version.redFlags as string[],
    });
    // A copy of a library template keeps its landing page, source e-mail template pointer and learning
    // content (tenant-owned from now on; the global template itself is never touched). If the copy's
    // text is edited later, clues that no longer match simply stop being anchored.
    if (version.landingPageTemplateId || version.emailTemplateId || Object.keys((version.library as object) ?? {}).length > 0) {
      const { slug: _slug, ...library } = (version.library ?? {}) as Record<string, unknown>;
      void _slug;
      await this.database.client.update(scenarios).set({ landingPageTemplateId: version.landingPageTemplateId, emailTemplateId: version.emailTemplateId, library }).where(eq(scenarios.id, copy.id));
      await this.database.client.update(scenarioVersions).set({ landingPageTemplateId: version.landingPageTemplateId, emailTemplateId: version.emailTemplateId, library }).where(eq(scenarioVersions.scenarioId, copy.id));
    }
    return copy;
  }

  /** Tenant self-service edit of their own scenario — always auto-publishes (see class doc on
   * create()): a new version is created (or the still-open draft updated) and immediately
   * published, so the tenant experience stays "edit, save, done" while every edit is still a real,
   * separately-addressable, immutable version underneath. */
  async update(organizationId: string, userId: string, id: string, input: UpdateScenarioMetadataDto & UpdateScenarioContentDto, actorPermissions: string[]) {
    const scenario = await this.requireOwnedByOrg(organizationId, id);
    if (!actorPermissions.includes('templates.edit_org') && !(actorPermissions.includes('templates.edit_own') && scenario.createdBy === userId)) {
      throw new ForbiddenException('Vous ne pouvez modifier que vos propres scénarios.');
    }
    if (input.trainingId) await this.assertTrainingVisible(organizationId, input.trainingId);

    const metadataPatch: Partial<ScenarioRow> = {};
    if (input.name !== undefined) metadataPatch.name = input.name;
    if (input.category !== undefined) metadataPatch.category = input.category;
    if (input.difficulty !== undefined) metadataPatch.difficulty = input.difficulty;
    if (input.objective !== undefined) metadataPatch.objective = input.objective;
    if (input.trainingId !== undefined) metadataPatch.trainingId = input.trainingId;
    if (input.isRecommended !== undefined) metadataPatch.isRecommended = input.isRecommended;

    const contentTouched = input.subject !== undefined || input.senderName !== undefined || input.senderEmail !== undefined || input.bodyHtml !== undefined || input.redFlags !== undefined
      || input.emailTemplateId !== undefined || input.landingPageTemplateId !== undefined;
    if (contentTouched) {
      await this.editContent(scenario.id, userId, input, { autoPublish: true, organizationId });
    }
    if (Object.keys(metadataPatch).length > 0) {
      await this.database.client.update(scenarios).set({ ...metadataPatch, updatedBy: userId, updatedAt: new Date() }).where(eq(scenarios.id, id));
    }
    if (input.tags !== undefined) await this.setTags(id, input.tags);

    return this.get(organizationId, id);
  }

  async delete(organizationId: string, id: string) {
    const scenario = await this.requireOwnedByOrg(organizationId, id);
    const usage = await this.usageCount(id);
    if (usage > 0) {
      throw new ForbiddenException(`Ce scénario est utilisé par ${usage} campagne(s) et ne peut pas être supprimé — archivez-le à la place.`);
    }
    await this.database.client.delete(scenarios).where(eq(scenarios.id, scenario.id));
    return { id, deleted: true };
  }

  async listTags() {
    const rows = await this.database.client
      .select({ id: tags.id, name: tags.name, usage: count(scenarioTags.scenarioId) })
      .from(tags)
      .leftJoin(scenarioTags, eq(scenarioTags.tagId, tags.id))
      .groupBy(tags.id)
      .orderBy(asc(tags.name));
    return rows.map((r) => ({ ...r, usage: Number(r.usage) }));
  }

  // ------------------------------------------------------------------------------------------
  // Platform-admin surface — global catalog only (organizationId IS NULL)
  // ------------------------------------------------------------------------------------------

  async adminList(filters: { status?: string; category?: string } = {}) {
    const conditions = [isNull(scenarios.organizationId)];
    if (filters.status) conditions.push(eq(scenarios.status, filters.status as ScenarioRow['status']));
    if (filters.category) conditions.push(eq(scenarios.category, filters.category));

    const rows = await this.database.client
      .select()
      .from(scenarios)
      .where(and(...conditions))
      .orderBy(desc(scenarios.updatedAt));

    const withTags = await this.attachTags(rows);
    const usageByScenario = await this.usageCountByScenarios(rows.map((r) => r.id));
    return withTags.map((r) => ({ ...r, usage: usageByScenario.get(r.id) ?? 0 }));
  }

  async adminGet(id: string) {
    const scenario = await this.requireGlobal(id);
    const [withTags] = await this.attachTags([scenario]);
    const usage = await this.usageCount(id);
    const versions = await this.listVersions(id);
    return { ...withTags, usage, versions };
  }

  async adminCreate(userId: string, input: CreateScenarioDto) {
    if (input.trainingId) await this.assertTrainingExists(input.trainingId);
    const content = await this.resolveNewEmailContent(null, input);
    const landingPageTemplateId = await this.resolveNewLandingPageTemplateId(null, input.landingPageTemplateId);

    const [created] = await this.database.client
      .insert(scenarios)
      .values({
        organizationId: null,
        source: 'SYSTEM',
        name: input.name,
        category: input.category,
        difficulty: input.difficulty ?? 'MEDIUM',
        objective: input.objective,
        channel: input.channel ?? 'EMAIL',
        language: input.language ?? 'fr',
        trainingId: input.trainingId,
        isRecommended: input.isRecommended ?? false,
        subject: content.subject,
        senderName: input.senderName,
        senderEmail: input.senderEmail,
        bodyHtml: content.bodyHtml,
        redFlags: input.redFlags ?? [],
        landingPageTemplateId,
        emailTemplateId: content.emailTemplateId,
        status: 'DRAFT',
        createdBy: userId,
        updatedBy: userId,
      })
      .returning();

    const version = await this.insertVersion(created.id, userId, 1, 'DRAFT', {
      name: created.name,
      category: created.category,
      difficulty: created.difficulty,
      objective: created.objective,
      subject: created.subject,
      senderName: created.senderName,
      senderEmail: created.senderEmail,
      bodyHtml: created.bodyHtml,
      redFlags: created.redFlags as string[],
      trainingId: created.trainingId,
      landingPageTemplateId: created.landingPageTemplateId,
      emailTemplateId: created.emailTemplateId,
    });
    await this.database.client.update(scenarios).set({ draftVersionId: version.id }).where(eq(scenarios.id, created.id));
    if (input.tags?.length) await this.setTags(created.id, input.tags);

    return this.adminGet(created.id);
  }

  async adminUpdateMetadata(userId: string, id: string, input: UpdateScenarioMetadataDto) {
    const scenario = await this.requireGlobal(id);
    if (input.trainingId) await this.assertTrainingExists(input.trainingId);

    const patch: Partial<ScenarioRow> = { updatedBy: userId, updatedAt: new Date() };
    if (input.name !== undefined) patch.name = input.name;
    if (input.category !== undefined) patch.category = input.category;
    if (input.difficulty !== undefined) patch.difficulty = input.difficulty;
    if (input.objective !== undefined) patch.objective = input.objective;
    if (input.trainingId !== undefined) patch.trainingId = input.trainingId;
    if (input.isRecommended !== undefined) patch.isRecommended = input.isRecommended;

    await this.database.client.update(scenarios).set(patch).where(eq(scenarios.id, scenario.id));
    if (input.tags !== undefined) await this.setTags(id, input.tags);
    await this.invalidateCatalogCache();
    return this.adminGet(id);
  }

  async listVersions(id: string) {
    await this.requireGlobal(id);
    return this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.scenarioId, id)).orderBy(desc(scenarioVersions.versionNumber));
  }

  /** Starts a new editable draft. Only one draft may be open at a time (no forking) — seeds its
   * content from the currently published version (or the latest version at all, for a template
   * that was never published), so editing always starts from "what's live" rather than blank. */
  async createNewVersion(id: string, userId: string) {
    const scenario = await this.requireGlobal(id);
    if (scenario.draftVersionId) {
      throw new ConflictException('Une version brouillon est déjà en cours pour ce template — publiez-la ou continuez à la modifier.');
    }
    const baseVersionId = scenario.publishedVersionId ?? (await this.latestVersion(id))?.id;
    if (!baseVersionId) throw new NotFoundException('Aucune version existante à partir de laquelle créer un brouillon.');
    const [base] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, baseVersionId));

    // A version coupled to a library template re-pulls its subject/body fresh here, rather than carrying the
    // previous version's copy forward as-is — the same "content and its claimed source must never be allowed to
    // silently diverge" invariant editContent() already enforces on every explicit edit (see its own comment),
    // now also enforced on every new draft opened from a published one. Without this, a template edited after a
    // scenario was last coupled to it stays silently stale forever: each "create a new version to edit" carries
    // the old copy forward again, never re-syncing even across many versions.
    let subject = base.subject;
    let bodyHtml = base.bodyHtml;
    if (base.emailTemplateId) {
      const template = await this.requireTemplateVisible(emailTemplates, null, base.emailTemplateId, "Modèle d'e-mail introuvable.");
      subject = template.subject;
      bodyHtml = sanitizeTemplateHtmlAllowingStyle(template.body);
    }

    const nextNumber = ((await this.latestVersion(id))?.versionNumber ?? 0) + 1;
    const version = await this.insertVersion(id, userId, nextNumber, 'DRAFT', {
      name: base.name,
      category: base.category,
      difficulty: base.difficulty,
      objective: base.objective,
      subject,
      senderName: base.senderName,
      senderEmail: base.senderEmail,
      bodyHtml,
      redFlags: base.redFlags as string[],
      trainingId: base.trainingId,
      landingPageTemplateId: base.landingPageTemplateId,
      emailTemplateId: base.emailTemplateId,
    });
    await this.database.client.update(scenarios).set({ draftVersionId: version.id, updatedBy: userId, updatedAt: new Date() }).where(eq(scenarios.id, id));
    return version;
  }

  async updateVersionContent(id: string, versionId: string, userId: string, input: UpdateScenarioContentDto) {
    const scenario = await this.requireGlobal(id);
    if (scenario.draftVersionId !== versionId) {
      throw new ConflictException("Seule la version brouillon en cours peut être modifiée — une version publiée est immuable.");
    }
    await this.editContent(id, userId, input, { autoPublish: false, organizationId: null });
    return this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, versionId)).then(([v]) => v);
  }

  /** The one place a version ever becomes PUBLISHED — and the one place the pre-publish
   * validation from the brief (non-empty subject/sender/body, sanitized HTML not stripped to
   * nothing, training exists if set) is enforced, so nothing incomplete ever reaches a client. */
  async publish(id: string, userId: string) {
    const scenario = await this.requireGlobal(id);
    if (!scenario.draftVersionId) {
      throw new ConflictException('Aucune version brouillon à publier.');
    }
    const [draft] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, scenario.draftVersionId));
    this.assertPublishable(draft);

    // Every published platform template is reachable from /campaigns/library — the slug is its
    // stable identifier there, same mechanism as the curated seed templates (see the column
    // comment in db/schema.ts). Assigned once, on this first publish; never reassigned afterwards,
    // so a later rename never changes a template's identity or breaks an existing link to it.
    const slug = scenario.slug ?? (await this.generateUniqueGlobalSlug(draft.name));

    const now = new Date();
    await this.database.client.update(scenarioVersions).set({ status: 'PUBLISHED', publishedAt: now }).where(eq(scenarioVersions.id, draft.id));
    if (scenario.publishedVersionId) {
      await this.database.client.update(scenarioVersions).set({ status: 'ARCHIVED' }).where(eq(scenarioVersions.id, scenario.publishedVersionId));
    }
    await this.database.client
      .update(scenarios)
      .set({
        publishedVersionId: draft.id,
        draftVersionId: null,
        status: 'PUBLISHED',
        publishedAt: now,
        updatedBy: userId,
        updatedAt: now,
        subject: draft.subject,
        senderName: draft.senderName,
        senderEmail: draft.senderEmail,
        bodyHtml: draft.bodyHtml,
        redFlags: draft.redFlags,
        landingPageTemplateId: draft.landingPageTemplateId,
        emailTemplateId: draft.emailTemplateId,
        slug,
      })
      .where(eq(scenarios.id, id));

    await this.invalidateCatalogCache();
    return this.adminGet(id);
  }

  private async generateUniqueGlobalSlug(name: string): Promise<string> {
    const base = slugify(name);
    for (let attempt = 0; ; attempt += 1) {
      const candidate = slugCandidate(base, attempt);
      const [existing] = await this.database.client.select({ id: scenarios.id }).from(scenarios).where(and(isNull(scenarios.organizationId), eq(scenarios.slug, candidate)));
      if (!existing) return candidate;
    }
  }

  async unpublish(id: string, userId: string) {
    const scenario = await this.requireGlobal(id);
    if (scenario.status !== 'PUBLISHED') {
      throw new ConflictException('Seul un template publié peut être dépublié.');
    }
    await this.database.client.update(scenarios).set({ status: 'UNPUBLISHED', updatedBy: userId, updatedAt: new Date() }).where(eq(scenarios.id, id));
    await this.invalidateCatalogCache();
    return this.adminGet(id);
  }

  async archive(id: string, userId: string) {
    const scenario = await this.requireGlobal(id);
    await this.database.client.update(scenarios).set({ status: 'ARCHIVED', archivedAt: new Date(), updatedBy: userId, updatedAt: new Date() }).where(eq(scenarios.id, scenario.id));
    await this.invalidateCatalogCache();
    return this.adminGet(id);
  }

  async adminDelete(id: string) {
    const scenario = await this.requireGlobal(id);
    const usage = await this.usageCount(id);
    if (usage > 0) {
      throw new ForbiddenException(`Ce template est utilisé par ${usage} campagne(s) — archivez-le au lieu de le supprimer, l'historique doit rester consultable.`);
    }
    await this.database.client.delete(scenarios).where(eq(scenarios.id, scenario.id));
    await this.invalidateCatalogCache();
    return { id, deleted: true };
  }

  // ------------------------------------------------------------------------------------------
  // Shared internals
  // ------------------------------------------------------------------------------------------

  private assertPublishable(version: VersionRow) {
    const problems: string[] = [];
    if (!version.subject.trim()) problems.push('le sujet est vide');
    if (!version.senderName.trim()) problems.push("le nom de l'expéditeur est vide");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(version.senderEmail)) problems.push("l'adresse d'expéditeur est invalide");
    const sanitized = sanitizeTemplateHtmlAllowingStyle(version.bodyHtml).trim();
    if (!sanitized) problems.push("le contenu HTML est vide une fois nettoyé des balises non autorisées");
    if (problems.length > 0) {
      throw new AppException('TEMPLATE_NOT_PUBLISHABLE', `Impossible de publier : ${problems.join(', ')}.`);
    }
  }

  /** Shared by the tenant's auto-publishing update() and the admin's explicit draft editing —
   * both ultimately just "write to the open draft, or open one if none exists," differing only in
   * whether the result is published immediately. */
  private async editContent(scenarioId: string, userId: string, input: UpdateScenarioContentDto, options: { autoPublish: boolean; organizationId: string | null }) {
    const [scenario] = await this.database.client.select().from(scenarios).where(eq(scenarios.id, scenarioId));
    let versionId = scenario.draftVersionId;

    // A real emailTemplateId pulls subject+body from the library and wins over any manually-typed
    // subject/bodyHtml in the same call. Anything else that touches subject/bodyHtml/emailTemplateId
    // (including an explicit null) is "manual content" and clears a previously-coupled template —
    // content and its claimed source must never be allowed to silently diverge.
    let subject: string | undefined;
    let bodyHtml: string | undefined;
    let emailTemplateId: string | null | undefined;
    if (input.emailTemplateId) {
      const template = await this.requireTemplateVisible(emailTemplates, options.organizationId, input.emailTemplateId, "Modèle d'e-mail introuvable.");
      subject = template.subject;
      bodyHtml = sanitizeTemplateHtmlAllowingStyle(template.body);
      emailTemplateId = template.id;
    } else if (input.emailTemplateId !== undefined || input.subject !== undefined || input.bodyHtml !== undefined) {
      subject = input.subject;
      bodyHtml = input.bodyHtml !== undefined ? sanitizeTemplateHtmlAllowingStyle(input.bodyHtml) : undefined;
      emailTemplateId = null;
    }

    let landingPageTemplateId: string | null | undefined;
    if (input.landingPageTemplateId !== undefined) {
      landingPageTemplateId = input.landingPageTemplateId === null
        ? null
        : (await this.requireTemplateVisible(pageTemplates, options.organizationId, input.landingPageTemplateId, 'Page d’atterrissage introuvable.')).id;
    }

    if (!versionId) {
      const latest = await this.latestVersion(scenarioId);
      const nextNumber = (latest?.versionNumber ?? 0) + 1;
      const base = latest ?? {
        name: scenario.name, category: scenario.category, difficulty: scenario.difficulty, objective: scenario.objective,
        subject: scenario.subject, senderName: scenario.senderName, senderEmail: scenario.senderEmail, bodyHtml: scenario.bodyHtml,
        redFlags: scenario.redFlags as string[], trainingId: scenario.trainingId,
        landingPageTemplateId: scenario.landingPageTemplateId, emailTemplateId: scenario.emailTemplateId,
      };
      const version = await this.insertVersion(scenarioId, userId, nextNumber, 'DRAFT', {
        name: base.name, category: base.category, difficulty: base.difficulty, objective: base.objective,
        subject: subject ?? base.subject, senderName: input.senderName ?? base.senderName,
        senderEmail: input.senderEmail ?? base.senderEmail,
        bodyHtml: bodyHtml ?? base.bodyHtml,
        redFlags: input.redFlags ?? (base.redFlags as string[]),
        trainingId: base.trainingId,
        landingPageTemplateId: landingPageTemplateId !== undefined ? landingPageTemplateId : (base.landingPageTemplateId ?? null),
        emailTemplateId: emailTemplateId !== undefined ? emailTemplateId : (base.emailTemplateId ?? null),
      });
      versionId = version.id;
      await this.database.client.update(scenarios).set({ draftVersionId: versionId }).where(eq(scenarios.id, scenarioId));
    } else {
      const patch: Partial<VersionRow> = {};
      if (subject !== undefined) patch.subject = subject;
      if (input.senderName !== undefined) patch.senderName = input.senderName;
      if (input.senderEmail !== undefined) patch.senderEmail = input.senderEmail;
      if (bodyHtml !== undefined) patch.bodyHtml = bodyHtml;
      if (input.redFlags !== undefined) patch.redFlags = input.redFlags;
      if (emailTemplateId !== undefined) patch.emailTemplateId = emailTemplateId;
      if (landingPageTemplateId !== undefined) patch.landingPageTemplateId = landingPageTemplateId;
      if (Object.keys(patch).length > 0) {
        await this.database.client.update(scenarioVersions).set(patch).where(eq(scenarioVersions.id, versionId));
      }
    }

    // Keep scenarios' denormalized "current content" fields in sync with the open draft, so the
    // admin catalog/preview reflects in-progress edits without joining to versions.
    const [current] = await this.database.client.select().from(scenarioVersions).where(eq(scenarioVersions.id, versionId));
    await this.database.client
      .update(scenarios)
      .set({
        subject: current.subject, senderName: current.senderName, senderEmail: current.senderEmail, bodyHtml: current.bodyHtml, redFlags: current.redFlags,
        landingPageTemplateId: current.landingPageTemplateId, emailTemplateId: current.emailTemplateId,
        updatedBy: userId, updatedAt: new Date(),
      })
      .where(eq(scenarios.id, scenarioId));

    if (options.autoPublish) {
      const [refreshed] = await this.database.client.select().from(scenarios).where(eq(scenarios.id, scenarioId));
      this.assertPublishable(current);
      const now = new Date();
      await this.database.client.update(scenarioVersions).set({ status: 'PUBLISHED', publishedAt: now }).where(eq(scenarioVersions.id, versionId));
      if (refreshed.publishedVersionId && refreshed.publishedVersionId !== versionId) {
        await this.database.client.update(scenarioVersions).set({ status: 'ARCHIVED' }).where(eq(scenarioVersions.id, refreshed.publishedVersionId));
      }
      await this.database.client
        .update(scenarios)
        .set({ publishedVersionId: versionId, draftVersionId: null, status: 'PUBLISHED', publishedAt: now })
        .where(eq(scenarios.id, scenarioId));
    }
  }

  private async insertVersion(
    scenarioId: string,
    userId: string,
    versionNumber: number,
    status: 'DRAFT' | 'PUBLISHED',
    content: {
      name: string; category: string; difficulty: string; objective: string | null; subject: string; senderName: string; senderEmail: string; bodyHtml: string; redFlags: string[]; trainingId: string | null;
      landingPageTemplateId?: string | null; emailTemplateId?: string | null;
    },
  ) {
    const [version] = await this.database.client
      .insert(scenarioVersions)
      .values({
        scenarioId,
        versionNumber,
        status,
        name: content.name,
        category: content.category,
        difficulty: content.difficulty,
        objective: content.objective,
        subject: content.subject,
        senderName: content.senderName,
        senderEmail: content.senderEmail,
        bodyHtml: sanitizeTemplateHtmlAllowingStyle(content.bodyHtml),
        redFlags: content.redFlags,
        trainingId: content.trainingId,
        landingPageTemplateId: content.landingPageTemplateId ?? null,
        emailTemplateId: content.emailTemplateId ?? null,
        createdBy: userId,
        publishedAt: status === 'PUBLISHED' ? new Date() : null,
      })
      .returning();
    return version;
  }

  /** "System or own org" visibility — the same rule campaigns.service.ts's assertTemplateAccessible
   * applies when a campaign couples a template, extended here with a `null` organizationId meaning
   * "platform-admin scope: must be a global (system) template," since the shared library must never
   * end up silently referencing one tenant's private content. */
  private async requireTemplateVisible<T extends typeof emailTemplates | typeof pageTemplates>(
    table: T,
    organizationId: string | null,
    id: string,
    notFoundMessage: string,
  ): Promise<T['$inferSelect']> {
    const [row] = await this.database.client.select().from(table as typeof emailTemplates).where(eq(table.id, id));
    const visible = organizationId === null ? row?.organizationId === null : (row && (row.organizationId === null || row.organizationId === organizationId));
    if (!visible) throw new NotFoundException(notFoundMessage);
    return row as T['$inferSelect'];
  }

  /** Full resolution for a brand-new scenario: either a real emailTemplateId (content sourced from
   * the library) or a non-empty inline subject+bodyHtml — one of the two is required, matching the
   * same "scenario or custom template" either/or already enforced for campaigns. */
  private async resolveNewEmailContent(
    organizationId: string | null,
    input: { subject?: string; bodyHtml?: string; emailTemplateId?: string },
  ): Promise<{ subject: string; bodyHtml: string; emailTemplateId: string | null }> {
    if (input.emailTemplateId) {
      const template = await this.requireTemplateVisible(emailTemplates, organizationId, input.emailTemplateId, "Modèle d'e-mail introuvable.");
      return { subject: template.subject, bodyHtml: sanitizeTemplateHtmlAllowingStyle(template.body), emailTemplateId: template.id };
    }
    if (!input.subject?.trim() || !input.bodyHtml?.trim()) {
      throw new AppException('EMAIL_CONTENT_REQUIRED', "Renseignez un sujet et un contenu HTML, ou sélectionnez un modèle d'e-mail.");
    }
    return { subject: input.subject, bodyHtml: sanitizeTemplateHtmlAllowingStyle(input.bodyHtml), emailTemplateId: null };
  }

  private async resolveNewLandingPageTemplateId(organizationId: string | null, id: string | undefined): Promise<string | null> {
    if (!id) return null;
    return (await this.requireTemplateVisible(pageTemplates, organizationId, id, 'Page d’atterrissage introuvable.')).id;
  }

  private async latestVersion(scenarioId: string) {
    const [version] = await this.database.client
      .select()
      .from(scenarioVersions)
      .where(eq(scenarioVersions.scenarioId, scenarioId))
      .orderBy(desc(scenarioVersions.versionNumber))
      .limit(1);
    return version;
  }

  private async usageCount(scenarioId: string) {
    const [row] = await this.database.client.select({ value: count() }).from(campaigns).where(eq(campaigns.scenarioId, scenarioId));
    return Number(row?.value ?? 0);
  }

  private async usageCountByScenarios(scenarioIds: string[]) {
    if (scenarioIds.length === 0) return new Map<string, number>();
    const rows = await this.database.client
      .select({ scenarioId: campaigns.scenarioId, value: count() })
      .from(campaigns)
      .where(inArray(campaigns.scenarioId, scenarioIds))
      .groupBy(campaigns.scenarioId);
    return new Map(rows.filter((r) => r.scenarioId).map((r) => [r.scenarioId as string, Number(r.value)]));
  }

  private async setTags(scenarioId: string, tagNames: string[]) {
    const cleanNames = [...new Set(tagNames.map((t) => t.trim().toLowerCase()).filter(Boolean))];
    await this.database.client.delete(scenarioTags).where(eq(scenarioTags.scenarioId, scenarioId));
    if (cleanNames.length === 0) return;

    const existing = await this.database.client.select().from(tags).where(inArray(tags.name, cleanNames));
    const existingNames = new Set(existing.map((t) => t.name));
    const toCreate = cleanNames.filter((n) => !existingNames.has(n));
    const created = toCreate.length > 0 ? await this.database.client.insert(tags).values(toCreate.map((name) => ({ name }))).returning() : [];
    const allTagIds = [...existing, ...created].map((t) => t.id);

    await this.database.client.insert(scenarioTags).values(allTagIds.map((tagId) => ({ scenarioId, tagId })));
  }

  private async attachTags<T extends { id: string }>(rows: T[]): Promise<(T & { tags: string[] })[]> {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const links = await this.database.client
      .select({ scenarioId: scenarioTags.scenarioId, name: tags.name })
      .from(scenarioTags)
      .innerJoin(tags, eq(tags.id, scenarioTags.tagId))
      .where(inArray(scenarioTags.scenarioId, ids));
    const byScenario = new Map<string, string[]>();
    for (const link of links) {
      const list = byScenario.get(link.scenarioId) ?? [];
      list.push(link.name);
      byScenario.set(link.scenarioId, list);
    }
    return rows.map((row) => ({ ...row, tags: byScenario.get(row.id) ?? [] }));
  }

  private async findVisible(organizationId: string, id: string) {
    const [scenario] = await this.database.client
      .select()
      .from(scenarios)
      .where(and(eq(scenarios.id, id), or(and(isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')), eq(scenarios.organizationId, organizationId))!));
    if (!scenario) throw new NotFoundException('Scénario introuvable.');
    return scenario;
  }

  private async requireOwnedByOrg(organizationId: string, id: string) {
    const [scenario] = await this.database.client.select().from(scenarios).where(and(eq(scenarios.id, id), eq(scenarios.organizationId, organizationId)));
    if (!scenario) throw new NotFoundException('Scénario introuvable.');
    return scenario;
  }

  private async requireGlobal(id: string) {
    const [scenario] = await this.database.client.select().from(scenarios).where(eq(scenarios.id, id));
    if (!scenario) throw new NotFoundException('Template introuvable.');
    if (scenario.organizationId !== null) {
      throw new ForbiddenException('Ce scénario appartient à une organisation cliente.');
    }
    return scenario;
  }

  private async assertTrainingVisible(organizationId: string, trainingId: string) {
    const [training] = await this.database.client
      .select({ id: trainingModules.id })
      .from(trainingModules)
      .where(and(eq(trainingModules.id, trainingId), eq(trainingModules.status, 'PUBLISHED'), or(isNull(trainingModules.organizationId), eq(trainingModules.organizationId, organizationId))!));
    if (!training) throw new NotFoundException('Formation introuvable.');
  }

  private async assertTrainingExists(trainingId: string) {
    const [training] = await this.database.client.select({ id: trainingModules.id }).from(trainingModules).where(and(eq(trainingModules.id, trainingId), eq(trainingModules.status, 'PUBLISHED')));
    if (!training) throw new NotFoundException('Formation introuvable.');
  }

  private async invalidateCatalogCache() {
    await this.cache.del(CATALOG_CACHE_KEY);
  }
}
