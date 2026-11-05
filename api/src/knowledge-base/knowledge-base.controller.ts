import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateKnowledgeBaseArticleDto, UpdateKnowledgeBaseArticleDto } from './dto';
import { KnowledgeBaseService } from './knowledge-base.service';

// EMPLOYEE-audience only — the security-awareness library an organization curates for its
// employees (Humely global library ∪ the org's own articles). The ADMIN audience (product help
// center) has its own read-only route (HelpCenterController) and is never writable here.
@Controller('api/v1/knowledge-base')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class KnowledgeBaseController {
  constructor(
    private readonly service: KnowledgeBaseService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('knowledge_base.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }, @Query('category') category?: string, @Query('search') search?: string) {
    return this.service.list(this.tenantService.requireTenantId(req.user), { category, search });
  }

  @Get(':id')
  @RequirePermissions('knowledge_base.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    return this.service.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Post()
  @RequirePermissions('knowledge_base.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateKnowledgeBaseArticleDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const article = await this.service.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'KNOWLEDGE_BASE_ARTICLE_CREATED', resourceType: 'knowledge_base_article', resourceId: article.id });
    return article;
  }

  @Post(':id/duplicate')
  @RequirePermissions('knowledge_base.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const article = await this.service.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'KNOWLEDGE_BASE_ARTICLE_CREATED', resourceType: 'knowledge_base_article', resourceId: article.id, metadata: { duplicatedFrom: id } });
    return article;
  }

  @Patch(':id')
  @RequirePermissions('knowledge_base.edit')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string, @Body() body: UpdateKnowledgeBaseArticleDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const article = await this.service.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'KNOWLEDGE_BASE_ARTICLE_UPDATED', resourceType: 'knowledge_base_article', resourceId: id });
    return article;
  }

  @Delete(':id')
  @RequirePermissions('knowledge_base.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id') id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.service.delete(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'KNOWLEDGE_BASE_ARTICLE_DELETED', resourceType: 'knowledge_base_article', resourceId: id });
    return result;
  }
}
