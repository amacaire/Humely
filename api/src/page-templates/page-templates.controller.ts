import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreatePageTemplateDto, SetActiveDto, UpdatePageTemplateDto } from './dto';
import { PageTemplatesService } from './page-templates.service';

@Controller('api/v1/page-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PageTemplatesController {
  constructor(
    private readonly service: PageTemplatesService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.service.list(this.tenantService.requireTenantId(req.user));
  }

  @Get(':id')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.service.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @Roles('OWNER', 'ADMIN')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreatePageTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_CREATED', resourceType: 'page_template', resourceId: template.id });
    return template;
  }

  @Post(':id/duplicate')
  @Roles('OWNER', 'ADMIN')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_CREATED', resourceType: 'page_template', resourceId: template.id, metadata: { duplicatedFrom: id } });
    return template;
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: UpdatePageTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PAGE_TEMPLATE_UPDATED', resourceType: 'page_template', resourceId: id });
    return template;
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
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

  @Post()
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreatePageTemplateDto) {
    return this.service.adminCreate(req.user!.sub, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdatePageTemplateDto) {
    return this.service.adminUpdate(id, body);
  }

  @Patch(':id/active')
  setActive(@Param('id') id: string, @Body() body: SetActiveDto) {
    return this.service.adminSetActive(id, body.isActive);
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.service.adminDelete(id);
  }
}
