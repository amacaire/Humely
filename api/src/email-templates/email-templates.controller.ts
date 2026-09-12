import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateEmailTemplateDto, SetActiveDto, UpdateEmailTemplateDto } from './dto';
import { EmailTemplatesService } from './email-templates.service';

@Controller('api/v1/email-templates')
@UseGuards(JwtAuthGuard, RolesGuard)
export class EmailTemplatesController {
  constructor(
    private readonly service: EmailTemplatesService,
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
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmailTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_CREATED', resourceType: 'email_template', resourceId: template.id });
    return template;
  }

  @Post(':id/duplicate')
  @Roles('OWNER', 'ADMIN')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_CREATED', resourceType: 'email_template', resourceId: template.id, metadata: { duplicatedFrom: id } });
    return template;
  }

  @Patch(':id')
  @Roles('OWNER', 'ADMIN')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: UpdateEmailTemplateDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const template = await this.service.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'EMAIL_TEMPLATE_UPDATED', resourceType: 'email_template', resourceId: id });
    return template;
  }

  @Delete(':id')
  @Roles('OWNER', 'ADMIN')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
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

  @Post()
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateEmailTemplateDto) {
    return this.service.adminCreate(req.user!.sub, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: UpdateEmailTemplateDto) {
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
