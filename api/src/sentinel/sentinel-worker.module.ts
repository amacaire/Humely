import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { AuditService } from '../audit/audit.service';
import { DatabaseService } from '../db/database.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SentinelAnalysisService } from './sentinel-analysis.service';
import { SentinelQueueService } from './sentinel-queue.service';
import { SentinelSyncService } from './sentinel-sync.service';

/**
 * The root module of the separate Sentinel worker process (PERF-02), and only of it: the API keeps its single flat AppModule. It holds exactly what
 * Sentinel's jobs and schedules need — no HTTP, no other queue, no other schedule, no seed — so this process cannot send a campaign or run a task twice.
 * Started by sentinel-worker.main.ts; the API must then run with SENTINEL_WORKER=external.
 */
@Module({
  imports: [ScheduleModule.forRoot()],
  providers: [DatabaseService, AuditService, NotificationsService, SentinelAnalysisService, SentinelSyncService, SentinelQueueService],
})
export class SentinelWorkerModule {}
