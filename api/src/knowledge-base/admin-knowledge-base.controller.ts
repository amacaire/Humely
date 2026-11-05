import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { AdminCreateKnowledgeBaseArticleDto, AdminUpdateKnowledgeBaseArticleDto } from './dto';
import { KnowledgeBaseService } from './knowledge-base.service';

// Humely staff author global content for BOTH audiences here: the EMPLOYEE security-tips library
// every tenant sees by default, and the ADMIN product help center. `audience` is chosen per article.
@Controller('api/v1/admin/knowledge-base')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminKnowledgeBaseController {
  constructor(private readonly service: KnowledgeBaseService) {}

  @Get()
  list(@Query('audience') audience?: 'EMPLOYEE' | 'ADMIN') {
    return this.service.adminList(audience);
  }

  @Post()
  create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: AdminCreateKnowledgeBaseArticleDto) {
    return this.service.adminCreate(req.user!.sub, body);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: AdminUpdateKnowledgeBaseArticleDto) {
    return this.service.adminUpdate(id, body);
  }

  @Delete(':id')
  delete(@Param('id') id: string) {
    return this.service.adminDelete(id);
  }
}
