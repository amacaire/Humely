import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { db, pgClient } from './index';

@Injectable()
export class DatabaseService implements OnModuleDestroy {
  private readonly logger = new Logger(DatabaseService.name);
  readonly enabled = Boolean(process.env.DATABASE_URL);
  readonly client = db;

  constructor() {
    if (!this.enabled) {
      this.logger.warn('DATABASE_URL is not configured; using in-memory development persistence.');
    }
  }

  async onModuleDestroy() {
    if (this.enabled) {
      await pgClient.end({ timeout: 5 });
    }
  }
}
