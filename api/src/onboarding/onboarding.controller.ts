import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PermissionsGuard } from '../auth/permissions.guard';
import { RequirePermissions } from '../auth/require-permissions.decorator';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { EmailDomainsService } from './email-domains.service';
import { RegisterEmailDomainDto } from './dto';
import { OnboardingService } from './onboarding.service';

@Controller('api/v1/onboarding')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class OnboardingController {
  constructor(
    private readonly onboardingService: OnboardingService,
    private readonly emailDomainsService: EmailDomainsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  getStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.onboardingService.getStatus(this.tenantService.requireTenantId(req.user));
  }

  @Get('email-domain')
  getEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.emailDomainsService.get(this.tenantService.requireTenantId(req.user));
  }

  @Post('email-domain')
  @RequirePermissions('organization.settings.manage')
  registerEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: RegisterEmailDomainDto) {
    return this.emailDomainsService.register(this.tenantService.requireTenantId(req.user), body.domain);
  }

  @Post('email-domain/verify')
  @RequirePermissions('organization.settings.manage')
  verifyEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.emailDomainsService.verify(this.tenantService.requireTenantId(req.user));
  }

  @Post('complete')
  @RequirePermissions('organization.settings.manage')
  async complete(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.onboardingService.complete(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'ONBOARDING_COMPLETED', resourceType: 'organization', resourceId: organizationId });
    return result;
  }
}
