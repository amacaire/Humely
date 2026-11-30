import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppThrottlerGuard } from './common/app-throttler.guard';
import { IP_THROTTLER } from './common/throttler-tracker';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { PasswordResetService } from './auth/password-reset.service';
import { HelpCenterSyncService } from './knowledge-base/help-center/help-center-sync.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { MfaSetupGuard } from './auth/mfa-setup.guard';
import { PermissionsGuard } from './auth/permissions.guard';
import { PlatformAdminGuard } from './auth/platform-admin.guard';
import { TenantService } from './tenant/tenant.service';
import { DatabaseService } from './db/database.service';
import { ReportButtonPublicController, ReportButtonTenantController } from './report-button/report-button.controller';
import { ReportButtonService } from './report-button/report-button.service';
import { AddinAssetsController } from './report-button/addin-assets.controller';
import { DatabaseSeedService } from './db/database-seed.service';
import { AuditService } from './audit/audit.service';
import { AuditController } from './audit/audit.controller';
import { CustomRolesService } from './custom-roles/custom-roles.service';
import { CustomRolesController } from './custom-roles/custom-roles.controller';
import { AdminBackupsController } from './backups/backups.controller';
import { DatabaseBackupService } from './backups/database-backup.service';
import { CacheService } from './common/cache.service';
import { AUTH_SECRET } from './common/auth-secret';
import { PreviewController } from './common/preview.controller';

import { PageTemplatesController, AdminPageTemplatesController } from './page-templates/page-templates.controller';
import { PageTemplatesService } from './page-templates/page-templates.service';
import { PublicStudioAssetsController, StudioController } from './studio/studio.controller';
import { StudioService } from './studio/studio.service';

import { EmailTemplatesController, AdminEmailTemplatesController } from './email-templates/email-templates.controller';
import { EmailTemplatesService } from './email-templates/email-templates.service';

import { SmtpConfigController } from './smtp/smtp-config.controller';
import { SmtpConfigService } from './smtp/smtp-config.service';

import { GroupsController } from './groups/groups.controller';
import { GroupsService } from './groups/groups.service';

import { EmployeesController } from './employees/employees.controller';
import { EmployeesService } from './employees/employees.service';
import { EmployeeLearningService } from './employees/employee-learning.service';
import { EmployeePortalService } from './employees/employee-portal.service';
import { PublicPortalController } from './employees/public-portal.controller';

import { AdminScenariosController, ScenariosController } from './scenarios/scenarios.controller';
import { ScenariosService } from './scenarios/scenarios.service';

import { TrainingController } from './training/training.controller';
import { TrainingRepository } from './training/training.repository';
import { CourseLearningController } from './training/course-learning.controller';
import { CourseInviteService } from './training/course-invite.service';
import { CourseLearningService } from './training/course-learning.service';
import { TrainingImpactService } from './training/training-impact.service';
import { TrainingPostureService } from './training/training-posture.service';
import { CertificatePdfService } from './training/certificate-pdf.service';
import { ModulesService } from './modules/modules.service';
import { ModuleGuard } from './modules/module.guard';
import { EntitlementsService } from './commercial/entitlements.service';
import { QuotaService } from './commercial/quota.service';
import { SeatsService } from './commercial/seats.service';
import { AdminCommerceService } from './commercial/admin-commerce.service';
import { AdminCommerceController } from './commercial/admin-commerce.controller';
import { CommercialMaintenanceService } from './commercial/commercial-maintenance.service';
import { PartnerBillingService } from './portfolio/partner-billing.service';
import { PartnerBillingController } from './portfolio/partner-billing.controller';
import { FeatureGuard } from './commercial/feature.guard';
import { SubscriptionGuard } from './modules/subscription.guard';
import { AdminOrganizationModulesController, OrganizationModulesController } from './modules/modules.controller';
import { CourseFilesGrantController, PublicCourseController } from './training/public-course.controller';
import { TrainingsController } from './training/trainings.controller';
import { AdminTrainingsController } from './training/admin-trainings.controller';
import { AdminActivityTemplatesController } from './training/admin-activity-templates.controller';
import { CourseActivityService } from './training/course-activity.service';
import { TrainingService } from './training/training.service';
import { CourseFileService } from './training/course-file.service';
import { TrainingSettingsController } from './training/training-settings.controller';
import { TrainingSettingsService } from './training/training-settings.service';
import { TrainingReminderSchedulerService } from './training/training-reminder-scheduler.service';

