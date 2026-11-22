import { BadRequestException, Body, Controller, Delete, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { IsArray, IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import type { Request, Response } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions, AuthorizedInHandler } from '../auth/require-permissions.decorator';
import { DatabaseService } from '../db/database.service';
import { EmailTemplatesService } from '../email-templates/email-templates.service';
import { PageTemplatesService } from '../page-templates/page-templates.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { validateBrandKitTokens } from './brand-kit';
import { CUSTOM_BLOCK_KINDS, type CustomBlockKind } from './custom-block';
import { ASSET_CATEGORIES, ASSET_MAX_BYTES, StudioService, type TemplateKind } from './studio.service';

type Authed = Request & { user?: AuthenticatedUser };

class CheckpointDto {
  @IsOptional() @IsString() @MaxLength(120) label?: string;
}
class TemplateMetaDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(255) name?: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
}
class AssetPatchDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(120) name?: string;
  @IsOptional() @IsIn([...ASSET_CATEGORIES]) category?: string;
}
class BrandKitDto {
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsObject() tokens!: Record<string, unknown>;
}
class BrandKitPatchDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @IsOptional() @IsObject() tokens?: Record<string, unknown>;
}

class CustomBlockDto {
  @IsString() @MinLength(1) @MaxLength(80) name!: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsIn([...CUSTOM_BLOCK_KINDS]) kind!: CustomBlockKind;
  @IsArray() blocks!: unknown[];
}
class CustomBlockPatchDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) name?: string;
  @IsOptional() @IsString() @MaxLength(60) category?: string;
  @IsOptional() @IsIn([...CUSTOM_BLOCK_KINDS]) kind?: CustomBlockKind;
  @IsOptional() @IsBoolean() isFavorite?: boolean;
  @IsOptional() @IsArray() blocks?: unknown[];
}

function asKind(value: string): TemplateKind {
  if (value !== 'page' && value !== 'email') throw new NotFoundException();
  return value;
}
function asFavoriteKind(value: string): 'page' | 'email' | 'asset' | 'scenario' {
  if (value !== 'page' && value !== 'email' && value !== 'asset' && value !== 'scenario') throw new NotFoundException();
  return value;
}

/**
 * The server half of the Creator Studio, shared by landing pages and e-mails (`:kind` = page | email): history and
 * restoration, quick rename, bookmarks, the asset library and brand kits. The templates themselves are still read and
 * written through their own endpoints (/page-templates, /email-templates) — saving, validation, sanitising and rendering
 * stay in ONE place per kind.
 */
