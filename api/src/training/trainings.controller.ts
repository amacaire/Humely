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
import { MAX_FILE_BYTES } from './course-file';
import { CourseFileService } from './course-file.service';
import { CourseActivityService } from './course-activity.service';
import { CreateFromModelDto, CreateTrainingDraftDto, InstantiateActivityDto, ListTrainingsQueryDto, UpdateTrainingContentDto, UpdateTrainingMetadataDto } from './dto';
import { TrainingService } from './training.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';

type AuthedRequest = Request & { user?: AuthenticatedUser };
// Minimal shape used from the uploaded file — see course-image.ts for why nothing about it (mimetype,
// filename) beyond the raw bytes is ever trusted. Kept local so the route needs no @types/multer.
type UploadedImage = { buffer: Buffer };
type UploadedFileInfo = { buffer: Buffer; originalname?: string };

/**
 * The training library. The tenant always comes from the signed session (TenantService), never from the request; `training.view` reads,
 * `training.create`/`training.edit`/`training.delete` write (the existing RBAC — no parallel permission system).
 */
@Controller('api/v1/trainings')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard, FeatureGuard)
@RequireModule('TRAINING')
export class TrainingsController {
  constructor(
    private readonly trainingService: TrainingService,
    private readonly courseFiles: CourseFileService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly activities: CourseActivityService,
  ) {}

  @Get()
  @RequirePermissions('training.view')
  list(@Req() req: AuthedRequest, @Query() query: ListTrainingsQueryDto) {
    return this.trainingService.listLibrary(this.tenantService.requireTenantId(req.user), query);
  }

  /** The Humely courses a new course can start from. Declared before `:trainingId` so "models" is never read as an id. */
  @Get('models')
  @RequireFeature('course.studio')
  @RequirePermissions('training.create')
  models() {
    return this.trainingService.listModels();
  }

  /** The library of interactive activities (the published ones only), to add to a course. */
  @Get('activity-templates')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  activityTemplates() {
    return this.activities.listPublished();
  }

  @Post('from-model')
  @RequireFeature('course.studio')
  @RequirePermissions('training.create')
  async createFromModel(@Req() req: AuthedRequest, @Body() body: CreateFromModelDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const copy = await this.trainingService.createFromModel(organizationId, req.user!.sub, body.modelId, body.title);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_CREATED', resourceType: 'training', resourceId: copy.id, metadata: { fromModel: body.modelId } });
    return this.trainingService.getForLibrary(organizationId, copy.id);
  }

  @Get(':trainingId')
  @RequirePermissions('training.view')
  get(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainingService.getForLibrary(this.tenantService.requireTenantId(req.user), trainingId);
  }

  @Post()
  @RequireFeature('course.studio')
  @RequirePermissions('training.create')
  async create(@Req() req: AuthedRequest, @Body() body: CreateTrainingDraftDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const training = await this.trainingService.createDraft(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_CREATED', resourceType: 'training', resourceId: training.id });
    return this.trainingService.getForLibrary(organizationId, training.id);
  }

  @Patch(':trainingId')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  async update(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingMetadataDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.trainingService.updateMetadata(organizationId, trainingId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UPDATED', resourceType: 'training', resourceId: trainingId });
    return this.trainingService.getForLibrary(organizationId, trainingId);
  }

  @Delete(':trainingId')
  @RequireFeature('course.studio')
  @RequirePermissions('training.delete')
  async archive(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.archive(organizationId, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_ARCHIVED', resourceType: 'training', resourceId: trainingId });
    return result;
  }

  @Delete(':trainingId/draft')
  @RequireFeature('course.studio')
  @RequirePermissions('training.delete')
  async deleteDraft(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.deleteDraft(organizationId, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_DELETED', resourceType: 'training', resourceId: trainingId });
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
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  updateContent(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingContentDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.trainingService.updateContent(organizationId, trainingId, body.revision, body.content);
  }

  /** Uploads a slide image or a cover image from the person's own computer — the studio's alternative to pasting an
   * https link. The file itself decides its format (course-image.ts); nothing about the multipart request is trusted. */
  @Post(':trainingId/images')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  // No `storage` option: multer defaults to memory (a Buffer on req.file), never a temp file on disk.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_COURSE_IMAGE_BYTES } }))
  uploadImage(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @UploadedFile() file?: UploadedImage) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.trainingService.saveContentImage(this.tenantService.requireTenantId(req.user), trainingId, file.buffer);
  }

  /** Uploads a document (PDF), a video (MP4/WebM) or WebVTT subtitles to the course's private storage. The file's own bytes decide
   * whether it is accepted (course-file.ts); it is only ever served through a learner's link or a short-lived grant. */
  @Post(':trainingId/files')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  uploadFile(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Query('kind') kind: string, @UploadedFile() file?: UploadedFileInfo) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.courseFiles.upload(this.tenantService.requireTenantId(req.user), trainingId, kind, file.buffer, file.originalname);
  }

  /** A short-lived address to display one of this course's files in the studio (see CourseFileService.grant). */
  @Get(':trainingId/files/:assetId/access')
  @RequireFeature('course.studio')
  @RequirePermissions('training.view')
  fileAccess(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.courseFiles.grant(this.tenantService.requireTenantId(req.user), trainingId, assetId);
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

  /** Adds an activity of the library to this course: answers with the independent copy (the studio adds it and saves), after recording that the library handed it out. */
  @Post(':trainingId/activities')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  async addActivity(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: InstantiateActivityDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.activities.instantiate(organizationId, req.user!.sub, trainingId, body.templateId, body.values ?? {});
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_ACTIVITY_ADDED', resourceType: 'training', resourceId: trainingId, metadata: { templateId: result.templateId, templateVersion: result.templateVersion } });
    return result;
  }

  @Post(':trainingId/duplicate')
  @RequireFeature('course.studio')
  @RequirePermissions('training.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('trainingId') trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const copy = await this.trainingService.duplicate(organizationId, req.user!.sub, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_DUPLICATED', resourceType: 'training', resourceId: copy.id, metadata: { duplicatedFrom: trainingId } });
    return copy;
  }

  @Post(':trainingId/publish')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  async publish(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.publish(organizationId, req.user!.sub, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_PUBLISHED', resourceType: 'training', resourceId: trainingId });
    return result;
  }

  @Post(':trainingId/unpublish')
  @RequireFeature('course.studio')
  @RequirePermissions('training.edit')
  async unpublish(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.trainingService.unpublish(organizationId, trainingId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UNPUBLISHED', resourceType: 'training', resourceId: trainingId });
    return result;
  }
}
