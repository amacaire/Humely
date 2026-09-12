import { Injectable, Logger } from '@nestjs/common';
import { DatabaseService } from '../db/database.service';
import { auditLogs } from '../db/schema';

export type AuditEntry = {
  organizationId: string;
  actorEmail: string;
  action: string;
  resourceType?: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
};

@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(private readonly database: DatabaseService) {}

  async record(entry: AuditEntry) {
    if (!this.database.enabled) {
      this.logger.log(`[audit] ${entry.action} by ${entry.actorEmail} on ${entry.resourceType ?? 'n/a'}`);
      return;
    }

    await this.database.client.insert(auditLogs).values({
      organizationId: entry.organizationId,
      actorEmail: entry.actorEmail,
      action: entry.action,
      resourceType: entry.resourceType,
      resourceId: entry.resourceId,
      metadata: entry.metadata ?? {},
    });
  }
}
