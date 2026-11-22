import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, ilike, inArray, isNull, or, sql } from 'drizzle-orm';
import sharp from 'sharp';
import { AppException } from '../common/app-exception';
import { ComponentRuleError, copyName, CustomBlockKind, MAX_CUSTOM_BLOCKS_PER_ORG, normaliseCategory, normaliseComponentName, validateComponentBlocks } from './custom-block';
import { DatabaseService } from '../db/database.service';
import { campaigns, emailTemplates, pageTemplates, scenarios, studioAssets, studioBrandKits, studioCustomBlocks, templateFavorites, templateVersions } from '../db/schema';

export type TemplateKind = 'page' | 'email';
const KIND_CODE: Record<TemplateKind, 'PAGE' | 'EMAIL'> = { page: 'PAGE', email: 'EMAIL' };

/** A snapshot is taken by autosave at most this often: a version per keystroke would bury the useful ones. */
const AUTO_VERSION_EVERY_MS = 5 * 60 * 1000;
/** Per template; the oldest AUTO versions go first, a named checkpoint is never pruned. */
const MAX_VERSIONS = 60;

export const ASSET_MAX_BYTES = 2 * 1024 * 1024;
const ASSET_MAX_PIXELS = 16_000_000;
const ASSET_FORMATS = { png: 'image/png', jpeg: 'image/jpeg', webp: 'image/webp' } as const;
export const ASSET_CATEGORIES = ['Logos', 'Illustrations', 'Arrière-plans', 'Icônes', 'Images'] as const;
/** Per organisation. The library lists at most this many (listAssets): beyond it, older images silently disappeared from the screen while
 * the bytes kept piling up in the database with no bound at all. */
export const MAX_ASSETS_PER_ORG = 500;

const tableFor = (kind: TemplateKind) => (kind === 'page' ? pageTemplates : emailTemplates);

@Injectable()
export class StudioService {
  constructor(private readonly database: DatabaseService) {}

  // --- Templates: ownership ---------------------------------------------------------------------------------------

