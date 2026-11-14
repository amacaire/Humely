import { BadRequestException, Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { MAX_COURSE_IMAGE_BYTES } from './course-image';
import { MAX_FILE_BYTES } from './course-file';
import { CourseFileService } from './course-file.service';
import { AdminListTrainingsQueryDto, CreateTrainingDraftDto, UpdateTrainingContentDto, UpdateTrainingMetadataDto } from './dto';
import { TrainingService } from './training.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };
// See trainings.controller.ts's identical alias for why this is a local minimal type, not @types/multer.
type UploadedImage = { buffer: Buffer };

/**
 * Humely staff author the PLATFORM catalogue here — the courses every organization finds, published, in its own library. It is the
 * same studio, the same validation, the same versioning and the same publication as an organization's own courses: the only
 * difference is the owner, which is `null` (no organization) and is decided by THIS controller, never by the request. A tenant member
 * cannot reach any of it (PlatformAdminGuard), and staff can only ever address PLATFORM courses through it.
 */
@Controller('api/v1/admin/trainings')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminTrainingsController {
  constructor(
    private readonly trainings: TrainingService,
    private readonly courseFiles: CourseFileService,
    private readonly audit: AuditService,
  ) {}

  private log(req: AuthedRequest, action: string, id: string) {
    return this.audit.record({ organizationId: null, actorEmail: req.user!.email, action, resourceType: 'training', resourceId: id });
  }

  @Get()
  list(@Query() query: AdminListTrainingsQueryDto) {
    return this.trainings.listPlatform(query);
  }

  @Get(':trainingId')
  get(@Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainings.getPlatform(trainingId);
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: CreateTrainingDraftDto) {
    const training = await this.trainings.createDraft(null, req.user!.sub, body);
    await this.log(req, 'PLATFORM_TRAINING_CREATED', training.id);
    return this.trainings.getPlatform(training.id);
  }

  @Patch(':trainingId')
  async update(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingMetadataDto) {
    await this.trainings.updateMetadata(null, trainingId, body);
    await this.log(req, 'PLATFORM_TRAINING_UPDATED', trainingId);
    return this.trainings.getPlatform(trainingId);
  }

  @Delete(':trainingId')
  async archive(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const result = await this.trainings.archive(null, trainingId);
    await this.log(req, 'PLATFORM_TRAINING_ARCHIVED', trainingId);
    return result;
  }

  @Get(':trainingId/content')
  getContent(@Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainings.getContent(null, trainingId);
  }

  @Patch(':trainingId/content')
  updateContent(@Param('trainingId', ParseUUIDPipe) trainingId: string, @Body() body: UpdateTrainingContentDto) {
    return this.trainings.updateContent(null, trainingId, body.revision, body.content);
  }

  @Post(':trainingId/images')
  // No `storage` option: multer defaults to memory (a Buffer on req.file), never a temp file on disk.
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_COURSE_IMAGE_BYTES } }))
  uploadImage(@Param('trainingId', ParseUUIDPipe) trainingId: string, @UploadedFile() file?: UploadedImage) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.trainings.saveContentImage(null, trainingId, file.buffer);
  }

  /** Same as the organisations' upload, for Humely's own catalogue (stored apart, under `platform`). */
  @Post(':trainingId/files')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  uploadFile(@Param('trainingId', ParseUUIDPipe) trainingId: string, @Query('kind') kind: string, @UploadedFile() file?: { buffer: Buffer; originalname?: string }) {
    if (!file?.buffer) throw new BadRequestException('Aucun fichier reçu.');
    return this.courseFiles.upload(null, trainingId, kind, file.buffer, file.originalname);
  }

  @Get(':trainingId/files/:assetId/access')
  fileAccess(@Param('trainingId', ParseUUIDPipe) trainingId: string, @Param('assetId', ParseUUIDPipe) assetId: string) {
    return this.courseFiles.grant(null, trainingId, assetId);
  }

  @Get(':trainingId/versions')
  listVersions(@Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.trainings.listVersions(null, trainingId);
  }

  /** Publishing makes the course visible in EVERY organization's library at once (visibility is decided by scope + status). */
  @Post(':trainingId/publish')
  async publish(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const result = await this.trainings.publish(null, req.user!.sub, trainingId);
    await this.log(req, 'PLATFORM_TRAINING_PUBLISHED', trainingId);
    return result;
  }
}
