import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DatabaseService } from '../db/database.service';
import { NotificationsService } from './notifications.service';

/** Once a day, deletes the notifications the retention rules no longer keep (notification-rules.ts#RETENTION). Never throws. */
@Injectable()
export class NotificationsRetentionService {
  private readonly logger = new Logger(NotificationsRetentionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron('30 3 * * *')
  async purge() {
    if (!this.database.enabled) return;
    try {
      const deleted = await this.notifications.purge();
      if (deleted > 0) this.logger.log(`notifications: ${deleted} expired notification(s) deleted`);
    } catch (error) {
      this.logger.error(`notifications: purge failed: ${(error as Error).message}`);
    }
  }
}
