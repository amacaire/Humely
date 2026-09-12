import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { RolesGuard } from './auth/roles.guard';
import { PlatformAdminGuard } from './auth/platform-admin.guard';
import { TenantService } from './tenant/tenant.service';
import { DatabaseService } from './db/database.service';
import { DatabaseSeedService } from './db/database-seed.service';
import { AuditService } from './audit/audit.service';
import { CacheService } from './common/cache.service';
import { PreviewController } from './common/preview.controller';

import { PageTemplatesController, AdminPageTemplatesController } from './page-templates/page-templates.controller';
import { PageTemplatesService } from './page-templates/page-templates.service';

import { EmailTemplatesController, AdminEmailTemplatesController } from './email-templates/email-templates.controller';
import { EmailTemplatesService } from './email-templates/email-templates.service';

import { SmtpConfigController } from './smtp/smtp-config.controller';
import { SmtpConfigService } from './smtp/smtp-config.service';

import { GroupsController } from './groups/groups.controller';
import { GroupsService } from './groups/groups.service';

import { EmployeesController } from './employees/employees.controller';
import { EmployeesService } from './employees/employees.service';

import { ScenariosController } from './scenarios/scenarios.controller';
import { ScenariosService } from './scenarios/scenarios.service';

import { TrainingController } from './training/training.controller';
import { TrainingService } from './training/training.service';

import { CampaignsController } from './campaigns/campaigns.controller';
import { CampaignsService } from './campaigns/campaigns.service';
import { CampaignQueueService } from './campaigns/campaign-queue.service';
import { CampaignSchedulerService } from './campaigns/campaign-scheduler.service';
import { EmailService } from './campaigns/email.service';
import { TrackingController } from './campaigns/tracking.controller';
import { TrackingService } from './campaigns/tracking.service';
import { PublicSimulationController } from './public/public-simulation.controller';

import { OrganizationsController } from './organizations/organizations.controller';
import { OrganizationsService } from './organizations/organizations.service';

import { OnboardingController } from './onboarding/onboarding.controller';
import { OnboardingService } from './onboarding/onboarding.service';
import { EmailDomainsService } from './onboarding/email-domains.service';

import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { DashboardRepository } from './dashboard/dashboard.repository';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({
      secret: process.env.AUTH_SECRET ?? 'dev-secret-change-me',
      signOptions: { expiresIn: '7d' },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }]),
    ScheduleModule.forRoot(),
  ],
  controllers: [
    AppController,
    AuthController,
    OrganizationsController,
    OnboardingController,
    GroupsController,
    EmployeesController,
    ScenariosController,
    TrainingController,
    PageTemplatesController,
    AdminPageTemplatesController,
    EmailTemplatesController,
    AdminEmailTemplatesController,
    SmtpConfigController,
    PreviewController,
    CampaignsController,
    TrackingController,
    PublicSimulationController,
    DashboardController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    AppService,
    JwtAuthGuard,
    RolesGuard,
    PlatformAdminGuard,
    TenantService,
    DatabaseService,
    DatabaseSeedService,
    AuditService,
    CacheService,
    AuthService,
    OrganizationsService,
    OnboardingService,
    EmailDomainsService,
    GroupsService,
    EmployeesService,
    ScenariosService,
    TrainingService,
    PageTemplatesService,
    EmailTemplatesService,
    SmtpConfigService,
    CampaignsService,
    CampaignQueueService,
    CampaignSchedulerService,
    EmailService,
    TrackingService,
    DashboardService,
    DashboardRepository,
  ],
})
export class AppModule {}
