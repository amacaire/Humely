import { Body, Controller, Delete, ForbiddenException, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';
import { REPORT_MAIL_FORBIDDEN, reportMailChangeAllowed } from '../campaigns/report-mail-permission';
import { AppException } from '../common/app-exception';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard, loadEffectivePermissions } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { AwarenessProgramsService } from './awareness-programs.service';
import { ProgramExecutionService } from './program-execution.service';
import { FeatureGuard, RequireFeature } from '../commercial/feature.guard';
import { CreateAwarenessProgramDto, SetAwarenessProgramModeDto, UpdateAwarenessProgramDto } from './dto';

@Controller('api/v1/awareness-programs')
@UseGuards(JwtAuthGuard, PermissionsGuard, FeatureGuard)
@RequireFeature('programs.automation')
export class AwarenessProgramsController {
  constructor(
    private readonly programsService: AwarenessProgramsService,
    private readonly execution: ProgramExecutionService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly database: DatabaseService,
  ) {}

  /** E-mailing each cycle's PDF report is an export: setting or widening it takes reports.export (campaigns/report-mail-permission.ts). */
  private async assertReportMailAllowed(userId: string, organizationId: string, body: { sendReportEmail?: boolean; reportRecipients?: string[] }, stored: { sendReportEmail: boolean; reportRecipients: string[] } | null) {
    if (!body.sendReportEmail && !stored?.sendReportEmail) return;
    const canExport = (await loadEffectivePermissions(this.database, userId, organizationId)).includes('reports.export');
    if (!reportMailChangeAllowed(canExport, body, stored)) throw new ForbiddenException(REPORT_MAIL_FORBIDDEN);
  }

  @Get()
  @RequirePermissions('programs.view')
  list(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.programsService.list(this.tenantService.requireTenantId(req.user));
  }

