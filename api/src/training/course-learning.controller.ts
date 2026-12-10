import { Body, Controller, Delete, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import type { Request, Response } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { loadScopedEmployeeIds } from '../employees/employee-scope';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { AssignTrainingDto, EmailPreviewDto, RemindEmployeesDto } from './course-learning.dto';
import { CourseLearningService } from './course-learning.service';
import { CertificatePdfService } from './certificate-pdf.service';
import { TrainingImpactService } from './training-impact.service';
import { TrainingPostureService } from './training-posture.service';
import { parsePosturePeriod } from './training-posture';
import { LooseUuidPipe } from '../risk/loose-uuid.pipe';

type AuthedRequest = Request & { user?: AuthenticatedUser };

/** Assigning Studio courses to people (`training.edit`) and reading their results (`training.view`). Tenant from the session. */
@Controller('api/v1')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('TRAINING')
export class CourseLearningController {
  constructor(
    private readonly learning: CourseLearningService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
    private readonly certificatePdf: CertificatePdfService,
    private readonly trainingImpact: TrainingImpactService,
    private readonly posture: TrainingPostureService,
    private readonly database: DatabaseService,
  ) {}

  @Post('training-assignments')
  @RequirePermissions('training.edit')
  async assign(@Req() req: AuthedRequest, @Body() body: AssignTrainingDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.learning.assign(organizationId, body, scopedIds);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_ASSIGNED', resourceType: 'training', resourceId: body.trainingId });
    return result;
  }

  /** "Relancer" for a list of people: the unfinished courses of each get a reminder now. `dryRun` answers the same question without sending. */
  @Post('training-assignments/remind')
  @HttpCode(200)
  @RequirePermissions('training.edit')
  async remind(@Req() req: AuthedRequest, @Body() body: RemindEmployeesDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const result = await this.learning.remindEmployees(organizationId, body.employeeIds, scopedIds, body.dryRun === true);
    if (!result.dryRun) await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_REMINDERS_SENT', resourceType: 'training_assignment', metadata: { people: result.people, reminders: result.assignments, skipped: result.skippedCount } });
    return result;
  }

  @Get('training-assignments/email-status')
  @RequirePermissions('training.edit')
  emailStatus(@Req() req: AuthedRequest) {
    return this.learning.emailStatus(this.tenantService.requireTenantId(req.user));
  }

  @Post('training-assignments/email-preview')
  @RequirePermissions('training.edit')
  emailPreview(@Req() req: AuthedRequest, @Body() body: EmailPreviewDto) {
    return this.learning.emailPreview(this.tenantService.requireTenantId(req.user), body.trainingId);
  }

  @Post('training-assignments/:assignmentId/resend')
  @RequirePermissions('training.edit')
  async resend(@Req() req: AuthedRequest, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.learning.assertAssignmentInScope(organizationId, assignmentId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    return this.learning.resendInvite(organizationId, assignmentId);
  }

  @Post('training-assignments/preview')
  @RequirePermissions('training.edit')
  async preview(@Req() req: AuthedRequest, @Body() body: AssignTrainingDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.learning.preview(organizationId, body, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
  }

  @Delete('training-assignments/:assignmentId')
  @RequirePermissions('training.edit')
  async unassign(@Req() req: AuthedRequest, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.learning.assertAssignmentInScope(organizationId, assignmentId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    const result = await this.learning.unassign(organizationId, assignmentId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_UNASSIGNED', resourceType: 'training_assignment', resourceId: assignmentId });
    return result;
  }

  @Post('training-assignments/:assignmentId/link')
  @RequirePermissions('training.edit')
  async regenerateLink(@Req() req: AuthedRequest, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.learning.assertAssignmentInScope(organizationId, assignmentId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    return this.learning.regenerateLink(organizationId, assignmentId);
  }

  /** The same certificate the person can already download from their own course player / "Mon espace" —
   * now also reachable by an admin from the organization's own reports, e.g. to show in a sales demo or
   * to re-send one someone lost. 404 if not completed yet (nothing to certify), same as the public route. */
  @Get('training-assignments/:assignmentId/certificate.pdf')
  @RequirePermissions('training.view')
  async certificate(@Req() req: AuthedRequest, @Param('assignmentId', ParseUUIDPipe) assignmentId: string, @Res() res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    await this.learning.assertAssignmentInScope(organizationId, assignmentId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
    const data = await this.learning.certificateDataForAdmin(organizationId, assignmentId);
    const pdf = await this.certificatePdf.generate(data);
    res.set('Content-Type', 'application/pdf');
    res.set('Content-Disposition', `attachment; filename="certificat-${data.trainingTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 60)}.pdf"`);
    res.send(pdf);
  }

  @Get('training-reports/overview')
  @RequirePermissions('training.view')
  overview(@Req() req: AuthedRequest) {
    return this.learning.overviewReport(this.tenantService.requireTenantId(req.user));
  }

  /** The "did training actually help" view — campaign results, training completion and the next
   * campaign's outcome, read together for the first time (see training-impact.ts for the exact rule). */
  @Get('training-reports/impact')
  @RequirePermissions('training.view')
  impact(@Req() req: AuthedRequest) {
    return this.trainingImpact.getImpact(this.tenantService.requireTenantId(req.user));
  }

  /** The Academy figures of the global report (Rapports), over the period and group the whole report is filtered on: activity, coverage, delay, per group. */
  @Get('training-reports/posture')
  @RequirePermissions('training.view')
  async postureReport(@Req() req: AuthedRequest, @Query('period') period?: string, @Query('groupId', new LooseUuidPipe(true)) groupId?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.posture.getPosture(organizationId, parsePosturePeriod(period), groupId, scopedIds);
  }

  @Get('training-reports/users')
  @RequirePermissions('training.view')
  async users(@Req() req: AuthedRequest) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.learning.usersReport(organizationId, scopedIds);
  }

  @Get('training-reports/users/:employeeId')
  @RequirePermissions('training.view')
  async user(@Req() req: AuthedRequest, @Param('employeeId', ParseUUIDPipe) employeeId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    return this.learning.userDetail(organizationId, employeeId, scopedIds);
  }

  @Get('training-reports/courses')
  @RequirePermissions('training.view')
  courses(@Req() req: AuthedRequest) {
    return this.learning.coursesReport(this.tenantService.requireTenantId(req.user));
  }

  @Get('training-reports/courses/:trainingId')
  @RequirePermissions('training.view')
  async course(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.learning.courseDetail(organizationId, trainingId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
  }

  @Get('training-reports/courses/:trainingId/questions')
  @RequirePermissions('training.view')
  courseQuestions(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.learning.courseQuestionStats(this.tenantService.requireTenantId(req.user), trainingId);
  }

  /** Where learners stop in this course, plus the headline figures (see CourseLearningService.dropOffReport). */
  @Get('training-reports/courses/:trainingId/drop-off')
  @RequirePermissions('training.view')
  courseDropOff(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    return this.learning.dropOffReport(this.tenantService.requireTenantId(req.user), trainingId);
  }

  /** Who confirmed the written commitments of this course, and when (a trace of having taken note, not a legal signature). */
  @Get('training-reports/courses/:trainingId/acknowledgements')
  @RequirePermissions('training.view')
  async courseAcknowledgements(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    return this.learning.acknowledgementsReport(organizationId, trainingId, await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId));
  }

  /** Follow-up list: unfinished assignments untouched for at least `days` (default 14, clamped to [1, 365]). */
  @Get('training-reports/stale')
  @RequirePermissions('training.view')
  async stale(@Req() req: AuthedRequest, @Query('days') days?: string) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    const parsed = days ? parseInt(days, 10) : 14;
    const thresholdDays = Number.isFinite(parsed) ? Math.min(365, Math.max(1, parsed)) : 14;
    return this.learning.staleAssignments(organizationId, thresholdDays, scopedIds);
  }

  @Get('training-reports/users/:employeeId/export.csv')
  @RequirePermissions('training.view')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportUser(@Req() req: AuthedRequest, @Param('employeeId', ParseUUIDPipe) employeeId: string, @Res({ passthrough: true }) res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    res.setHeader('Content-Disposition', 'attachment; filename="rapport-formation-utilisateur.csv"');
    return this.learning.exportDetailCsv(organizationId, 'user', employeeId, scopedIds);
  }

  @Get('training-reports/courses/:trainingId/export.csv')
  @RequirePermissions('training.view')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCourse(@Req() req: AuthedRequest, @Param('trainingId', ParseUUIDPipe) trainingId: string, @Res({ passthrough: true }) res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const scopedIds = await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId);
    res.setHeader('Content-Disposition', 'attachment; filename="rapport-formation-cours.csv"');
    return this.learning.exportDetailCsv(organizationId, 'course', trainingId, scopedIds);
  }

  @Get('training-reports/export.csv')
  @RequirePermissions('training.view')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  async exportCsv(@Req() req: AuthedRequest, @Query('tab') tab: string, @Res({ passthrough: true }) res: Response) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const which = tab === 'courses' ? 'courses' : 'users';
    const scopedIds = which === 'users' ? await loadScopedEmployeeIds(this.database, req.user!.sub, organizationId) : null;
    res.setHeader('Content-Disposition', `attachment; filename="rapport-formation-${which}.csv"`);
    return this.learning.exportCsv(organizationId, which, scopedIds);
  }
}
