import { Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { DatabaseService } from '../db/database.service';
import { AuthorizedInHandler, RequirePermissions } from '../auth/require-permissions.decorator';
import { PlatformAdminGuard } from '../auth/platform-admin.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { CreateScenarioDto, UpdateScenarioContentDto, UpdateScenarioMetadataDto } from './dto';
import { ScenariosService } from './scenarios.service';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';

@Controller('api/v1/scenarios')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('SIMULATOR')
export class ScenariosController {
  constructor(
    private readonly scenariosService: ScenariosService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  @Get()
  @RequirePermissions('templates.view')
  list(
    @Req() req: Request & { user?: AuthenticatedUser },
    @Query('search') search?: string,
    @Query('category') category?: string,
    @Query('difficulty') difficulty?: string,
    @Query('objective') objective?: string,
    @Query('tag') tag?: string,
  ) {
    return this.scenariosService.list(this.tenantService.requireTenantId(req.user), { search, category, difficulty, objective, tag });
  }

  @Get('tags')
  @RequirePermissions('templates.view')
  listTags() {
    return this.scenariosService.listTags();
  }

  @Get(':id')
  @RequirePermissions('templates.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.scenariosService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Get(':id/versions/:versionId')
  @RequirePermissions('templates.view')
  getVersion(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('versionId', new LooseUuidPipe()) versionId: string) {
    return this.scenariosService.getVersion(this.tenantService.requireTenantId(req.user), id, versionId);
  }

  @Post()
  @RequirePermissions('templates.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateScenarioDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scenario = await this.scenariosService.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SCENARIO_CREATED', resourceType: 'scenario', resourceId: scenario.id });
    return scenario;
  }

  @Post(':id/duplicate')
  @RequirePermissions('templates.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scenario = await this.scenariosService.duplicate(organizationId, req.user!.sub, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SCENARIO_DUPLICATED', resourceType: 'scenario', resourceId: scenario.id, metadata: { duplicatedFrom: id } });
    return scenario;
  }

  // Same rule as page and e-mail templates: templates.edit_org edits any scenario of the organisation, templates.edit_own only the caller's
  // own (it used to let edit_own change anybody's). The OR cannot be said by the guard; ScenariosService.update decides it.
  @Patch(':id')
  @AuthorizedInHandler('edit_own or edit_org, decided against the scenario\'s author by the service')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateScenarioMetadataDto & UpdateScenarioContentDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const permissions = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
    const scenario = await this.scenariosService.update(organizationId, req.user!.sub, id, body, permissions);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SCENARIO_UPDATED', resourceType: 'scenario', resourceId: id });
    return scenario;
  }

  @Delete(':id')
  @RequirePermissions('templates.delete')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.scenariosService.delete(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SCENARIO_DELETED', resourceType: 'scenario', resourceId: id });
    return result;
  }
}

@Controller('api/v1/admin/scenarios')
@UseGuards(JwtAuthGuard, PlatformAdminGuard)
export class AdminScenariosController {
  constructor(
    private readonly scenariosService: ScenariosService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Query('status') status?: string, @Query('category') category?: string) {
    return this.scenariosService.adminList({ status, category });
  }

  @Get('tags')
  listTags() {
    return this.scenariosService.listTags();
  }

  @Get(':id')
  get(@Param('id', new LooseUuidPipe()) id: string) {
    return this.scenariosService.adminGet(id);
  }

  @Post()
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateScenarioDto) {
    const scenario = await this.scenariosService.adminCreate(req.user!.sub, body);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_CREATED', resourceType: 'scenario', resourceId: scenario.id });
    return scenario;
  }

  @Patch(':id')
  async updateMetadata(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateScenarioMetadataDto) {
    const scenario = await this.scenariosService.adminUpdateMetadata(req.user!.sub, id, body);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_UPDATED', resourceType: 'scenario', resourceId: id });
    return scenario;
  }

  @Get(':id/versions')
  listVersions(@Param('id', new LooseUuidPipe()) id: string) {
    return this.scenariosService.listVersions(id);
  }

  @Post(':id/versions')
  async createVersion(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const version = await this.scenariosService.createNewVersion(id, req.user!.sub);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_VERSION_CREATED', resourceType: 'scenario', resourceId: id, metadata: { versionId: version.id, versionNumber: version.versionNumber } });
    return version;
  }

  @Patch(':id/versions/:versionId')
  updateVersion(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('versionId', new LooseUuidPipe()) versionId: string, @Body() body: UpdateScenarioContentDto) {
    return this.scenariosService.updateVersionContent(id, versionId, req.user!.sub, body);
  }

  @Post(':id/publish')
  async publish(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const scenario = await this.scenariosService.publish(id, req.user!.sub);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_PUBLISHED', resourceType: 'scenario', resourceId: id, metadata: { versionId: scenario.publishedVersionId } });
    return scenario;
  }

  @Post(':id/unpublish')
  async unpublish(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const scenario = await this.scenariosService.unpublish(id, req.user!.sub);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_UNPUBLISHED', resourceType: 'scenario', resourceId: id });
    return scenario;
  }

  @Post(':id/archive')
  async archive(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const scenario = await this.scenariosService.archive(id, req.user!.sub);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_ARCHIVED', resourceType: 'scenario', resourceId: id });
    return scenario;
  }

  @Get(':id/usage')
  usage(@Param('id', new LooseUuidPipe()) id: string) {
    return this.scenariosService.adminGet(id).then((s) => ({ campaignCount: s.usage }));
  }

  @Delete(':id')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const result = await this.scenariosService.adminDelete(id);
    await this.audit.record({ organizationId: null, actorEmail: req.user!.email, action: 'TEMPLATE_DELETED', resourceType: 'scenario', resourceId: id });
    return result;
  }
}
