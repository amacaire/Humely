import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { DatabaseService } from '../db/database.service';
import { RiskCalculationService } from './risk-calculation.service';
import { RiskQueueService } from './risk-queue.service';

@Injectable()
export class RiskSchedulerService {
  private readonly logger = new Logger(RiskSchedulerService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly calculation: RiskCalculationService,
    private readonly queue: RiskQueueService,
  ) {}

  /** Daily recompute: the temporal decay changes scores even when no new event arrives. jobId is per org+day,
   * so multiple backend instances (or a restart at 03:15) enqueue each organisation exactly once. */
  @Cron('15 3 * * *')
  async recalculateRiskScores() {
    if (!this.database.enabled) return;
    const organizationIds = await this.calculation.listActiveOrganizationIds();
    this.logger.log(`risk: daily recomputation for ${organizationIds.length} organisation(s)`);
    for (const [index, organizationId] of organizationIds.entries()) {
      try {
        await this.queue.enqueueDaily(organizationId, Math.min(index * 2000, 30 * 60_000));
      } catch (error) {
        this.logger.warn(`risk: could not schedule org=${organizationId}: ${(error as Error).message}`);
      }
    }
  }
}
