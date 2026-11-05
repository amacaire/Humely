import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { lt } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { marketingEvents } from '../db/schema';

// 13 months: the CNIL's own retention ceiling for the audience-measurement exemption this table is designed to fit
// under (see schema.ts's doc comment on marketingEvents) — not an arbitrary number.
const RETENTION_DAYS = 396;

/** Prunes marketing events past their retention window — a plain @Cron tick, the same pattern already used for
 * TrainingReminderSchedulerService. Runs daily; a 13-month retention window tolerates a day's slack easily. */
@Injectable()
export class MarketingEventsCleanupService {
  private readonly logger = new Logger(MarketingEventsCleanupService.name);

  constructor(private readonly database: DatabaseService) {}

  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async run() {
    if (!this.database.enabled) return;
    const cutoff = new Date(Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000);
    const deleted = await this.database.client.delete(marketingEvents).where(lt(marketingEvents.createdAt, cutoff)).returning({ id: marketingEvents.id });
    if (deleted.length > 0) this.logger.log(`Pruned ${deleted.length} marketing event(s) older than ${RETENTION_DAYS} days.`);
  }
}
