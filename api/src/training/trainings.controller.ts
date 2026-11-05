import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuditService } from '../audit/audit.service';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { MAX_COURSE_IMAGE_BYTES } from './course-image';
import { CreateTrainingDraftDto, ListTrainingsQueryDto, UpdateTrainingContentDto, UpdateTrainingMetadataDto } from './dto';
import { TrainingService } from './training.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };
// Minimal shape used from the uploaded file — see course-image.ts for why nothing about it (mimetype,
// filename) beyond the raw bytes is ever trusted. Kept local so the route needs no @types/multer.
type UploadedImage = { buffer: Buffer };

/**
 * The training library. The tenant always comes from the signed session (TenantService), never from the request; `training.view` reads,
 * `training.create`/`training.edit`/`training.delete` write (the existing RBAC — no parallel permission system).
 */
@Controller('api/v1/trainings')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('TRAINING')
export class TrainingsController {
  constructor(
    private readonly trainingService: TrainingService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('training.view')
  list(@Req() req: AuthedRequest, @Query() query: ListTrainingsQueryDto) {
    return this.trainingService.listLibrary(this.tenantService.requireTenantId(req.user), query);
  }

  @Get(':trainingId')
  @RequirePermissions('training.view')
  get(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainingService.getForLibrary(this.tenantService.requireTenantId(req.user), trainingId);
  }

  @Post()
  @RequirePermissions('training.create')
  async create(@Req() req: AuthedRequest, @Body() body: CreateTrainingDraftDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const training = await this.trainingService.createDraft(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_CREATED', resourceType: 'training', resourceId: training.id });
    return this.trainingService.getForLibrary(organizationId, training.id);
  }

  @Patch(':trainingId')
  @RequirePermissions('training.edit')
  async update(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingMetadataDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.trainingService.updateMetadata(organizationId, trainingId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UPDATED', resourceType: 'training', resourceId: trainingId });
    return this.trainingService.getForLibrary(organizationId, trainingId);
  }

  @Delete(':trainingId')
  @RequirePermissions('training.delete')
  async archive(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.archive(organizationId, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_ARCHIVED', resourceType: 'training', resourceId: trainingId });
    return result;
  }

  // --- Course Studio: content, versions, publication ------------------------------------------------------------------

  @Get(':trainingId/content')
  @RequirePermissions('training.view')
  getContent(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainingService.getContent(this.tenantService.requireTenantId(req.user), trainingId);
  }

  /** What "Aperçu" in the library plays: the PUBLISHED content of a course this organization can read (a Humely course or its own). */
  @Get(':trainingId/published-content')
  @RequirePermissions('training.view')
  getPublishedContent(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainingService.getPublishedContent(this.tenantService.requireTenantId(req.user), trainingId);
  }

  @Patch(':trainingId/content')
  @RequirePermissions('training.edit')
  updateContent(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingContentDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.trainingService.updateContent(organizationId, trainingId, body.revision, body.content);
  }

  /** Uploads a slide image or a cover image from the person's own computer — the studio's alternative to pasting an
   * https link. The file itself decides its format (course-image.ts); nothing about the multipart request is trusted. */
  @Post(':trainingId/images')
  @RequirePermissions('training.edit')
  // No `storage` option: multer defaults to memory (a Buffer on req.file), never a temp file on disk.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_COURSE_IMAGE_BYTES } }))
  uploadImage(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @UploadedFile() file?: UploadedImage) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.trainingService.saveContentImage(this.tenantService.requireTenantId(req.user), trainingId, file.buffer);
  }

  @Get(':trainingId/versions')
  @RequirePermissions('training.view')
  listVersions(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainingService.listVersions(this.tenantService.requireTenantId(req.user), trainingId);
  }

  @Get(':trainingId/versions/:versionId')
  @RequirePermissions('training.view')
  getVersion(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Param('versionId', ParseUUIDPipe) versionId: string) {
    return this.trainingService.getVersionContent(this.tenantService.requireTenantId(req.user), trainingId, versionId);
  }

  @Post(':trainingId/duplicate')
  @RequirePermissions('training.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('trainingId') trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const copy = await this.trainingService.duplicate(organizationId, req.user!.sub, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_DUPLICATED', resourceType: 'training', resourceId: copy.id, metadata: { duplicatedFrom: trainingId } });
    return copy;
  }

  @Post(':trainingId/publish')
  @RequirePermissions('training.edit')
  async publish(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.publish(organizationId, req.user!.sub, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_PUBLISHED', resourceType: 'training', resourceId: trainingId });
    return result;
  }

  @Post(':trainingId/unpublish')
  @RequirePermissions('training.edit')
  async unpublish(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.unpublish(organizationId, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UNPUBLISHED', resourceType: 'training', resourceId: trainingId });
    return result;
  }
}
