import { Body, Controller, Get, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { TenantService, AuthenticatedUser } from '../tenant/tenant.service';
import { AuditService } from '../audit/audit.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { EmailDomainsService } from './email-domains.service';
import { RegisterEmailDomainDto, UpdateOrganizationDto } from './dto';
import { OnboardingService } from './onboarding.service';

@Controller('api/v1/onboarding')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OnboardingController {
  constructor(
    private readonly onboardingService: OnboardingService,
    private readonly organizationsService: OrganizationsService,
    private readonly emailDomainsService: EmailDomainsService,
    private readonly tenantService: TenantService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  getStatus(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.onboardingService.getStatus(this.tenantService.requireTenantId(req.user));
  }

  @Patch('organization')
  @Roles('OWNER', 'ADMIN')
  updateOrganization(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: UpdateOrganizationDto) {
    return this.organizationsService.update(this.tenantService.requireTenantId(req.user), body);
  }

  @Get('email-domain')
  getEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.emailDomainsService.get(this.tenantService.requireTenantId(req.user));
  }

  @Post('email-domain')
  @Roles('OWNER', 'ADMIN')
  registerEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }, @Body() body: RegisterEmailDomainDto) {
    return this.emailDomainsService.register(this.tenantService.requireTenantId(req.user), body.domain);
  }

  @Post('email-domain/verify')
  @Roles('OWNER', 'ADMIN')
  verifyEmailDomain(@Req() req: Request & { user?: AuthenticatedUser }) {
    return this.emailDomainsService.verify(this.tenantService.requireTenantId(req.user));
  }

  @Post('complete')
  @Roles('OWNER', 'ADMIN')
  async complete(@Req() req: Request & { user?: AuthenticatedUser }) {
    const organizationId = this.tenantService.requireTenantId(req.user);
    const result = await this.onboardingService.complete(organizationId);
    await this.audit.record({ organizationId, actorEmail: req.user!.email, action: 'ONBOARDING_COMPLETED', resourceType: 'organization', resourceId: organizationId });
    return result;
  }
}