  @Post()
  @RequirePermissions('programs.create')
  async create(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: CreateAwarenessProgramDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    // Creating directly in AUTOMATIC mode is exactly as sensitive as flipping an existing program
    // to it via POST .../mode — same permission requirement, checked here since @RequirePermissions
    // can only declare a fixed set for the whole route, not one conditional on the request body.
    if (body.mode === 'AUTOMATIC') {
      const effective = await loadEffectivePermissions(this.database, req.user!.sub, organizationId);
      if (!effective.includes('programs.automate')) {
        throw new ForbiddenException('Vous n’avez pas les droits nécessaires pour créer un programme en mode automatique.');
      }
    }
    await this.assertReportMailAllowed(req.user!.sub, organizationId, body, null);
    const program = await this.programsService.create(organizationId, req.user!.sub, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_CREATED', resourceType: 'awareness_program', resourceId: program.id });
    return program;
  }

  /** The organisation-wide kill switch — declared before `:id` routes only for readability; Nest
   * has no ordering ambiguity here since no other route is a bare `POST /:id`. Two effects, one
   * click: every currently ACTIVE program is paused right away (pauseAll), AND a durable flag is
   * set so no new run — automatic or a proposal awaiting approval — is created for this
   * organization afterward either, until someone explicitly resumes it (see `resume-all`). */
  @Post('pause-all')
  @RequirePermissions('programs.activate')
  async pauseAll(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.programsService.pauseAll(organizationId);
    await this.programsService.pauseAutomation(organizationId, req.user!.sub);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_ALL_PAUSED', resourceType: 'awareness_program', metadata: { pausedCount: result.pausedCount, programIds: result.programIds } });
    return result;
  }

  /** Lifts the organisation-wide lock set by `pause-all`. Deliberately does not reactivate any
   * individual program — exactly like a single program's own resume(), coming back from the kill
   * switch is a conscious decision, never automatic. */
  @Post('resume-all')
  @RequirePermissions('programs.activate')
  async resumeAll(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.programsService.resumeAutomation(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_AUTOMATION_RESUMED', resourceType: 'awareness_program' });
    return { resumed: true };
  }

  @Get('automation-status')
  @RequirePermissions('programs.view')
  automationStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.programsService.automationStatus(this.tenantService.requireTenantId(req.user));
  }

  @Get(':id')
  @RequirePermissions('programs.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.programsService.get(this.tenantService.requireTenantId(req.user), id);
  }

  @Patch(':id')
  @RequirePermissions('programs.edit')
  async update(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: UpdateAwarenessProgramDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.sendReportEmail !== undefined || body.reportRecipients !== undefined) {
      const stored = await this.programsService.findOrThrow(organizationId, id);
      await this.assertReportMailAllowed(req.user!.sub, organizationId, body, { sendReportEmail: stored.sendReportEmail, reportRecipients: (stored.reportRecipients as string[] | null) ?? [] });
    }
    const program = await this.programsService.update(organizationId, id, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_UPDATED', resourceType: 'awareness_program', resourceId: id });
    return program;
  }

  @Delete(':id')
  @RequirePermissions('programs.delete')
  async archive(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.programsService.archive(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_ARCHIVED', resourceType: 'awareness_program', resourceId: id });
    return result;
  }

  @Post(':id/restore')
  @RequirePermissions('programs.delete')
  async restore(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const program = await this.programsService.restore(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_RESTORED', resourceType: 'awareness_program', resourceId: id });
    return program;
  }

  @Post(':id/activate')
  @RequirePermissions('programs.activate')
  async activate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const program = await this.programsService.activate(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_ACTIVATED', resourceType: 'awareness_program', resourceId: id });
    return program;
  }

  @Post(':id/duplicate')
  @RequirePermissions('programs.create')
  async duplicate(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const canMailReport = (await loadEffectivePermissions(this.database, req.user!.sub, organizationId)).includes('reports.export');
    const program = await this.programsService.duplicate(organizationId, req.user!.sub, id, { keepReportEmail: canMailReport });
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_DUPLICATED', resourceType: 'awareness_program', resourceId: program.id, metadata: { duplicatedFrom: id } });
    return program;
  }

  @Post(':id/pause')
  @RequirePermissions('programs.activate')
  async pause(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const program = await this.programsService.pause(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_PAUSED', resourceType: 'awareness_program', resourceId: id });
    return program;
  }

  @Post(':id/resume')
  @RequirePermissions('programs.activate')
  async resume(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const program = await this.programsService.resume(organizationId, id);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_RESUMED', resourceType: 'awareness_program', resourceId: id });
    return program;
  }

  @Post(':id/run-now')
  @RequirePermissions('programs.activate')
  async runNow(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const run = await this.execution.runNow(organizationId, id);
    // The engine's own events are signed by the system; a manual launch also says who asked for it.
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_RUN_NOW', resourceType: 'awareness_program', resourceId: id, metadata: { runId: run.id } });
    return run;
  }

  /** Separate from PATCH — deliberately its own permission (`programs.automate`) and its own
   * explicit acknowledgement flag, since this is the one lever that turns unattended sending on. */
  @Post(':id/mode')
  @RequirePermissions('programs.automate')
  async setMode(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Body() body: SetAwarenessProgramModeDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    if (body.mode === 'AUTOMATIC' && body.acknowledgedAutomation !== true) {
      throw new AppException('AUTOMATION_NOT_ACKNOWLEDGED', "Confirmez avoir compris que ce programme enverra des campagnes automatiquement avant d'activer ce mode.");
    }
    const program = await this.programsService.setMode(organizationId, id, body.mode);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_MODE_CHANGED', resourceType: 'awareness_program', resourceId: id, metadata: { mode: body.mode } });
    return program;
  }

  @Get(':id/next-run')
  @RequirePermissions('programs.view')
  async nextRun(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const program = await this.programsService.findOrThrow(organizationId, id);
    return this.execution.previewNextRun(organizationId, program);
  }

  @Get(':id/analytics')
  @RequirePermissions('programs.view')
  analytics(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.programsService.getAnalytics(this.tenantService.requireTenantId(req.user), id);
  }

  @Get(':id/runs')
  @RequirePermissions('programs.view')
  runs(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Query('page') page?: string, @Query('limit') limit?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.programsService.getRuns(organizationId, id, page ? Number(page) : undefined, limit ? Number(limit) : undefined);
  }

  @Get(':id/runs/:runId')
  @RequirePermissions('programs.view')
  run(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('runId', new LooseUuidPipe()) runId: string) {
    return this.programsService.getRun(this.tenantService.requireTenantId(req.user), id, runId);
  }

  @Get(':id/runs/:runId/recipients')
  @RequirePermissions('programs.view')
  runRecipients(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('runId', new LooseUuidPipe()) runId: string) {
    return this.programsService.getRunRecipients(this.tenantService.requireTenantId(req.user), id, runId);
  }

  @Get(':id/training-stats')
  @RequirePermissions('programs.view')
  trainingStats(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string) {
    return this.programsService.getTrainingStats(this.tenantService.requireTenantId(req.user), id);
  }

  @Post(':id/runs/:runId/approve')
  @RequirePermissions('programs.activate')
  async approve(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('runId', new LooseUuidPipe()) runId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const run = await this.execution.approveRun(organizationId, id, runId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_RUN_APPROVED', resourceType: 'awareness_program_run', resourceId: runId, metadata: { programId: id } });
    return run;
  }

  @Post(':id/runs/:runId/dismiss')
  @RequirePermissions('programs.activate')
  async dismiss(@Req() req: Request & { user?: AuthenticatedUser }, @Param('id', new LooseUuidPipe()) id: string, @Param('runId', new LooseUuidPipe()) runId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.execution.dismissRun(organizationId, id, runId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'PROGRAM_RUN_DISMISSED', resourceType: 'awareness_program_run', resourceId: runId, metadata: { programId: id } });
    return result;
  }
}
