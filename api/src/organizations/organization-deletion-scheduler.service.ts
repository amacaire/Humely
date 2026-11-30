import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DatabaseService } from '../db/database.service';
import { runDeletionPass } from './deletion-pass';
import { AUTOMATIC_DELETION_ACTOR, autoDeletionEnabled } from './deletion-schedule';
import { OrganizationDeletionService } from './organization-deletion.service';
import { SecurityAlertsService } from './security-alerts.service';

/**
 * The nightly moment of the automatic deletion of organisations (see deletion-pass.ts for what a pass does, and OrganizationDeletionService for what a deletion is). On in production
 * (the product's rule: after the 30 days, nobody has to approve it); anywhere else it must be asked for with ORGANIZATION_AUTO_DELETION=true (deletion-schedule.ts).
 */
@Injectable()
export class OrganizationDeletionSchedulerService {
  private readonly logger = new Logger(OrganizationDeletionSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly deletion: OrganizationDeletionService,
    private readonly alerts: SecurityAlertsService,
  ) {}

  @Cron('15 4 * * *')
  async run() {
    if (!this.database.enabled) return;
    if (!autoDeletionEnabled(process.env)) return;
    await runDeletionPass(
      {
        listPending: () => this.deletion.listPending(),
        executeDeletion: (id) => this.deletion.executeDeletion(id, AUTOMATIC_DELETION_ACTOR),
        alert: (id, input) => this.alerts.alert(id, input),
        logger: this.logger,
      },
      new Date(),
    );
  }
}
