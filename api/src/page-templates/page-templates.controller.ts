import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { AuthorizedInHandler, RequirePermissions } from '../auth/require-permissions.decorator';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { CreatePageTemplateDto, SetActiveDto, SetNextPageDto, TranslateTemplateDto, UpdatePageTemplateDto } from './dto';
import { PageTemplatesService } from './page-templates.service';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';

@Controller('api/v1/page-templates')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PageTemplatesController {
  constructor(
    private readonly service: PageTemplatesService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  @Get()
  @RequirePermissions('templates.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }, @Query('activeOnly') activeOnly?: string) {
    return this.service.list(this.tenantService.requireTenantId(req.user), activeOnly === 'true');
  }

  @Get(':id')
  @RequirePermissions('templates.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.service.get(this.tenantService.requireTenantId(req.user), id);
  }

  /** Renders the template exactly as stored (thumbnails, "Aperçu") — see PageTemplatesService.renderPreview
   * for why this must NOT go through PreviewController's draft-content sanitizer. */
  @Get(':id/preview')
  @RequirePermissions('templates.view')
  preview(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.service.renderPreview(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @RequirePermissions('templates.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreatePageTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_CREATED', resourceType: 'page_template', resourceId: template.id });
    return template;
  }

  @Post(':id/duplicate')
  @RequirePermissions('templates.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_CREATED', resourceType: 'page_template', resourceId: template.id, metadata: { duplicatedFrom: id } });
    return template;
  }

  /** Same idea as duplicate(), plus a language switch and a link back to the source — the content
   * itself is copied as-is, for the caller to translate by hand (no automatic translation). */
  @Post(':id/translate')
  @RequirePermissions('templates.create')
  async translate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: TranslateTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.translate(organizationId, req.user!.sub, id, body.language);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_CREATED', resourceType: 'page_template', resourceId: template.id, metadata: { translatedFrom: id, language: body.language } });
    return template;
  }

  // No single @RequirePermissions here: a caller needs templates.edit_own OR templates.edit_org
  // (an OR the guard's AND-only semantics can't express) — PageTemplatesService.assertCanEdit is
  // the actual authority and denies anyone holding neither key.
  @Patch(':id')
  @AuthorizedInHandler('edit_own or edit_org, decided against the template\'s author by the service')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdatePageTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const template = await this.service.update(organizationId, req.user!.sub, permissions, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_UPDATED', resourceType: 'page_template', resourceId: id });
    return template;
  }

  @Delete(':id')
  @RequirePermissions('templates.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.service.delete(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_DELETED', resourceType: 'page_template', resourceId: id });
    return result;
  }
}

@Controller('api/v1/admin/page-templates')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminPageTemplatesController {
  constructor(private readonly service: PageTemplatesService) {}

  @Get()
  list() {
    return this.service.adminList();
  }

  @Get(':id/preview')
  preview(@Param('id', new LooseUuidPipe()) id: string) {
    return this.service.renderSystemPreview(id);
  }

  @Post()
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreatePageTemplateDto) {
    return this.service.adminCreate(req.user!.sub, body);
  }

  @Patch(':id')
  update(@Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdatePageTemplateDto) {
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

  /** Links this page to the one shown after it (e-mail page → password page), or unlinks it with null. Changes nothing else. */
  @Patch(':id/next-page')
  setNextPage(@Param('id', new LooseUuidPipe()) id: string, @Body() body: SetNextPageDto) {
    return this.service.adminLinkNextPage(id, body.nextPageTemplateId);
  }

  @Delete(':id')
  delete(@Param('id', new LooseUuidPipe()) id: string) {
    return this.service.adminDelete(id);
  }
}