@Controller('api/v1/studio')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class StudioController {
  constructor(
    private readonly studio: StudioService,
    private readonly pages: PageTemplatesService,
    private readonly emails: EmailTemplatesService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  private org(req: Authed) {
    return this.tenantService.requireTenantId(req.user);
  }

  // --- Versions ---------------------------------------------------------------------------------------------------

  @Get('templates/:kind/:id/versions')
  @RequirePermissions('templates.view')
  versions(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.listVersions(asKind(kind), this.org(req), id);
  }

  @Get('templates/:kind/:id/versions/:versionId')
  @RequirePermissions('templates.view')
  async version(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
    const k = asKind(kind);
    await this.studio.requireOwnTemplate(k, this.org(req), id);
    return this.studio.getVersion(k, this.org(req), id, versionId);
  }

  /** A named checkpoint ("Avant la campagne de novembre"): kept for good, never pruned. */
  @Post('templates/:kind/:id/versions')
  @AuthorizedInHandler('assertCanEdit / asset ownership against the caller\'s effective permissions, in the handler')
  async checkpoint(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: CheckpointDto) {
    const k = asKind(kind);
    const organizationId = this.org(req);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const template = await this.studio.requireOwnTemplate(k, organizationId, id);
    this.studio.assertCanEdit(req.user!.sub, permissions, template);
    return this.studio.createVersion(k, organizationId, req.user!.sub, template, 'MANUAL', body.label ?? null);
  }

  /**
   * Restores a version INTO the template through the template's own update(), so the restored document is validated,
   * rendered and sanitised exactly like any save. The state it replaces is kept first as a RESTORE version: a
   * restoration can itself be undone.
   */
  @Post('templates/:kind/:id/versions/:versionId/restore')
  @AuthorizedInHandler('assertCanEdit / asset ownership against the caller\'s effective permissions, in the handler')
  async restore(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
    const k = asKind(kind);
    const organizationId = this.org(req);
    const actorId = req.user!.sub;
    const permissions = await loadEffectivePermissions(this.database, actorId, organizationId);
    const template = await this.studio.requireOwnTemplate(k, organizationId, id);
    this.studio.assertCanEdit(actorId, permissions, template);
    const version = await this.studio.getVersion(k, organizationId, id, versionId);
    await this.studio.createVersion(k, organizationId, actorId, template, 'RESTORE', 'Avant la restauration');
    const common = { contentType: 'HTML' as const, editorMode: 'VISUAL' as const, blocks: version.blocks as Record<string, unknown>, category: template.category, language: template.language, isActive: template.isActive };
    const restored = k === 'page'
      ? await this.pages.update(organizationId, actorId, permissions, id, { ...common, name: template.name, description: (template as { description: string }).description })
      : await this.emails.update(organizationId, actorId, permissions, id, { ...common, name: template.name, subject: (template as { subject: string }).subject });
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: k === 'page' ? 'PAGE_TEMPLATE_UPDATED' : 'EMAIL_TEMPLATE_UPDATED', resourceType: k === 'page' ? 'page_template' : 'email_template', resourceId: id, metadata: { restoredVersion: versionId } });
    return restored;
  }

  /** Rename / re-describe without resending the whole document (the library's quick rename). */
  @Patch('templates/:kind/:id/meta')
  @AuthorizedInHandler('assertCanEdit / asset ownership against the caller\'s effective permissions, in the handler')
  async meta(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string, @Body() body: TemplateMetaDto) {
    const k = asKind(kind);
    const organizationId = this.org(req);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const template = await this.studio.requireOwnTemplate(k, organizationId, id);
    this.studio.assertCanEdit(req.user!.sub, permissions, template);
    const updated = await this.studio.updateMeta(k, organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: k === 'page' ? 'PAGE_TEMPLATE_UPDATED' : 'EMAIL_TEMPLATE_UPDATED', resourceType: k === 'page' ? 'page_template' : 'email_template', resourceId: id });
    return updated;
  }

  // --- Favourites -------------------------------------------------------------------------------------------------

  @Get('favorites')
  @RequirePermissions('templates.view')
  async favorites(@Req() req: Authed) {
    const userId = req.user!.sub;
    const [page, email, asset, scenario] = await Promise.all([this.studio.favoriteIds(userId, 'page'), this.studio.favoriteIds(userId, 'email'), this.studio.favoriteIds(userId, 'asset'), this.studio.favoriteIds(userId, 'scenario')]);
    return { page, email, asset, scenario };
  }

  @Put('favorites/:kind/:id')
  @RequirePermissions('templates.view')
  addFavorite(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.setFavorite(req.user!.sub, this.org(req), asFavoriteKind(kind), id, true);
  }

  @Delete('favorites/:kind/:id')
  @RequirePermissions('templates.view')
  removeFavorite(@Req() req: Authed, @Param('kind') kind: string, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.setFavorite(req.user!.sub, this.org(req), asFavoriteKind(kind), id, false);
  }

  // --- Assets -----------------------------------------------------------------------------------------------------

  @Get('assets')
  @RequirePermissions('templates.view')
  assets(@Req() req: Authed, @Query('search') search?: string, @Query('category') category?: string) {
    return this.studio.listAssets(this.org(req), { search, category });
  }

  @Post('assets')
  @RequirePermissions('templates.create')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: ASSET_MAX_BYTES, files: 1 } }))
  async uploadAsset(@Req() req: Authed, @UploadedFile() file: { buffer: Buffer; originalname: string; size: number } | undefined, @Body() body: { name?: string; category?: string }) {
    if (!file) throw new BadRequestException('Aucun fichier reçu.');
    const organizationId = this.org(req);
    const created = await this.studio.createAsset(organizationId, req.user!.sub, file, { name: typeof body?.name === 'string' ? body.name : undefined, category: typeof body?.category === 'string' ? body.category : undefined });
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'STUDIO_ASSET_UPLOADED', resourceType: 'studio_asset', resourceId: created.id, metadata: { sizeBytes: created.sizeBytes } });
    return created;
  }

  @Patch('assets/:id')
  @AuthorizedInHandler('assertCanEdit / asset ownership against the caller\'s effective permissions, in the handler')
  async patchAsset(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string, @Body() body: AssetPatchDto) {
    const organizationId = this.org(req);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    return this.studio.updateAsset(organizationId, req.user!.sub, permissions, id, body);
  }

  @Delete('assets/:id')
  @AuthorizedInHandler('assertCanEdit / asset ownership against the caller\'s effective permissions, in the handler')
  async deleteAsset(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string) {
    const organizationId = this.org(req);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const result = await this.studio.deleteAsset(organizationId, req.user!.sub, permissions, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'STUDIO_ASSET_DELETED', resourceType: 'studio_asset', resourceId: id });
    return result;
  }

  // --- Brand kits -------------------------------------------------------------------------------------------------

  @Get('brand-kits')
  @RequirePermissions('templates.view')
  brandKits(@Req() req: Authed) {
    return this.studio.listBrandKits(this.org(req));
  }

  @Post('brand-kits')
  @RequirePermissions('templates.edit_org')
  createBrandKit(@Req() req: Authed, @Body() body: BrandKitDto) {
    return this.studio.createBrandKit(this.org(req), req.user!.sub, { name: body.name, tokens: validateBrandKitTokens(body.tokens) });
  }

  @Patch('brand-kits/:id')
  @RequirePermissions('templates.edit_org')
  updateBrandKit(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string, @Body() body: BrandKitPatchDto) {
    return this.studio.updateBrandKit(this.org(req), id, { name: body.name, tokens: body.tokens ? validateBrandKitTokens(body.tokens) : undefined });
  }

  @Delete('brand-kits/:id')
  @RequirePermissions('templates.edit_org')
  deleteBrandKit(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.deleteBrandKit(this.org(req), id);
  }

  // --- Custom components: the organisation's own reusable groups of blocks -------------------------------------------
  // Anyone who may create a template may save and reuse a component; changing or deleting the shared ones is for those who
  // may edit the organisation's templates. Inserting a component copies its blocks, so none of this reaches a saved template.

  @Get('custom-blocks')
  @RequirePermissions('templates.view')
  customBlocks(@Req() req: Authed, @Query('kind') kind?: string) {
    return this.studio.listCustomBlocks(this.org(req), kind === 'email' || kind === 'page' ? kind : undefined);
  }

  @Post('custom-blocks')
  @RequirePermissions('templates.create')
  async createCustomBlock(@Req() req: Authed, @Body() body: CustomBlockDto) {
    const created = await this.studio.createCustomBlock(this.org(req), req.user!.sub, body);
    await this.audit.record({ organizationId: this.org(req), actorEmail: req.user!.email, action: 'STUDIO_COMPONENT_CREATED', resourceType: 'studio_custom_block', resourceId: created.id });
    return created;
  }

  @Post('custom-blocks/:id/duplicate')
  @RequirePermissions('templates.create')
  duplicateCustomBlock(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string) {
    return this.studio.duplicateCustomBlock(this.org(req), req.user!.sub, id);
  }

  @Patch('custom-blocks/:id')
  @RequirePermissions('templates.edit_org')
  updateCustomBlock(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string, @Body() body: CustomBlockPatchDto) {
    return this.studio.updateCustomBlock(this.org(req), id, body);
  }

  @Delete('custom-blocks/:id')
  @RequirePermissions('templates.edit_org')
  async deleteCustomBlock(@Req() req: Authed, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.studio.deleteCustomBlock(this.org(req), id);
    await this.audit.record({ organizationId: this.org(req), actorEmail: req.user!.email, action: 'STUDIO_COMPONENT_DELETED', resourceType: 'studio_custom_block', resourceId: id });
    return result;
  }
}

/**
 * The bytes of a library image, WITHOUT authentication: the people who must see them are the recipients of a simulation (a
 * page opened from an e-mail link, an e-mail in their mailbox). What makes that acceptable: the id is an unguessable UUID,
 * the stored bytes are a re-encoded raster image only (never SVG/HTML), and the response forbids sniffing and any active content.
 */
@Controller('studio-assets')
export class PublicStudioAssetsController {
  constructor(private readonly studio: StudioService) {}

  @Get(':id')
  async asset(@Param('id') id: string, @Res() res: Response) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)) throw new NotFoundException();
    const asset = await this.studio.readAssetBytes(id);
    if (!asset) throw new NotFoundException();
    res.set({
      'Content-Type': asset.mime,
      'Content-Length': String(asset.data.length),
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
      // The editor (another origin) and mail clients load these images: opt out of the same-origin resource policy.
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=86400',
    });
    res.send(asset.data);
  }
}
