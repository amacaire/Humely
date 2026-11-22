import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { AuthorizedInHandler, RequirePermissions } from '../auth/require-permissions.decorator';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { Throttle } from '@nestjs/throttler';
import { CreateEmailTemplateDto, PreviewMessageDto, SendStudioTestDto, SendTemplateTestDto, SetActiveDto, TranslateTemplateDto, UpdateEmailTemplateDto } from './dto';
import { EmailTemplatesService } from './email-templates.service';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';

@Controller('api/v1/email-templates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class EmailTemplatesController {
  constructor(
    private readonly service: EmailTemplatesService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  @Get()
  @RequirePermissions('templates.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }, @Query('activeOnly') activeOnly?: string) {
    return this.service.list(this.tenantService.requireTenantId(req.user), activeOnly === 'true');
  }

  /** The unsaved draft as a recipient would get it (document, subject, preheader, text, sender) with fictitious data. Nothing is stored or sent. */
  @Post('preview-message')
  @RequirePermissions('templates.view')
  previewMessage(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: PreviewMessageDto) {
    return this.service.previewMessage(this.tenantService.requireTenantId(req.user), body);
  }

  /** A real test e-mail, separate from campaigns: see EmailTemplatesService.sendTest. */
  @Post('send-test')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @RequirePermissions('templates.view')
  async sendTest(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SendStudioTestDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const result = await this.service.sendTest(organizationId, req.user!.sub, req.user!.email, permissions, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEST_SENT', resourceType: 'email_template', metadata: { to: result.to, subjectLength: body.subject.length } });
    return result;
  }

  @Get(':id')
  @RequirePermissions('templates.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.service.get(this.tenantService.requireTenantId(req.user), id);
  }

  /** Renders the template exactly as stored (thumbnails, "Aperçu") — see EmailTemplatesService.renderPreview
   * for why this must NOT go through PreviewController's draft-content sanitizer. */
  @Get(':id/preview')
  @RequirePermissions('templates.view')
  preview(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.service.renderPreview(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @RequirePermissions('templates.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmailTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_CREATED', resourceType: 'email_template', resourceId: template.id });
    return template;
  }

  @Post(':id/duplicate')
  @RequirePermissions('templates.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_CREATED', resourceType: 'email_template', resourceId: template.id, metadata: { duplicatedFrom: id } });
    return template;
  }

  /** Same idea as duplicate(), plus a language switch and a link back to the source — the content
   * itself is copied as-is, for the caller to translate by hand (no automatic translation). */
  @Post(':id/translate')
  @RequirePermissions('templates.create')
  async translate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: TranslateTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.translate(organizationId, req.user!.sub, id, body.language);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_CREATED', resourceType: 'email_template', resourceId: template.id, metadata: { translatedFrom: id, language: body.language } });
    return template;
  }

  // No single @RequirePermissions here: a caller needs templates.edit_own OR templates.edit_org
  // (an OR the guard's AND-only semantics can't express) — EmailTemplatesService.assertCanEdit is
  // the actual authority and denies anyone holding neither key.
  @Patch(':id')
  @AuthorizedInHandler('edit_own or edit_org, decided against the template\'s author by the service')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateEmailTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const template = await this.service.update(organizationId, req.user!.sub, permissions, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_UPDATED', resourceType: 'email_template', resourceId: id });
    return template;
  }

  @Delete(':id')
  @RequirePermissions('templates.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.service.delete(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_DELETED', resourceType: 'email_template', resourceId: id });
    return result;
  }
}

@Controller('api/v1/admin/email-templates')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminEmailTemplatesController {
  constructor(private readonly service: EmailTemplatesService) {}

  @Get()
  list() {
    return this.service.adminList();
  }

  @Get(':id/preview')
  preview(@Param('id', new LooseUuidPipe()) id: string) {
    return this.service.renderSystemPreview(id);
  }

  // Temporary: one-click "send me a real inbox render of this template" for the admin gallery — see
  // EmailTemplatesService.sendSystemTemplateTest's own doc comment. Safe to remove once no longer needed.
  @Post(':id/send-test')
  sendTest(@Param('id', new LooseUuidPipe()) id: string, @Body() body: SendTemplateTestDto) {
    return this.service.sendSystemTemplateTest(id, body.to);
  }

  @Post()
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmailTemplateDto) {
    return this.service.adminCreate(req.user!.sub, body);
  }

  @Patch(':id')
  update(@Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateEmailTemplateDto) {
    return this.service.adminUpdate(id, body);
  }

  @Post(':id/translate')
  translate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: TranslateTemplateDto) {
    return this.service.adminTranslate(req.user!.sub, id, body.language);
  }

  @Patch(':id/active')
  setActive(@Param('id', new LooseUuidPipe()) id: string, @Body() body: SetActiveDto) {
    return this.service.adminSetActive(id, body.isActive);
  }

  @Delete(':id')
  delete(@Param('id', new LooseUuidPipe()) id: string) {
    return this.service.adminDelete(id);
  }
}