import { PublicMarketingEventsController, AdminMarketingEventsController } from './marketing-events/marketing-events.controller';
import { MarketingEventsService } from './marketing-events/marketing-events.service';
import { MarketingEventsCleanupService } from './marketing-events/marketing-events-cleanup.service';
import { AuditRetentionService } from './audit/audit-retention.service';
import { PortfolioController } from './portfolio/portfolio.controller';
import { PortfolioService } from './portfolio/portfolio.service';
import { PortfolioBulkService } from './portfolio/portfolio-bulk.service';
import { PortfolioTeamService } from './portfolio/portfolio-team.service';
import { PortfolioReportService } from './portfolio/portfolio-report.service';
import { PortfolioLibraryService } from './portfolio/portfolio-library.service';
import { BrandService } from './portfolio/brand.service';
import { ClientShareService } from './portfolio/client-share.service';
import { PartnerOfferService } from './portfolio/partner-offer.service';
import { PortfolioActivityService } from './portfolio/portfolio-activity.service';
import { PortfolioAlertsService } from './portfolio/portfolio-alerts.service';
import { PortfolioInsightsService } from './portfolio/portfolio-insights.service';
import { PartnerKeysService } from './partner/partner-keys.service';
import { PartnerWebhooksService } from './partner/partner-webhooks.service';
import { PartnerApiService } from './partner/partner-api.service';
import { PartnerApiGuard } from './partner/partner-api.guard';
import { PartnerApiController } from './partner/partner-api.controller';
import { PartnerIntegrationsController } from './partner/partner-integrations.controller';
import { AdminPartnerOfferController } from './partner/admin-partner-offer.controller';
import { PublicClientShareController } from './partner/public-client-share.controller';
import { DistributionService } from './distribution/distribution.service';
import { DistributionController } from './distribution/distribution.controller';

import { PublicContactController, AdminContactController } from './contact/contact.controller';
import { ContactService } from './contact/contact.service';

import { BillingController } from './billing/billing.controller';
import { BillingMailService } from './billing/billing-mail.service';
import { TrialSequenceService } from './billing/trial-sequence.service';
import { StripeWebhookController } from './billing/stripe-webhook.controller';
import { BillingService } from './billing/billing.service';
import { StripeClientService } from './billing/stripe-client.service';

import { AiAssistantController } from './ai/ai-assistant.controller';
import { AiAssistantEnabledGuard } from './ai/ai-assistant-enabled.guard';
import { AiAssistantService } from './ai/ai-assistant.service';
import { CourseGenerationController } from './ai/course-generation.controller';
import { CourseGenerationService } from './ai/course-generation.service';
import { TemplateGenerationController } from './ai/template-generation.controller';
import { TemplateGenerationService } from './ai/template-generation.service';
import { AiAssistantSettingsController } from './ai/ai-assistant-settings.controller';
import { AiAssistantSettingsService } from './ai/ai-assistant-settings.service';
import { CampaignReportTool } from './ai/tools/campaign-report.tool';
import { CreateCourseDraftTool } from './ai/tools/create-course-draft.tool';
import { CreateTemplateDraftTool } from './ai/tools/create-template-draft.tool';
import { RiskSummaryTool } from './ai/tools/risk-summary.tool';

import { CampaignsController } from './campaigns/campaigns.controller';
import { CampaignsService } from './campaigns/campaigns.service';
import { CampaignQueueService } from './campaigns/campaign-queue.service';
import { CampaignSchedulerService } from './campaigns/campaign-scheduler.service';
import { CampaignAnalyticsService } from './campaigns/campaign-analytics.service';
import { CampaignReportShareService } from './campaigns/campaign-report-share.service';
import { PublicCampaignReportController } from './campaigns/public-campaign-report.controller';
import { EmailService } from './campaigns/email.service';
import { TrackingController } from './campaigns/tracking.controller';
import { TrackingService } from './campaigns/tracking.service';
import { PublicLearningController } from './learning/public-learning.controller';
import { LearningAdminController } from './learning/learning-admin.controller';
import { LibraryController } from './library/library.controller';
import { LibraryService } from './library/library.service';
import { LibrarySeedService } from './library/library-seed.service';
import { LearningService } from './learning/learning.service';
import { PublicSimulationController } from './public/public-simulation.controller';

import { OrganizationsController } from './organizations/organizations.controller';
import { OrganizationsService } from './organizations/organizations.service';
import { OrganizationDeletionService } from './organizations/organization-deletion.service';
import { OrganizationDeletionSchedulerService } from './organizations/organization-deletion-scheduler.service';
import { OrganizationExportService } from './organizations/organization-export.service';
import { AdminOrganizationDeletionController } from './organizations/admin-organization-deletion.controller';

