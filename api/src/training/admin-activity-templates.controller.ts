import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { AuthenticatedUser } from '../tenant/tenant.service';
import { CourseActivityService } from './course-activity.service';
import { ActivityTemplateCreateDto, ActivityTemplateUpdateDto } from './dto';

type AuthedRequest = Request & { user?: AuthenticatedUser };

/**
 * Humely staff design the interactive activities every organisation then picks from the library. Only platform admins reach any of it (PlatformAdminGuard); a tenant
 * member gets a 403 whatever they send. The templates belong to no organisation.
 */
@Controller('api/v1/admin/activity-templates')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminActivityTemplatesController {
  constructor(
    private readonly activities: CourseActivityService,
    private readonly audit: AuditService,
  ) {}

  private log(req: AuthedRequest, action: string, id: string) {
    return this.audit.record({ organizationId: null, actorEmail: req.user!.email, action, resourceType: 'activity-template', resourceId: id });
  }

  @Get()
  list() {
    return this.activities.listAll();
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.activities.get(id);
  }

  @Post()
  async create(@Req() req: AuthedRequest, @Body() body: ActivityTemplateCreateDto) {
    const created = await this.activities.create(req.user!.sub, body);
    await this.log(req, 'ACTIVITY_TEMPLATE_CREATED', created.id);
    return created;
  }

  @Patch(':id')
  async update(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string, @Body() body: ActivityTemplateUpdateDto) {
    const updated = await this.activities.update(id, body);
    await this.log(req, 'ACTIVITY_TEMPLATE_UPDATED', id);
    return updated;
  }

  @Post(':id/publish')
  async publish(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.activities.publish(id);
    await this.log(req, 'ACTIVITY_TEMPLATE_PUBLISHED', id);
    return result;
  }

  @Post(':id/retire')
  async retire(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.activities.retire(id);
    await this.log(req, 'ACTIVITY_TEMPLATE_RETIRED', id);
    return result;
  }

  @Delete(':id')
  async remove(@Req() req: AuthedRequest, @Param('id', ParseUUIDPipe) id: string) {
    const result = await this.activities.remove(id);
    await this.log(req, 'ACTIVITY_TEMPLATE_DELETED', id);
    return result;
  }
}