  /** A template of THIS organisation (a platform template is read-only here), else a 404 — never a hint that it exists elsewhere. */
  async requireOwnTemplate(kind: TemplateKind, organizationId: string, id: string) {
    const table = tableFor(kind);
    const [row] = await this.database.client.select().from(table).where(and(eq(table.id, id), eq(table.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Template introuvable.');
    return row;
  }

  /** Same rule as the template services: `templates.edit_org` edits any template of the organisation, `templates.edit_own` only the caller's. */
  assertCanEdit(actorId: string, permissions: string[], template: { createdBy: string | null }) {
    if (permissions.includes('templates.edit_org')) return;
    if (permissions.includes('templates.edit_own') && template.createdBy === actorId) return;
    throw new ForbiddenException('Vous ne pouvez modifier que vos propres templates.');
  }

  // --- Versions ----------------------------------------------------------------------------------------------------

  async listVersions(kind: TemplateKind, organizationId: string, templateId: string) {
    await this.requireOwnTemplate(kind, organizationId, templateId);
    return this.database.client
      .select({ id: templateVersions.id, name: templateVersions.name, label: templateVersions.label, source: templateVersions.source, createdAt: templateVersions.createdAt, createdBy: templateVersions.createdBy })
      .from(templateVersions)
      .where(and(eq(templateVersions.kind, KIND_CODE[kind]), eq(templateVersions.templateId, templateId), eq(templateVersions.organizationId, organizationId)))
      .orderBy(desc(templateVersions.createdAt))
      .limit(MAX_VERSIONS);
  }

  async getVersion(kind: TemplateKind, organizationId: string, templateId: string, versionId: string) {
    const [row] = await this.database.client
      .select()
      .from(templateVersions)
      .where(and(eq(templateVersions.id, versionId), eq(templateVersions.kind, KIND_CODE[kind]), eq(templateVersions.templateId, templateId), eq(templateVersions.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Version introuvable.');
    return row;
  }

  /**
   * Called by a template service after a successful save of a VISUAL document. The first save of a template also keeps
   * the state it replaced (so the original can always be recovered); after that, a snapshot at most every few minutes,
   * and only when the document actually differs from the last one kept.
   */
  async recordAutoVersion(kind: TemplateKind, organizationId: string, userId: string, template: { id: string; name: string }, previousBlocks: unknown, currentBlocks: unknown) {
    if (!currentBlocks) return;
    const code = KIND_CODE[kind];
    const [latest] = await this.database.client
      .select({ blocks: templateVersions.blocks, createdAt: templateVersions.createdAt })
      .from(templateVersions)
      .where(and(eq(templateVersions.kind, code), eq(templateVersions.templateId, template.id)))
      .orderBy(desc(templateVersions.createdAt))
      .limit(1);
    const rows: (typeof templateVersions.$inferInsert)[] = [];
    if (!latest && previousBlocks) {
      rows.push({ organizationId, kind: code, templateId: template.id, blocks: previousBlocks, name: template.name, label: 'Version d’origine', source: 'AUTO', createdBy: userId, createdAt: new Date(Date.now() - 1000) });
    }
    const due = !latest || Date.now() - latest.createdAt.getTime() >= AUTO_VERSION_EVERY_MS;
    if (due && (!latest || JSON.stringify(latest.blocks) !== JSON.stringify(currentBlocks))) {
      rows.push({ organizationId, kind: code, templateId: template.id, blocks: currentBlocks, name: template.name, source: 'AUTO', createdBy: userId });
    }
    if (rows.length === 0) return;
    await this.database.client.insert(templateVersions).values(rows);
    await this.prune(code, template.id);
  }

  /** A named checkpoint (manual, never pruned), or the safety copy taken just before a restoration. */
  async createVersion(kind: TemplateKind, organizationId: string, userId: string, template: { id: string; name: string; blocks: unknown }, source: 'MANUAL' | 'RESTORE', label: string | null) {
    if (!template.blocks) throw new AppException('NOT_VISUAL', 'Seul un template en édition visuelle a un historique de versions.');
    const [created] = await this.database.client
      .insert(templateVersions)
      .values({ organizationId, kind: KIND_CODE[kind], templateId: template.id, blocks: template.blocks, name: template.name, label: label?.trim().slice(0, 120) || null, source, createdBy: userId })
      .returning({ id: templateVersions.id, name: templateVersions.name, label: templateVersions.label, source: templateVersions.source, createdAt: templateVersions.createdAt });
    await this.prune(KIND_CODE[kind], template.id);
    return created;
  }

  private async prune(code: 'PAGE' | 'EMAIL', templateId: string) {
    const rows = await this.database.client
      .select({ id: templateVersions.id, source: templateVersions.source })
      .from(templateVersions)
      .where(and(eq(templateVersions.kind, code), eq(templateVersions.templateId, templateId)))
      .orderBy(asc(templateVersions.createdAt));
    const excess = rows.length - MAX_VERSIONS;
    if (excess <= 0) return;
    const doomed = rows.filter((r) => r.source !== 'MANUAL').slice(0, excess).map((r) => r.id);
    if (doomed.length > 0) await this.database.client.delete(templateVersions).where(inArray(templateVersions.id, doomed));
  }

  /** A deleted template takes its history and its bookmarks with it (neither table can hold a foreign key to two tables). */
  async onTemplateDeleted(kind: TemplateKind, templateId: string) {
    await this.database.client.delete(templateVersions).where(and(eq(templateVersions.kind, KIND_CODE[kind]), eq(templateVersions.templateId, templateId)));
    await this.database.client.delete(templateFavorites).where(and(eq(templateFavorites.kind, KIND_CODE[kind]), eq(templateFavorites.itemId, templateId)));
  }

  /**
   * Optimistic concurrency for the editor's autosave. The client sends the `updatedAt` it last saw; if the template has moved
   * on since (another tab, another person), the save is refused with the current stamp instead of silently overwriting that work.
   * The caller then repeats the check inside the UPDATE itself (see `sameStampSql`), so two saves racing each other cannot both win.
   */
  assertNoConflict(currentUpdatedAt: Date, baseUpdatedAt: string | undefined) {
    if (!baseUpdatedAt) return;
    const base = new Date(baseUpdatedAt).getTime();
    if (Number.isNaN(base)) throw new AppException('INVALID_BASE', 'Horodatage de référence invalide.');
    if (currentUpdatedAt.getTime() > base) this.throwConflict(currentUpdatedAt);
  }

  throwConflict(currentUpdatedAt: Date): never {
    throw new AppException('TEMPLATE_CONFLICT', 'Ce template a été modifié ailleurs depuis votre dernière sauvegarde. Rechargez-le pour récupérer ces changements, ou enregistrez votre version en la dupliquant.', 409, { currentUpdatedAt: currentUpdatedAt.toISOString() });
  }

  // --- Quick edits & favourites ------------------------------------------------------------------------------------

  async updateMeta(kind: TemplateKind, organizationId: string, id: string, patch: { name?: string; description?: string; category?: string }) {
    const table = tableFor(kind);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name.trim();
    if (patch.description !== undefined && kind === 'page') set.description = patch.description;
    if (patch.category !== undefined) set.category = patch.category.trim() || 'Général';
    const [row] = await this.database.client.update(table).set(set).where(and(eq(table.id, id), eq(table.organizationId, organizationId))).returning({ id: table.id, name: table.name, updatedAt: table.updatedAt });
    if (!row) throw new NotFoundException('Template introuvable.');
    return row;
  }

  async favoriteIds(userId: string, kind: 'page' | 'email' | 'asset' | 'scenario'): Promise<string[]> {
    const rows = await this.database.client.select({ itemId: templateFavorites.itemId }).from(templateFavorites).where(and(eq(templateFavorites.userId, userId), eq(templateFavorites.kind, kind.toUpperCase())));
    return rows.map((r) => r.itemId);
  }

  /** Bookmarks a template the person can SEE (their own, or an active platform one), an asset of their organisation / the platform, or a published scenario of the Humely library. */
  async setFavorite(userId: string, organizationId: string, kind: 'page' | 'email' | 'asset' | 'scenario', itemId: string, on: boolean) {
    if (on) {
      if (kind === 'asset') await this.requireVisibleAsset(organizationId, itemId);
      else if (kind === 'scenario') {
        // Library scenarios are platform content: global (no organisation) and published — exactly what GET /library/templates lists.
        const [row] = await this.database.client.select({ id: scenarios.id }).from(scenarios).where(and(eq(scenarios.id, itemId), isNull(scenarios.organizationId), eq(scenarios.status, 'PUBLISHED')));
        if (!row) throw new NotFoundException('Modèle introuvable.');
      } else {
        const table = tableFor(kind);
        const [row] = await this.database.client.select({ id: table.id }).from(table).where(and(eq(table.id, itemId), or(eq(table.organizationId, organizationId), and(isNull(table.organizationId), eq(table.isActive, true)))));
        if (!row) throw new NotFoundException('Template introuvable.');
      }
      await this.database.client.insert(templateFavorites).values({ userId, kind: kind.toUpperCase(), itemId }).onConflictDoNothing();
    } else {
      await this.database.client.delete(templateFavorites).where(and(eq(templateFavorites.userId, userId), eq(templateFavorites.kind, kind.toUpperCase()), eq(templateFavorites.itemId, itemId)));
    }
    return { itemId, favorite: on };
  }

  // --- Assets ------------------------------------------------------------------------------------------------------

  private visibleAssets(organizationId: string) {
    return or(eq(studioAssets.organizationId, organizationId), isNull(studioAssets.organizationId));
  }

  private async requireVisibleAsset(organizationId: string, id: string) {
    const [row] = await this.database.client
      .select({ id: studioAssets.id, organizationId: studioAssets.organizationId, createdBy: studioAssets.createdBy, name: studioAssets.name })
      .from(studioAssets)
      .where(and(eq(studioAssets.id, id), this.visibleAssets(organizationId)));
    if (!row) throw new NotFoundException('Ressource introuvable.');
    return row;
  }

  async listAssets(organizationId: string, filters: { search?: string; category?: string }) {
    const where = [this.visibleAssets(organizationId)];
    if (filters.search?.trim()) where.push(ilike(studioAssets.name, `%${filters.search.trim().replace(/[%_\\]/g, '\\$&')}%`));
    if (filters.category && (ASSET_CATEGORIES as readonly string[]).includes(filters.category)) where.push(eq(studioAssets.category, filters.category));
    const rows = await this.database.client
      .select({ id: studioAssets.id, name: studioAssets.name, category: studioAssets.category, mime: studioAssets.mime, sizeBytes: studioAssets.sizeBytes, width: studioAssets.width, height: studioAssets.height, organizationId: studioAssets.organizationId, createdBy: studioAssets.createdBy, createdAt: studioAssets.createdAt })
      .from(studioAssets)
      .where(and(...where))
      .orderBy(desc(studioAssets.createdAt))
      .limit(MAX_ASSETS_PER_ORG + 100);
    const usage = await this.assetUsageCounts(organizationId, rows.map((r) => r.id));
    return rows.map((r) => ({ ...r, isSystem: r.organizationId === null, usageCount: usage.get(r.id) ?? 0 }));
  }

  /**
   * Validates and stores an uploaded image. Never trusts the declared type or name: the bytes must really decode as PNG, JPEG
   * or WebP (SVG and GIF are refused), within a pixel budget (a decompression-bomb guard), and are RE-ENCODED, which drops
   * EXIF/GPS and any trailing payload — what is stored and served is a clean image, not the file that was sent.
   */
  async createAsset(organizationId: string, userId: string, file: { buffer: Buffer; originalname: string; size: number }, input: { name?: string; category?: string }) {
    if (!file?.buffer || file.size === 0) throw new AppException('ASSET_EMPTY', 'Aucun fichier reçu.');
    if (file.size > ASSET_MAX_BYTES) throw new AppException('ASSET_TOO_LARGE', 'Image trop volumineuse (2 Mo maximum).');
    const [{ n }] = await this.database.client.select({ n: count() }).from(studioAssets).where(eq(studioAssets.organizationId, organizationId));
    if (Number(n) >= MAX_ASSETS_PER_ORG) throw new AppException('ASSET_LIMIT', `Votre bibliothèque contient déjà ${MAX_ASSETS_PER_ORG} images : supprimez celles qui ne servent plus avant d’en importer d’autres.`, 409);
    let meta: sharp.Metadata;
    let output: Buffer;
    let format: keyof typeof ASSET_FORMATS;
    try {
      const image = sharp(file.buffer, { limitInputPixels: ASSET_MAX_PIXELS, failOn: 'error' });
      meta = await image.metadata();
      if (!meta.format || !(meta.format in ASSET_FORMATS)) throw new Error('format');
      format = meta.format as keyof typeof ASSET_FORMATS;
      const pipeline = image.rotate();
      output = await (format === 'png' ? pipeline.png() : format === 'jpeg' ? pipeline.jpeg({ quality: 90 }) : pipeline.webp({ quality: 90 })).toBuffer();
    } catch {
      throw new AppException('ASSET_INVALID', 'Format non pris en charge : utilisez une image PNG, JPEG ou WebP valide (le SVG et le GIF ne sont pas acceptés).');
    }
    if (output.length > ASSET_MAX_BYTES) throw new AppException('ASSET_TOO_LARGE', 'Image trop volumineuse (2 Mo maximum).');
    const category = (ASSET_CATEGORIES as readonly string[]).includes(input.category ?? '') ? (input.category as string) : 'Images';
    const name = (input.name?.trim() || file.originalname.replace(/\.[^.]+$/, '')).replace(/[\u0000-\u001f]/g, '').slice(0, 120) || 'Image';
    const [created] = await this.database.client
      .insert(studioAssets)
      .values({ organizationId, name, category, mime: ASSET_FORMATS[format], sizeBytes: output.length, width: meta.width ?? null, height: meta.height ?? null, data: output, createdBy: userId })
      .returning({ id: studioAssets.id, name: studioAssets.name, category: studioAssets.category, mime: studioAssets.mime, sizeBytes: studioAssets.sizeBytes, width: studioAssets.width, height: studioAssets.height, createdAt: studioAssets.createdAt });
    return { ...created, isSystem: false, usageCount: 0 };
  }

  /** A platform asset is read-only; an organisation's own can be changed by its author or by `templates.edit_org`. */
  private async requireEditableAsset(organizationId: string, actorId: string, permissions: string[], id: string) {
    const [row] = await this.database.client.select({ id: studioAssets.id, organizationId: studioAssets.organizationId, createdBy: studioAssets.createdBy }).from(studioAssets).where(and(eq(studioAssets.id, id), eq(studioAssets.organizationId, organizationId)));
    if (!row) throw new NotFoundException('Ressource introuvable.');
    this.assertCanEdit(actorId, permissions, row);
    return row;
  }

  async updateAsset(organizationId: string, actorId: string, permissions: string[], id: string, patch: { name?: string; category?: string }) {
    await this.requireEditableAsset(organizationId, actorId, permissions, id);
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.name !== undefined) set.name = patch.name.trim().slice(0, 120) || 'Image';
    if (patch.category !== undefined && (ASSET_CATEGORIES as readonly string[]).includes(patch.category)) set.category = patch.category;
    const [row] = await this.database.client.update(studioAssets).set(set).where(eq(studioAssets.id, id)).returning({ id: studioAssets.id, name: studioAssets.name, category: studioAssets.category });
    return row;
  }

  /**
   * How many templates (pages and e-mails of this organisation) and frozen campaign copies refer to each asset. One pass over each
   * table, whatever the number of assets: every identifier written in a body is extracted once and matched against the requested ids
   * (it used to be three LIKE scans of the bodies PER asset — 1 500 queries for a library of 500 images).
   */
  private async assetUsageCounts(organizationId: string, ids: string[]) {
    const out = new Map<string, number>(ids.map((id) => [id, 0]));
    if (ids.length === 0) return out;
    const wanted = sql`array[${sql.join(ids.map((id) => sql`${id}`), sql`, `)}]::text[]`;
    const uuidPattern = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
    const rows = await this.database.client.execute<{ asset_id: string; n: string | number }>(sql`
      select asset_id, count(*) as n from (
        select distinct 'p' || p.id::text as owner, m[1] as asset_id from ${pageTemplates} p, regexp_matches(p.body, ${uuidPattern}, 'g') m where p.organization_id = ${organizationId}::uuid
        union
        select distinct 'e' || e.id::text, m[1] from ${emailTemplates} e, regexp_matches(e.body, ${uuidPattern}, 'g') m where e.organization_id = ${organizationId}::uuid
        union
        select distinct 'c' || c.id::text, m[1] from ${campaigns} c, regexp_matches(coalesce(c.landing_page_template_snapshot::text, '') || ' ' || coalesce(c.email_template_snapshot::text, ''), ${uuidPattern}, 'g') m where c.organization_id = ${organizationId}::uuid
      ) refs where asset_id = any(${wanted}) group by asset_id`);
    for (const row of rows as unknown as Array<{ asset_id: string; n: string | number }>) out.set(row.asset_id, Number(row.n));
    return out;
  }

  /** An asset still used by a template, or by a campaign's frozen copy, cannot be deleted: it would leave a broken image in a page or e-mail that already exists. */
  async deleteAsset(organizationId: string, actorId: string, permissions: string[], id: string) {
    await this.requireEditableAsset(organizationId, actorId, permissions, id);
    const used = (await this.assetUsageCounts(organizationId, [id])).get(id) ?? 0;
    if (used > 0) throw new AppException('ASSET_IN_USE', `Cette ressource est utilisée par ${used} template${used > 1 ? 's ou campagnes' : ' ou campagne'} : la supprimer casserait leur image. Remplacez-la d’abord dans ces contenus.`, 409, { usageCount: used });
    await this.database.client.delete(studioAssets).where(eq(studioAssets.id, id));
    await this.database.client.delete(templateFavorites).where(and(eq(templateFavorites.kind, 'ASSET'), eq(templateFavorites.itemId, id)));
    return { id, deleted: true };
  }

  /** The bytes of an asset, for the public route. Anything not found reads the same. */
  async readAssetBytes(id: string) {
    const [row] = await this.database.client.select({ mime: studioAssets.mime, data: studioAssets.data }).from(studioAssets).where(eq(studioAssets.id, id));
    return row ?? null;
  }

  /** Called when a template is saved: every asset it refers to must belong to this organisation or to the platform. */
  async assertAssetsAccessible(organizationId: string, ids: string[]) {
    if (ids.length === 0) return;
    const rows = await this.database.client.select({ id: studioAssets.id }).from(studioAssets).where(and(inArray(studioAssets.id, ids), this.visibleAssets(organizationId)));
    if (rows.length !== new Set(ids).size) throw new AppException('ASSET_NOT_FOUND', 'Une image utilisée dans ce template n’existe plus ou n’est pas accessible.');
  }

  // --- Brand kits --------------------------------------------------------------------------------------------------

  async listBrandKits(organizationId: string) {
    return this.database.client.select().from(studioBrandKits).where(eq(studioBrandKits.organizationId, organizationId)).orderBy(asc(studioBrandKits.name));
  }

  async createBrandKit(organizationId: string, userId: string, input: { name: string; tokens: Record<string, unknown> }) {
    const [created] = await this.database.client.insert(studioBrandKits).values({ organizationId, name: input.name.trim().slice(0, 80), tokens: input.tokens, createdBy: userId }).returning();
    return created;
  }

  async updateBrandKit(organizationId: string, id: string, input: { name?: string; tokens?: Record<string, unknown> }) {
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (input.name !== undefined) set.name = input.name.trim().slice(0, 80);
    if (input.tokens !== undefined) set.tokens = input.tokens;
    const [row] = await this.database.client.update(studioBrandKits).set(set).where(and(eq(studioBrandKits.id, id), eq(studioBrandKits.organizationId, organizationId))).returning();
    if (!row) throw new NotFoundException('Identité introuvable.');
    return row;
  }

  async deleteBrandKit(organizationId: string, id: string) {
    const [row] = await this.database.client.delete(studioBrandKits).where(and(eq(studioBrandKits.id, id), eq(studioBrandKits.organizationId, organizationId))).returning({ id: studioBrandKits.id });
    if (!row) throw new NotFoundException('Identité introuvable.');
    return { id, deleted: true };
  }

  // --- Custom components ------------------------------------------------------------------------------------------

  /** A rule broken by the input is the caller's mistake (400), not a server failure. */
  private componentRules<T>(run: () => T): T {
    try { return run(); } catch (error) {
      if (error instanceof ComponentRuleError) throw new BadRequestException(error.message);
      throw error;
    }
  }

  async listCustomBlocks(organizationId: string, kind?: 'email' | 'page') {
    const rows = await this.database.client.select().from(studioCustomBlocks).where(eq(studioCustomBlocks.organizationId, organizationId)).orderBy(desc(studioCustomBlocks.isFavorite), asc(studioCustomBlocks.category), asc(studioCustomBlocks.name));
    return kind ? rows.filter((r) => r.kind === 'both' || r.kind === kind) : rows;
  }

  async createCustomBlock(organizationId: string, userId: string, input: { name: string; category?: string; kind: CustomBlockKind; blocks: unknown }) {
    const name = this.componentRules(() => normaliseComponentName(input.name));
    const { blocks, assetIds } = this.componentRules(() => validateComponentBlocks(input.blocks));
    await this.assertAssetsAccessible(organizationId, assetIds);
    const [{ n }] = await this.database.client.select({ n: count() }).from(studioCustomBlocks).where(eq(studioCustomBlocks.organizationId, organizationId));
    if (Number(n) >= MAX_CUSTOM_BLOCKS_PER_ORG) throw new BadRequestException(`Votre organisation a atteint la limite de ${MAX_CUSTOM_BLOCKS_PER_ORG} composants : supprimez-en avant d’en créer un autre.`);
    const [created] = await this.database.client.insert(studioCustomBlocks).values({ organizationId, name, category: normaliseCategory(input.category), kind: input.kind, blocks, createdBy: userId }).returning();
    return created;
  }

  async updateCustomBlock(organizationId: string, id: string, input: { name?: string; category?: string; kind?: CustomBlockKind; isFavorite?: boolean; blocks?: unknown }) {
    const set: Record<string, unknown> = { updatedAt: new Date() };
    if (input.name !== undefined) set.name = this.componentRules(() => normaliseComponentName(input.name!));
    if (input.category !== undefined) set.category = normaliseCategory(input.category);
    if (input.kind !== undefined) set.kind = input.kind;
    if (input.isFavorite !== undefined) set.isFavorite = input.isFavorite;
    if (input.blocks !== undefined) {
      const { blocks, assetIds } = this.componentRules(() => validateComponentBlocks(input.blocks));
      await this.assertAssetsAccessible(organizationId, assetIds);
      set.blocks = blocks;
    }
    const [row] = await this.database.client.update(studioCustomBlocks).set(set).where(and(eq(studioCustomBlocks.id, id), eq(studioCustomBlocks.organizationId, organizationId))).returning();
    if (!row) throw new NotFoundException('Composant introuvable.');
    return row;
  }

  async duplicateCustomBlock(organizationId: string, userId: string, id: string) {
    const [source] = await this.database.client.select().from(studioCustomBlocks).where(and(eq(studioCustomBlocks.id, id), eq(studioCustomBlocks.organizationId, organizationId)));
    if (!source) throw new NotFoundException('Composant introuvable.');
    const names = (await this.database.client.select({ name: studioCustomBlocks.name }).from(studioCustomBlocks).where(eq(studioCustomBlocks.organizationId, organizationId))).map((r) => r.name);
    const [{ n }] = await this.database.client.select({ n: count() }).from(studioCustomBlocks).where(eq(studioCustomBlocks.organizationId, organizationId));
    if (Number(n) >= MAX_CUSTOM_BLOCKS_PER_ORG) throw new BadRequestException(`Votre organisation a atteint la limite de ${MAX_CUSTOM_BLOCKS_PER_ORG} composants.`);
    const [copy] = await this.database.client.insert(studioCustomBlocks).values({ organizationId, name: copyName(source.name, names), category: source.category, kind: source.kind, blocks: source.blocks, createdBy: userId }).returning();
    return copy;
  }

  async deleteCustomBlock(organizationId: string, id: string) {
    const [row] = await this.database.client.delete(studioCustomBlocks).where(and(eq(studioCustomBlocks.id, id), eq(studioCustomBlocks.organizationId, organizationId))).returning({ id: studioCustomBlocks.id });
    if (!row) throw new NotFoundException('Composant introuvable.');
    return { id, deleted: true };
  }
}