import { UsersController, AdminUsersController, PublicInvitationsController } from './users/users.controller';
import { InvitationsService } from './users/invitations.service';
import { UsersService } from './users/users.service';

import { OnboardingController } from './onboarding/onboarding.controller';
import { OnboardingService } from './onboarding/onboarding.service';
import { EmailDomainsService } from './onboarding/email-domains.service';

import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { DashboardRepository } from './dashboard/dashboard.repository';

import { ReportsController } from './reports/reports.controller';
import { ReportsService } from './reports/reports.service';
import { ReportPdfService } from './reports/report-pdf.service';
import { ReportSettingsController } from './reports/report-settings.controller';
import { ReportSnapshotsService } from './reports/report-snapshots.service';
import { CampaignReportMailerService } from './reports/campaign-report-mailer.service';
import { ReportSchedulerService } from './reports/report-scheduler.service';
import { ReportDeliveryService } from './reports/report-delivery.service';
import { CampaignReportSchedulerService } from './reports/campaign-report-scheduler.service';

import { AwarenessProgramsController } from './awareness-programs/awareness-programs.controller';
import { AwarenessProgramsService } from './awareness-programs/awareness-programs.service';
import { ProgramDecisionService } from './awareness-programs/program-decision.service';
import { ProgramExecutionService } from './awareness-programs/program-execution.service';
import { ProgramSchedulerService } from './awareness-programs/program-scheduler.service';

import { NotificationsController } from './notifications/notifications.controller';
import { NotificationsService } from './notifications/notifications.service';
import { NotificationsRetentionService } from './notifications/notifications-retention.service';

import { MeController } from './me/me.controller';
import { MeService } from './me/me.service';

import { KnowledgeBaseController } from './knowledge-base/knowledge-base.controller';
import { HelpCenterController } from './knowledge-base/help-center.controller';
import { AdminKnowledgeBaseController } from './knowledge-base/admin-knowledge-base.controller';
import { KnowledgeBasePublicController } from './knowledge-base/knowledge-base-public.controller';
import { KnowledgeBaseService } from './knowledge-base/knowledge-base.service';

