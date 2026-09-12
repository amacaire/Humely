import { Body, Controller, Delete, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { SendTestEmailDto, UpsertSmtpConfigDto } from './dto';
import { SmtpConfigService } from './smtp-config.service';

@Controller('api/v1/settings/smtp')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('OWNER', 'ADMIN')
export class SmtpConfigController {
  constructor(
    private readonly smtpService: SmtpConfigService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  get(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.smtpService.get(this.tenantService.requireTenantId(req.user));
  }

  @Put()
  async upsert(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpsertSmtpConfigDto) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const config = await this.smtpService.upsert(organizationId, body);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SMTP_CONFIG_UPDATED', resourceType: 'smtp_config' });
    return config;
  }

  @Delete()
  async delete(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.smtpService.delete(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'SMTP_CONFIG_DELETED', resourceType: 'smtp_config' });
    return result;
  }

  @Post('test-connection')
  testConnection(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.smtpService.testConnection(this.tenantService.requireTenantId(req.user));
  }

  @Post('test-email')
  sendTestEmail(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: SendTestEmailDto) {
    return this.smtpService.sendTestEmail(this.tenantService.requireTenantId(req.user), body.to);
  }
}
