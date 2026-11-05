import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { and, eq, isNull } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { organizations } from '../db/schema';
import { CourseLearningService } from './course-learning.service';
import { sanitizeTrainingSettings } from './engine/settings';
import { isWithinSendingWindow, sanitizeSendingHours } from '../common/sending-window';
import { safeTimeZone } from '../common/zoned-time';

/** Mirrors ProgramSchedulerService.runReminders(): a plain @Cron tick, no separate queue infrastructure. The actual
 * cadence gate ("has it been long enough since the last reminder") lives in CourseLearningService.remindStaleManualAssignments
 * itself — this loop just ticks every organization with the feature on, hourly is plenty for a delay measured in days. */
@Injectable()
export class TrainingReminderSchedulerService {
  private readonly logger = new Logger(TrainingReminderSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly courseLearning: CourseLearningService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async run() {
    if (!this.database.enabled) return;
    const rows = await this.database.client
      .select({ id: organizations.id, settings: organizations.trainingSettings, timezone: organizations.timezone, sendingHours: organizations.sendingHours })
      .from(organizations)
      .where(and(isNull(organizations.automationPausedAt), eq(organizations.isActive, true)));

    const now = new Date();
    for (const row of rows) {
      const settings = sanitizeTrainingSettings(row.settings).settings;
      if (!settings.reminderEnabled) continue;
      // Only during the organisation's sending hours (Paramètres → Général): a reminder due at night waits for the morning.
      if (!isWithinSendingWindow(now, safeTimeZone(row.timezone), sanitizeSendingHours(row.sendingHours))) continue;
      try {
        await this.courseLearning.remindStaleManualAssignments(row.id, settings.reminderFrequencyDays);
      } catch (error) {
        this.logger.error(`Failed to send training reminders for organization ${row.id}`, error instanceof Error ? error.stack : String(error));
      }
    }
  }
}