import { RiskController } from './risk/risk.controller';
import { AdminRiskController } from './risk/admin-risk.controller';
import { RiskCalculationService } from './risk/risk-calculation.service';
import { RiskQueryService } from './risk/risk-query.service';
import { RiskInsightsService } from './risk/risk-insights.service';
import { RiskHealthService } from './risk/risk-health.service';
import { RiskExportPdfService } from './risk/risk-export-pdf.service';
import { BREACH_PROVIDER, HackMyIpBreachProvider } from './exposure/breach-provider';
import { MicrosoftIntegrationController } from './integrations/microsoft/microsoft-integration.controller';
import { MicrosoftIntegrationService } from './integrations/microsoft/microsoft-integration.service';
import { MicrosoftSyncQueueService } from './integrations/microsoft/microsoft-sync.queue';
import { MicrosoftAutoSyncService } from './integrations/microsoft/microsoft-auto-sync.service';
import { GoogleWorkspaceController } from './integrations/google/google-workspace.controller';
import { GoogleWorkspaceService } from './integrations/google/google-workspace.service';
import { GoogleSyncQueueService } from './integrations/google/google-sync.queue';
import { GoogleAutoSyncService } from './integrations/google/google-auto-sync.service';
import { DirectoryPeopleService } from './integrations/directory/directory-people.service';
import { SentinelController, SentinelMicrosoftCallbackController } from './sentinel/sentinel.controller';
import { SentinelAgentController } from './sentinel/sentinel-agent.controller';
import { SentinelAgentGuard, SentinelAgentService } from './sentinel/sentinel-agent.service';
import { SentinelAnalysisService } from './sentinel/sentinel-analysis.service';
import { SentinelConnectionsService } from './sentinel/sentinel-connections.service';
import { SentinelQueryService } from './sentinel/sentinel-query.service';
import { SentinelQueueService } from './sentinel/sentinel-queue.service';
import { SentinelSyncService } from './sentinel/sentinel-sync.service';
import { EmployeeHistoryService } from './employees/history/employee-history.service';
import { PrivacySettingsService } from './privacy/privacy-settings.service';
import { ResultsRetentionService } from './privacy/results-retention.service';
import { PrivacySettingsController } from './privacy/privacy-settings.controller';
import { ExposureController } from './exposure/exposure.controller';
import { ExposureQueueService } from './exposure/exposure-queue.service';
import { ExposureService } from './exposure/exposure.service';
import { RiskQueueService } from './risk/risk-queue.service';
import { GamificationService } from './gamification/gamification.service';
import { GamificationFactsService } from './gamification/gamification-facts.service';
import { GamificationQueryService } from './gamification/gamification-query.service';
import { GamificationQueueService } from './gamification/gamification-queue.service';
import { GamificationSeedService } from './gamification/gamification-seed.service';
import { LeaderboardService } from './gamification/leaderboard.service';
import { LeagueSeasonService } from './gamification/league-season.service';
import { BrandingService } from './organizations/branding.service';
import { SecurityAlertsService } from './organizations/security-alerts.service';
import { PublicBrandingController } from './organizations/public-branding.controller';
import { LeagueToolsController } from './gamification/league-tools.controller';
import { PublicLeagueRecapController } from './gamification/public-league-recap.controller';
import { TeamChallengesService } from './gamification/team-challenges.service';
import { LeagueImpactService } from './gamification/league-impact.service';
import { LeagueRecapService } from './gamification/league-recap.service';
import { LeagueComplianceService } from './gamification/league-compliance.service';
import { GamificationAdminController } from './gamification/gamification-admin.controller';
import { PublicLeagueController } from './gamification/public-league.controller';
import { PasswordHealthController } from './password-health/password-health.controller';
import { PasswordHealthService } from './password-health/password-health.service';
import { RiskSchedulerService } from './risk/risk-scheduler.service';
import { RiskInterventionService } from './risk/risk-intervention.service';
import { RiskRecommendationService } from './risk/risk-recommendation.service';
import { PhishingSimulationSignalProvider } from './risk/providers/phishing-simulation-signal.provider';
import { LearningSignalProvider } from './risk/providers/learning-signal.provider';
import { TrainingSignalProvider } from './risk/providers/training-signal.provider';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({
      secret: AUTH_SECRET,
      signOptions: { expiresIn: '7d' },
    }),
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }, { name: IP_THROTTLER, ttl: 60_000, limit: 600 }]),
    ScheduleModule.forRoot(),
  ],
  controllers: [
    AppController,
    AuthController,
    OrganizationsController,
    AdminOrganizationDeletionController,
    UsersController,
    AdminUsersController,
    PublicInvitationsController,
    PortfolioController,
    PartnerApiController,
    PartnerIntegrationsController,
    AdminPartnerOfferController,
    PublicClientShareController,
    DistributionController,
    AuditController,
    CustomRolesController,
    OnboardingController,
    GroupsController,
    EmployeesController,
    ScenariosController,
    AdminScenariosController,
    TrainingController,
    TrainingsController,
    AdminTrainingsController,
    AdminActivityTemplatesController,
    CourseLearningController,
    PublicCourseController,
    CourseFilesGrantController,
    TrainingSettingsController,
    PublicMarketingEventsController,
    AdminMarketingEventsController,
    PublicContactController,
    AdminContactController,
    AdminBackupsController,
    BillingController,
    StripeWebhookController,
    AiAssistantController,
    AiAssistantSettingsController,
    TemplateGenerationController,
    CourseGenerationController,
    PageTemplatesController,
    AdminPageTemplatesController,
    StudioController,
    PublicStudioAssetsController,
    EmailTemplatesController,
    AdminEmailTemplatesController,
    SmtpConfigController,
    PreviewController,
    CampaignsController,
    PublicCampaignReportController,
    TrackingController,
    PublicSimulationController,
    PublicLearningController,
    LearningAdminController,
    GamificationAdminController,
    PublicLeagueController,
    PublicBrandingController,
    PublicLeagueRecapController,
    LeagueToolsController,
    PasswordHealthController,
    LibraryController,
    DashboardController,
    ReportsController,
    ReportSettingsController,
    AwarenessProgramsController,
    OrganizationModulesController,
    AdminOrganizationModulesController,
    AdminCommerceController,
    PartnerBillingController,
    ReportButtonPublicController,
    ReportButtonTenantController,
    AddinAssetsController,
    NotificationsController,
    MeController,
    KnowledgeBaseController,
    HelpCenterController,
    AdminKnowledgeBaseController,
    KnowledgeBasePublicController,
    RiskController,
    AdminRiskController,
    ExposureController,
    MicrosoftIntegrationController,
    GoogleWorkspaceController,
    SentinelController,
    SentinelMicrosoftCallbackController,
    SentinelAgentController,
    PrivacySettingsController,
    PublicPortalController,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    AppService,
    JwtAuthGuard,
    MfaSetupGuard,
    PermissionsGuard,
    PlatformAdminGuard,
    TenantService,
    DatabaseService,
    DatabaseSeedService,
    AuditService,
    CustomRolesService,
    CacheService,
    AuthService,
    PasswordResetService,
    HelpCenterSyncService,
    OrganizationsService,
    OrganizationDeletionService,
    OrganizationDeletionSchedulerService,
    OrganizationExportService,
    UsersService,
    InvitationsService,
    OnboardingService,
    EmailDomainsService,
    GroupsService,
    EmployeesService,
    EmployeeLearningService,
    EmployeePortalService,
    ScenariosService,
    TrainingService,
    CourseFileService,
    CourseActivityService,
    CourseLearningService,
    TrainingImpactService,
    TrainingPostureService,
    CertificatePdfService,
    ModulesService,
    ModuleGuard,
    EntitlementsService,
    QuotaService,
    SeatsService,
    AdminCommerceService,
    CommercialMaintenanceService,
    PartnerBillingService,
    FeatureGuard,
    SubscriptionGuard,
    CourseInviteService,
    TrainingRepository,
    PageTemplatesService,
    StudioService,
    EmailTemplatesService,
    SmtpConfigService,
    CampaignsService,
    CampaignQueueService,
    CampaignSchedulerService,
    CampaignAnalyticsService,
    CampaignReportShareService,
    EmailService,
    TrackingService,
    DashboardService,
    DashboardRepository,
    ReportsService,
    ReportPdfService,
    ReportSnapshotsService,
    CampaignReportMailerService,
    ReportSchedulerService,
    ReportDeliveryService,
    CampaignReportSchedulerService,
    AwarenessProgramsService,
    ReportButtonService,
    ProgramDecisionService,
    ProgramExecutionService,
    ProgramSchedulerService,
    TrainingSettingsService,
    TrainingReminderSchedulerService,
    MarketingEventsService,
    MarketingEventsCleanupService,
    AuditRetentionService,
    PortfolioService,
    PortfolioBulkService,
    PortfolioTeamService,
    PortfolioReportService,
    PortfolioLibraryService,
    BrandService,
    ClientShareService,
    PartnerOfferService,
    PortfolioActivityService,
    PortfolioAlertsService,
    PortfolioInsightsService,
    PartnerKeysService,
    PartnerWebhooksService,
    PartnerApiService,
    PartnerApiGuard,
    DistributionService,
    ContactService,
    DatabaseBackupService,
    BillingService,
    BillingMailService,
    TrialSequenceService,
    StripeClientService,
    AiAssistantService,
    AiAssistantSettingsService,
    AiAssistantEnabledGuard,
    TemplateGenerationService,
    CourseGenerationService,
    RiskSummaryTool,
    CampaignReportTool,
    CreateCourseDraftTool,
    CreateTemplateDraftTool,
    NotificationsService,
    NotificationsRetentionService,
    MeService,
    KnowledgeBaseService,
    PhishingSimulationSignalProvider,
    TrainingSignalProvider,
    LearningSignalProvider,
    RiskRecommendationService,
    RiskInterventionService,
    RiskCalculationService,
    RiskQueueService,
    LearningService,
    LibrarySeedService,
    LibraryService,
    RiskSchedulerService,
    RiskQueryService,
    RiskInsightsService,
    RiskExportPdfService,
    RiskHealthService,
    HackMyIpBreachProvider,
    { provide: BREACH_PROVIDER, useExisting: HackMyIpBreachProvider },
    ExposureService,
    ExposureQueueService,
    MicrosoftIntegrationService,
    DirectoryPeopleService,
    GoogleWorkspaceService,
    GoogleSyncQueueService,
    GoogleAutoSyncService,
    MicrosoftSyncQueueService,
    MicrosoftAutoSyncService,
    SentinelAnalysisService,
    SentinelSyncService,
    SentinelQueueService,
    SentinelConnectionsService,
    SentinelQueryService,
    SentinelAgentService,
    SentinelAgentGuard,
    EmployeeHistoryService,
    PrivacySettingsService,
    ResultsRetentionService,
    GamificationFactsService,
    GamificationService,
    LeaderboardService,
    LeagueSeasonService,
    BrandingService,
    SecurityAlertsService,
    TeamChallengesService,
    LeagueImpactService,
    LeagueRecapService,
    LeagueComplianceService,
    GamificationQueryService,
    GamificationQueueService,
    GamificationSeedService,
    PasswordHealthService,
  ],
})
export class AppModule {}
