import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { learningSessions } from '../../db/schema';
import { CURRENT_MODEL, normalizeTrainingAssignments, type BehavioralSignal } from '../engine';
import type { RiskPeriod, RiskSignalProvider, SignalBatch } from './risk-signal-provider';

/**
 * Post-phishing learning → HRM. Only sessions that were really COMPLETED (reveal + explored flags + quiz)
 * are exposed, as a training record: a session that was merely opened or abandoned produces no signal at all,
 * so it can neither reward nor penalise anyone. The "3/4 flags spotted" score is never forwarded — the risk
 * model only learns that the person completed a learning moment, and the retest decides whether it worked.
 */
@Injectable()
export class LearningSignalProvider implements RiskSignalProvider {
  readonly name = 'LEARNING';

  constructor(private readonly database: DatabaseService) {}

  async getSignals(organizationId: string, employeeIds: string[], period: RiskPeriod): Promise<SignalBatch> {
    const byEmployee = new Map<string, BehavioralSignal[]>();
    if (employeeIds.length === 0) return { byEmployee, skipped: 0 };

    const rows = await this.database.client
      .select()
      .from(learningSessions)
      .where(and(eq(learningSessions.organizationId, organizationId), inArray(learningSessions.employeeId, employeeIds), isNotNull(learningSessions.completedAt), gte(learningSessions.createdAt, period.from)));

    const { signals, skipped } = normalizeTrainingAssignments(
      rows.map((r) => ({ id: `learning:${r.id}`, organizationId: r.organizationId, employeeId: r.employeeId, campaignId: r.campaignId, status: 'COMPLETED', score: null, createdAt: r.startedAt ?? r.createdAt, completedAt: r.completedAt })),
      CURRENT_MODEL,
    );
    for (const signal of signals) {
      const tagged: BehavioralSignal = { ...signal, source: 'LEARNING' };
      const list = byEmployee.get(tagged.employeeId);
      if (list) list.push(tagged);
      else byEmployee.set(tagged.employeeId, [tagged]);
    }
    return { byEmployee, skipped };
  }
}
