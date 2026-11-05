import { Injectable } from '@nestjs/common';
import { and, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import { DatabaseService } from '../../db/database.service';
import { trainingAssignments } from '../../db/schema';
import { CURRENT_MODEL, normalizeTrainingAssignments, type BehavioralSignal } from '../engine';
import type { RiskPeriod, RiskSignalProvider, SignalBatch } from './risk-signal-provider';

@Injectable()
export class TrainingSignalProvider implements RiskSignalProvider {
  readonly name = 'TRAINING';

  constructor(private readonly database: DatabaseService) {}

  async getSignals(organizationId: string, employeeIds: string[], period: RiskPeriod): Promise<SignalBatch> {
    const byEmployee = new Map<string, BehavioralSignal[]>();
    if (employeeIds.length === 0) return { byEmployee, skipped: 0 };

    // An assignment with no published version cannot be opened: it must weigh on nobody, and it is on nobody's list.
    const rows = await this.database.client
      .select()
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), inArray(trainingAssignments.employeeId, employeeIds), isNotNull(trainingAssignments.versionId), gte(trainingAssignments.createdAt, period.from)));

    const { signals, skipped } = normalizeTrainingAssignments(
      rows.map((r) => ({ id: r.id, organizationId: r.organizationId, employeeId: r.employeeId, campaignId: r.campaignId, status: r.status, score: r.score, createdAt: r.createdAt, completedAt: r.completedAt })),
      CURRENT_MODEL,
    );
    for (const signal of signals) {
      const list = byEmployee.get(signal.employeeId);
      if (list) list.push(signal);
      else byEmployee.set(signal.employeeId, [signal]);
    }
    return { byEmployee, skipped };
  }
}
