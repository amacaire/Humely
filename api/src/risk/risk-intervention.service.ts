import { Injectable, Logger } from '@nestjs/common';
import { and, eq, isNotNull, isNull, lte, notInArray, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employees, learningSessions, riskInterventionOutcomes, riskInterventions, trainingAssignments } from '../db/schema';
import { CURRENT_MODEL, evaluateAt, type BehavioralSignal } from './engine';
import { PhishingSimulationSignalProvider } from './providers/phishing-simulation-signal.provider';
import { TrainingSignalProvider } from './providers/training-signal.provider';
import { LearningSignalProvider } from './providers/learning-signal.provider';

const DAY_MS = 86_400_000;
const CHUNK = 200;

/**
 * Closed loop: intervention (training) → retest → new risk → measured reduction.
 * Interventions are DERIVED from existing training assignments (the training flow is untouched);
 * outcomes are computed by replaying the deterministic engine "as of" before/after the intervention.
 */
@Injectable()
export class RiskInterventionService {
  private readonly logger = new Logger(RiskInterventionService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly phishing: PhishingSimulationSignalProvider,
    private readonly training: TrainingSignalProvider,
    private readonly learning: LearningSignalProvider,
  ) {}

  /** Mirrors training assignments of ACTIVE employees into risk_interventions (idempotent upsert). */
  async syncFromTraining(organizationId: string): Promise<number> {
    const rows = await this.database.client
      .select({
        id: trainingAssignments.id,
        employeeId: trainingAssignments.employeeId,
        trainingId: trainingAssignments.trainingId,
        status: trainingAssignments.status,
        score: trainingAssignments.score,
        createdAt: trainingAssignments.createdAt,
        completedAt: trainingAssignments.completedAt,
      })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));

    for (let i = 0; i < rows.length; i += 500) {
      const values = rows.slice(i, i + 500).map((r) => ({
        organizationId,
        employeeId: r.employeeId,
        type: 'TRAINING',
        source: 'TRAINING_ASSIGNMENT',
        sourceId: r.id,
        status: (r.status === 'COMPLETED' ? 'COMPLETED' : 'ASSIGNED') as 'COMPLETED' | 'ASSIGNED',
        startedAt: r.createdAt,
        completedAt: r.completedAt,
        metadata: { trainingId: r.trainingId, score: r.score },
      }));
      await this.database.client
        .insert(riskInterventions)
        .values(values)
        .onConflictDoUpdate({
          target: [riskInterventions.organizationId, riskInterventions.source, riskInterventions.sourceId],
          set: { status: sql`excluded.status`, completedAt: sql`excluded.completed_at`, metadata: sql`excluded.metadata` },
        });
    }

    // Post-phishing learning moments: only COMPLETED sessions become interventions (an opened page is not learning).
    const learned = await this.database.client
      .select({ id: learningSessions.id, employeeId: learningSessions.employeeId, startedAt: learningSessions.startedAt, createdAt: learningSessions.createdAt, completedAt: learningSessions.completedAt, contentVersion: learningSessions.contentVersion, path: learningSessions.path })
      .from(learningSessions)
      .innerJoin(employees, eq(employees.id, learningSessions.employeeId))
      .where(and(eq(learningSessions.organizationId, organizationId), isNotNull(learningSessions.completedAt), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
    for (let i = 0; i < learned.length; i += 500) {
      const values = learned.slice(i, i + 500).map((r) => ({
        organizationId,
        employeeId: r.employeeId,
        type: 'TEACHABLE_MOMENT',
        source: 'LEARNING_SESSION',
        sourceId: r.id,
        status: 'COMPLETED' as const,
        startedAt: r.startedAt ?? r.createdAt,
        completedAt: r.completedAt,
        metadata: { contentVersion: r.contentVersion, path: r.path },
      }));
      await this.database.client
        .insert(riskInterventions)
        .values(values)
        .onConflictDoUpdate({
          target: [riskInterventions.organizationId, riskInterventions.source, riskInterventions.sourceId],
          set: { status: sql`excluded.status`, completedAt: sql`excluded.completed_at`, metadata: sql`excluded.metadata` },
        });
    }
    return rows.length + learned.length;
  }

  /** Measures every completed intervention whose measurement window has elapsed and has no outcome yet. */
  async measureDue(organizationId: string, asOf: Date): Promise<{ measured: number }> {
    const config = CURRENT_MODEL;
    const windowMs = config.intervention.measurementWindowDays * DAY_MS;
    const horizon = new Date(asOf.getTime() - 400 * DAY_MS);

    const measuredIds = this.database.client
      .select({ id: riskInterventionOutcomes.interventionId })
      .from(riskInterventionOutcomes)
      .where(and(eq(riskInterventionOutcomes.organizationId, organizationId), eq(riskInterventionOutcomes.calculationVersion, config.version)));

    const due = await this.database.client
      .select()
      .from(riskInterventions)
      .where(
        and(
          eq(riskInterventions.organizationId, organizationId),
          eq(riskInterventions.status, 'COMPLETED'),
          lte(riskInterventions.completedAt, new Date(asOf.getTime() - windowMs)),
          notInArray(riskInterventions.id, measuredIds),
        ),
      );
    const eligible = due.filter((i) => i.completedAt && i.startedAt >= horizon);
    let measured = 0;

    const employeeIds = [...new Set(eligible.map((i) => i.employeeId))];
    for (let i = 0; i < employeeIds.length; i += CHUNK) {
      const chunk = employeeIds.slice(i, i + CHUNK);
      const period = { from: new Date(asOf.getTime() - (config.loadDays + 400) * DAY_MS), to: asOf };
      const [sim, trn, lrn] = await Promise.all([this.phishing.getSignals(organizationId, chunk, period), this.training.getSignals(organizationId, chunk, period), this.learning.getSignals(organizationId, chunk, period)]);

      for (const intervention of eligible.filter((e) => chunk.includes(e.employeeId))) {
        const signals: BehavioralSignal[] = [...(sim.byEmployee.get(intervention.employeeId) ?? []), ...(trn.byEmployee.get(intervention.employeeId) ?? []), ...(lrn.byEmployee.get(intervention.employeeId) ?? [])];
        const completedAt = intervention.completedAt!;
        const afterDate = new Date(completedAt.getTime() + windowMs);
        const before = evaluateAt(signals, intervention.startedAt, config);
        const after = evaluateAt(signals, afterDate, config);
        const exposuresAfter = signals.filter((s) => s.eventType === 'EXPOSED' && s.occurredAt > completedAt && s.occurredAt <= afterDate).length;

        const comparable = before.score !== null && after.score !== null;
        const reliable = comparable && before.confidence >= config.intervention.minConfidence && after.confidence >= config.intervention.minConfidence && exposuresAfter >= 1;
        const reduction = comparable ? before.score! - after.score! : null;

        await this.database.client
          .insert(riskInterventionOutcomes)
          .values({
            organizationId,
            employeeId: intervention.employeeId,
            interventionId: intervention.id,
            beforeScore: before.score,
            afterScore: after.score,
            riskReduction: reduction,
            riskReductionPercent: reduction !== null && before.score! > 0 ? Math.round((reduction / before.score!) * 100) : null,
            measurementWindowDays: config.intervention.measurementWindowDays,
            confidence: Math.min(before.confidence, after.confidence),
            significance: reliable ? 'SIGNIFICANT' : 'INSUFFICIENT_DATA',
            calculationVersion: config.version,
          })
          .onConflictDoNothing();
        await this.database.client
          .update(riskInterventions)
          .set({ beforeScore: before.score, beforeConfidence: before.confidence })
          .where(and(eq(riskInterventions.id, intervention.id), eq(riskInterventions.organizationId, organizationId)));
        measured += 1;
      }
    }
    return { measured };
  }
}
