import { Body, Controller, Delete, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { SendTestEmailDto, UpsertSmtpConfigDto } from './dto';
import { SmtpConfigService } from './smtp-config.service';

@Controller('api/v1/settings/smtp')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class SmtpConfigController {
  constructor(
    private readonly smtpService: SmtpConfigService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  @RequirePermissions('smtp.view')
  get(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.smtpService.get(this.tenantService.requireTenantId(req.user));
  }

  @Put()
  @RequirePermissions('smtp.edit')
  async upsert(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpsertSmtpConfigDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const config = await this.smtpService.upsert(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SMTP_CONFIG_UPDATED', resourceType: 'smtp_config' });
    return config;
  }

  @Delete()
  @RequirePermissions('smtp.edit')
  async delete(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.smtpService.delete(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SMTP_CONFIG_DELETED', resourceType: 'smtp_config' });
    return result;
  }

  @Post('test-connection')
  @RequirePermissions('smtp.test')
  testConnection(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.smtpService.testConnection(this.tenantService.requireTenantId(req.user));
  }

  @Post('test-email')
  @RequirePermissions('smtp.send_test')
  sendTestEmail(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SendTestEmailDto) {
    return this.smtpService.sendTestEmail(this.tenantService.requireTenantId(req.user), body.to);
  }
}
