import { BadRequestException, Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuditService } from '../audit/audit.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { ModuleGuard } from '../modules/module.guard';
import { RequireModule } from '../modules/product-modules';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { AuthenticatedUser, TenantService } from '../tenant/tenant.service';
import { TrainingSettingsService } from './training-settings.service';

type AuthedRequest = Request & { user?: AuthenticatedUser };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireVariant(variant: unknown): 'invitation' | 'reminder' {
  if (variant === 'invitation' || variant === 'reminder') return variant;
  throw new BadRequestException('variant doit être "invitation" ou "reminder".');
}

/** Org-level training settings — minimum passing score, slide dwell floor, recurring reminders, mandatory
 * courses on hire (`/settings/training`), and course e-mail customization (`/settings/training/emails`).
 * Same shape as LearningAdminController/GamificationAdminController's own settings routes, except for one
 * deliberate difference: `ModuleGuard` is added here, unlike those two. `remindNow` and `sendTestCourseEmail`
 * trigger a real SMTP send the moment they're called — a locked TRAINING module (unpaid invoice, contractual
 * reason, see ModulesService.assertEnabled) must not let that happen just because it's "only a settings page".
 * Learning/gamification settings have no equivalent side effect, which is why they were left as they are. */
@Controller('api/v1')
@UseGuards(JwtAuthGuard, PermissionsGuard, ModuleGuard)
@RequireModule('TRAINING')
export class TrainingSettingsController {
  constructor(
    private readonly settings: TrainingSettingsService,
    private readonly tenant: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get('settings/training')
  @RequirePermissions('organization.settings.manage')
  getTrainingSettings(@Req() req: AuthedRequest) {
    return this.settings.getTrainingSettings(this.tenant.requireTenantId(req.user));
  }

  @Put('settings/training')
  @RequirePermissions('organization.settings.manage')
  async updateTrainingSettings(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const settings = await this.settings.updateTrainingSettings(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId });
    return settings;
  }

  @Get('settings/training/reminder-reach')
  @RequirePermissions('organization.settings.manage')
  reminderReach(@Req() req: AuthedRequest) {
    return this.settings.reminderReach(this.tenant.requireTenantId(req.user));
  }

  @Post('settings/training/remind-now')
  @RequirePermissions('organization.settings.manage')
  async remindNow(@Req() req: AuthedRequest) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const result = await this.settings.remindNow(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'TRAINING_REMINDER_SENT_MANUALLY', resourceType: 'organization', resourceId: organizationId, metadata: { sent: result.sent } });
    return result;
  }

  @Get('settings/training/emails')
  @RequirePermissions('organization.settings.manage')
  getCourseEmailSettings(@Req() req: AuthedRequest) {
    return this.settings.getCourseEmailSettings(this.tenant.requireTenantId(req.user));
  }

  @Put('settings/training/emails')
  @RequirePermissions('organization.settings.manage')
  async updateCourseEmailSettings(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>) {
    const organizationId = this.tenant.requireTenantId(req.user);
    const settings = await this.settings.updateCourseEmailSettings(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'COURSE_EMAIL_SETTINGS_CHANGED', resourceType: 'organization', resourceId: organizationId });
    return settings;
  }

  @Post('settings/training/emails/preview')
  @RequirePermissions('organization.settings.manage')
  previewCourseEmail(@Req() req: AuthedRequest, @Body() body: { settings?: Record<string, unknown>; variant?: string }) {
    return this.settings.previewCourseEmail(this.tenant.requireTenantId(req.user), body.settings ?? {}, requireVariant(body.variant));
  }

  @Post('settings/training/emails/test')
  @RequirePermissions('organization.settings.manage')
  async sendTestCourseEmail(@Req() req: AuthedRequest, @Body() body: { settings?: Record<string, unknown>; variant?: string; to?: string }) {
    if (typeof body.to !== 'string' || !EMAIL_RE.test(body.to)) throw new BadRequestException('Adresse e-mail de test invalide.');
    const organizationId = this.tenant.requireTenantId(req.user);
    const variant = requireVariant(body.variant);
    const result = await this.settings.sendTestCourseEmail(organizationId, req.user!.email, body.settings ?? {}, variant, body.to);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'COURSE_EMAIL_TEST_SENT', resourceType: 'organization', resourceId: organizationId, metadata: { to: result.to, variant } });
    return result;
  }
}
