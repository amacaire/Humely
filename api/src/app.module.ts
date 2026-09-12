import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { CampaignsController } from './campaigns/campaigns.controller';
import { TrackingController } from './campaigns/tracking.controller';
import { CampaignsService } from './campaigns/campaigns.service';
import { CampaignQueueService } from './campaigns/campaign-queue.service';
import { EmailService } from './campaigns/email.service';
import { DashboardController } from './dashboard/dashboard.controller';
import { DashboardService } from './dashboard/dashboard.service';
import { EmployeesController } from './employees/employees.controller';
import { EmployeesService } from './employees/employees.service';
import { TenantService } from './tenant/tenant.service';
import { DatabaseService } from './db/database.service';
import { DatabaseSeedService } from './db/database-seed.service';
import { RolesGuard } from './auth/roles.guard';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    JwtModule.register({
      secret: process.env.AUTH_SECRET ?? 'dev-secret-change-me',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [
    AppController,
    DashboardController,
    EmployeesController,
    CampaignsController,
    TrackingController,
    AuthController,
  ],
  providers: [
    AppService,
    DashboardService,
    {
      provide: EmployeesService,
      useFactory: (database: DatabaseService) => new EmployeesService(database),
      inject: [DatabaseService],
    },
    CampaignsService,
    CampaignQueueService,
    EmailService,
    AuthService,
    JwtAuthGuard,
    TenantService,
    DatabaseService,
    DatabaseSeedService,
    RolesGuard,
  ],
})
export class AppModule {}
