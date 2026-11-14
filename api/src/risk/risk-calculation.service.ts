import { Injectable, Logger } from '@nestjs/common';
import { and, eq, gte, isNull } from 'drizzle-orm';
import { sql } from 'drizzle-orm';
import { AuditService } from '../audit/audit.service';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import { modelWithMinGroupSize } from '../common/privacy-settings';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { employeeGroups, employees, groups, organizations, riskAggregateSnapshots, riskCalculationRuns, riskSnapshots } from '../db/schema';
import {
  CURRENT_MODEL,
  aggregateRisk,
  computeEmployeeRisk,
  contextFromAggregate,
  contextFromEmployee,
  evaluateAt,
  generateRecommendations,
  resolveAggregateTrend,
  type AggregateRiskResult,
  type RiskModelConfig,
  type BehavioralSignal,
  type EmployeeRiskResult,
} from './engine';
import { PhishingSimulationSignalProvider } from './providers/phishing-simulation-signal.provider';
import { TrainingSignalProvider } from './providers/training-signal.provider';
import { LearningSignalProvider } from './providers/learning-signal.provider';
import { RiskInterventionService } from './risk-intervention.service';
import { RiskRecommendationService } from './risk-recommendation.service';

const DAY_MS = 86_400_000;
const CHUNK = 500;
const CONCURRENT_RUN_WINDOW_MS = 10 * 60_000;

export interface RunOptions {
  trigger: 'CAMPAIGN_COMPLETED' | 'TRAINING_COMPLETED' | 'REPORT' | 'DAILY' | 'MANUAL' | 'BACKFILL' | 'SIGN_IN';
  asOf?: Date;
  /** Several dates ⇒ backfill: signals are loaded once and the pure engine is replayed for each date. */
  asOfDates?: Date[];
  actorEmail?: string;
  force?: boolean;
}

export interface RunSummary {
  runId: string | null;
  status: 'SUCCESS' | 'PARTIAL' | 'FAILED' | 'SKIPPED';
  processed: number;
  failed: number;
  /** Employees with no behavioural data yet (NO_DATA) — nothing to score. */
  skipped: number;
  droppedSourceRows: number;
  durationMs: number;
  calculatedOn: string;
}

export const dayString = (date: Date) => date.toISOString().slice(0, 10);

/** Same result shape, minus the heavy per-employee explanation — enough for aggregate history. */
const asEmployeeResult = (employeeId: string, signals: BehavioralSignal[], asOf: Date): EmployeeRiskResult => {
  const core = evaluateAt(signals, asOf, CURRENT_MODEL);
  return { ...core, factors: [], positiveSignals: [], employeeId, previousScore: null, trend: 'INSUFFICIENT_DATA', trendChange: null, trendWindowDays: null, momentum: 'UNKNOWN', priority: 0, periodStart: asOf, periodEnd: asOf };
};

interface DateBucket {
  current: EmployeeRiskResult[];
  prev30: EmployeeRiskResult[];
  prev90: EmployeeRiskResult[];
  // One array per CURRENT_MODEL.trend.shortLookbacksDays entry, same order — the aggregate-level fallback
  // candidates resolveAggregateTrend tries after prev30 (see that function's own doc comment).
  prevShort: EmployeeRiskResult[][];
}

@Injectable()
export class RiskCalculationService {
  private readonly logger = new Logger(RiskCalculationService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly phishing: PhishingSimulationSignalProvider,
    private readonly training: TrainingSignalProvider,
    private readonly learning: LearningSignalProvider,
    private readonly recommendations: RiskRecommendationService,
    private readonly interventions: RiskInterventionService,
    private readonly cache: CacheService,
    private readonly audit: AuditService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  async listActiveOrganizationIds(): Promise<string[]> {
    const rows = await this.database.client.select({ id: organizations.id }).from(organizations).where(eq(organizations.isActive, true));
    return rows.map((r) => r.id);
  }

  /** Weekly points over the last 26 weeks + today. Idempotent (upserts), safe to re-run. */
  async backfillOrganization(organizationId: string, actorEmail?: string, now = new Date()): Promise<RunSummary> {
    const dates: Date[] = [];
    for (let w = 26; w >= 1; w -= 1) dates.push(new Date(now.getTime() - w * 7 * DAY_MS));
    dates.push(now);
    return this.calculateOrganization(organizationId, { trigger: 'BACKFILL', asOfDates: dates, actorEmail, force: true });
  }

  async calculateOrganization(organizationId: string, options: RunOptions): Promise<RunSummary> {
    // An organisation being erased, or suspended/archived, is not worked on: no run, no audit entry. (A sign-in a moment before its erasure
    // used to leave a job that wrote into it while it was being deleted.)
    const [state] = await this.database.client.select({ isActive: organizations.isActive, deletionRequestedAt: organizations.deletionRequestedAt }).from(organizations).where(eq(organizations.id, organizationId));
    if (!state || !state.isActive || state.deletionRequestedAt) {
      return { runId: null, status: 'SKIPPED', processed: 0, failed: 0, skipped: 0, droppedSourceRows: 0, durationMs: 0, calculatedOn: dayString(options.asOf ?? new Date()) };
    }
    // Scores are the model's; only the group display threshold is the organisation's (Paramètres → Human Risk).
    const config = modelWithMinGroupSize(CURRENT_MODEL, await this.privacy.minGroupSize(organizationId));
    const started = Date.now();
    const asOfDates = [...(options.asOfDates?.length ? options.asOfDates : [options.asOf ?? new Date()])].sort((a, b) => a.getTime() - b.getTime());
    const latest = asOfDates[asOfDates.length - 1];
    const latestDay = dayString(latest);

    if (!options.force) {
      const since = new Date(Date.now() - CONCURRENT_RUN_WINDOW_MS);
      const [running] = await this.database.client
        .select({ id: riskCalculationRuns.id })
        .from(riskCalculationRuns)
        .where(and(eq(riskCalculationRuns.organizationId, organizationId), eq(riskCalculationRuns.status, 'RUNNING'), gte(riskCalculationRuns.startedAt, since)))
        .limit(1);
      // Upserts make a concurrent run harmless; skipping just avoids doing the work twice.
      if (running) return { runId: null, status: 'SKIPPED', processed: 0, failed: 0, skipped: 0, droppedSourceRows: 0, durationMs: 0, calculatedOn: latestDay };
    }

    const [run] = await this.database.client
      .insert(riskCalculationRuns)
      .values({ organizationId, trigger: options.trigger, calculatedOn: latestDay, calculationVersion: config.version })
      .returning({ id: riskCalculationRuns.id });

    try {
      const employeeRows = await this.database.client
        .select({ id: employees.id })
        .from(employees)
        .where(and(eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(employees.status, 'ACTIVE')));
      const employeeIds = employeeRows.map((e) => e.id);

      const memberships = await this.database.client
        .select({ employeeId: employeeGroups.employeeId, groupId: employeeGroups.groupId })
        .from(employeeGroups)
        .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
        .where(eq(groups.organizationId, organizationId));
      const members = new Map<string, Set<string>>();
      for (const m of memberships) {
        const set = members.get(m.groupId) ?? new Set<string>();
        set.add(m.employeeId);
        members.set(m.groupId, set);
      }

      const buckets = new Map<string, DateBucket>(asOfDates.map((d) => [dayString(d), { current: [], prev30: [], prev90: [], prevShort: config.trend.shortLookbacksDays.map(() => []) }]));
      const failedEmployees = new Set<string>();
      let noData = 0;
      let dropped = 0;
      const period = { from: new Date(asOfDates[0].getTime() - (config.loadDays + 120) * DAY_MS), to: latest };

      for (let i = 0; i < employeeIds.length; i += CHUNK) {
        const chunk = employeeIds.slice(i, i + CHUNK);
        const [sim, trn, lrn] = await Promise.all([this.phishing.getSignals(organizationId, chunk, period), this.training.getSignals(organizationId, chunk, period), this.learning.getSignals(organizationId, chunk, period)]);
        dropped += sim.skipped + trn.skipped + lrn.skipped;
        const snapshotRows: Array<typeof riskSnapshots.$inferInsert> = [];

        for (const employeeId of chunk) {
          const signals = [...(sim.byEmployee.get(employeeId) ?? []), ...(trn.byEmployee.get(employeeId) ?? []), ...(lrn.byEmployee.get(employeeId) ?? [])];
          try {
            for (const date of asOfDates) {
              const day = dayString(date);
              const isLatest = day === latestDay;
              const bucket = buckets.get(day)!;
              const result = computeEmployeeRisk(employeeId, signals, date, config);
              if (isLatest && result.score === null) noData += 1;
              bucket.current.push(isLatest ? result : { ...result, factors: [], positiveSignals: [] });
              bucket.prev30.push(asEmployeeResult(employeeId, signals, new Date(date.getTime() - 30 * DAY_MS)));
              bucket.prev90.push(asEmployeeResult(employeeId, signals, new Date(date.getTime() - 90 * DAY_MS)));
              config.trend.shortLookbacksDays.forEach((days, idx) => {
                bucket.prevShort[idx].push(asEmployeeResult(employeeId, signals, new Date(date.getTime() - days * DAY_MS)));
              });

              // History rows for people with nothing to score would only add noise; the latest day always exists.
              if (!isLatest && result.score === null) continue;
              const next = isLatest ? generateRecommendations(contextFromEmployee(result), config)[0] : undefined;
              snapshotRows.push({
                organizationId,
                employeeId,
                calculatedOn: day,
                calculationVersion: config.version,
                score: result.score,
                riskLevel: result.riskLevel,
                confidence: result.confidence,
                dataState: result.dataState,
                dataQuality: result.dataQuality,
                trend: result.trend,
                trendChange: result.trendChange,
                trendWindowDays: result.trendWindowDays,
                previousScore: result.previousScore,
                momentum: result.momentum,
                priority: result.priority,
                dimensions: result.dimensions,
                factors: result.factors,
                positiveSignals: result.positiveSignals,
                features: result.features,
                nextAction: next ? { ruleCode: next.ruleCode, title: next.title, actionType: next.action.type, label: next.action.label, href: next.action.href } : null,
                exposureCount: result.exposureCount,
                lastExposureAt: result.lastExposureAt,
                periodStart: result.periodStart,
                periodEnd: result.periodEnd,
              });
            }
          } catch (error) {
            // One broken employee never blocks the tenant.
            failedEmployees.add(employeeId);
            this.logger.warn(`risk: employee calculation failed org=${organizationId} employee=${employeeId}: ${(error as Error).message}`);
          }
        }
        await this.persistSnapshots(snapshotRows);
      }

      const failed = failedEmployees.size;
      for (const date of asOfDates) {
        const day = dayString(date);
        const bucket = buckets.get(day)!;
        const isLatest = day === latestDay;
        const aggregateRows = this.buildAggregateRows(organizationId, day, bucket, members, config);
        await this.persistAggregates(aggregateRows.rows);
        if (isLatest) await this.syncRecommendations(organizationId, bucket, aggregateRows, members);
      }

      await this.interventions.syncFromTraining(organizationId);
      await this.interventions.measureDue(organizationId, latest);

      await this.cache.delByPrefix(`risk:organization:${organizationId}:`);
      await this.cache.delByPrefix(`risk:employee:${organizationId}:`);
      await this.cache.delByPrefix(`risk:group:${organizationId}:`);

      const status = failed > 0 ? 'PARTIAL' : 'SUCCESS';
      const durationMs = Date.now() - started;
      await this.database.client
        .update(riskCalculationRuns)
        .set({ status, finishedAt: new Date(), durationMs, employeesProcessed: employeeIds.length - failed, employeesFailed: failed, employeesSkipped: noData })
        .where(eq(riskCalculationRuns.id, run.id));
      await this.audit.record({
        organizationId,
        actorEmail: options.actorEmail ?? 'system@phishaware',
        action: 'RISK_CALCULATION_COMPLETED',
        resourceType: 'risk_calculation_run',
        resourceId: run.id,
        metadata: { trigger: options.trigger, processed: employeeIds.length - failed, failed, version: config.version },
      });
      this.logger.log(`risk: run ok org=${organizationId} run=${run.id} trigger=${options.trigger} processed=${employeeIds.length - failed} failed=${failed} nodata=${noData} droppedRows=${dropped} durationMs=${durationMs}`);
      return { runId: run.id, status, processed: employeeIds.length - failed, failed, skipped: noData, droppedSourceRows: dropped, durationMs, calculatedOn: latestDay };
    } catch (error) {
      const durationMs = Date.now() - started;
      await this.database.client
        .update(riskCalculationRuns)
        .set({ status: 'FAILED', finishedAt: new Date(), durationMs, error: (error as Error).message.slice(0, 500) })
        .where(eq(riskCalculationRuns.id, run.id));
      this.logger.error(`risk: run failed org=${organizationId} run=${run.id}: ${(error as Error).message}`);
      throw error;
    }
  }

  private async persistSnapshots(rows: Array<typeof riskSnapshots.$inferInsert>) {
    for (let i = 0; i < rows.length; i += 200) {
      await this.database.client
        .insert(riskSnapshots)
        .values(rows.slice(i, i + 200))
        .onConflictDoUpdate({
          target: [riskSnapshots.organizationId, riskSnapshots.employeeId, riskSnapshots.calculatedOn, riskSnapshots.calculationVersion],
          set: {
            score: sql`excluded.score`,
            riskLevel: sql`excluded.risk_level`,
            confidence: sql`excluded.confidence`,
            dataState: sql`excluded.data_state`,
            dataQuality: sql`excluded.data_quality`,
            trend: sql`excluded.trend`,
            trendChange: sql`excluded.trend_change`,
            trendWindowDays: sql`excluded.trend_window_days`,
            previousScore: sql`excluded.previous_score`,
            momentum: sql`excluded.momentum`,
            priority: sql`excluded.priority`,
            dimensions: sql`excluded.dimensions`,
            factors: sql`excluded.factors`,
            positiveSignals: sql`excluded.positive_signals`,
            features: sql`excluded.features`,
            nextAction: sql`excluded.next_action`,
            exposureCount: sql`excluded.exposure_count`,
            lastExposureAt: sql`excluded.last_exposure_at`,
            periodStart: sql`excluded.period_start`,
            periodEnd: sql`excluded.period_end`,
            calculatedAt: sql`now()`,
          },
        });
    }
  }

  private aggregateRow(organizationId: string, groupId: string | null, day: string, agg: AggregateRiskResult, prev30: AggregateRiskResult, prev90: AggregateRiskResult, shortCandidates: AggregateRiskResult[]) {
    const config = CURRENT_MODEL;
    const t30 = resolveAggregateTrend(agg, [prev30, ...shortCandidates], config);
    const diff = (a: AggregateRiskResult, b: AggregateRiskResult) => (a.score !== null && b.score !== null && !a.suppressed && !b.suppressed ? a.score - b.score : null);
    const row: typeof riskAggregateSnapshots.$inferInsert = {
      organizationId,
      groupId,
      calculatedOn: day,
      calculationVersion: config.version,
      score: agg.score,
      riskLevel: agg.riskLevel,
      confidence: agg.confidence,
      dataState: agg.dataState,
      trend: t30.trend,
      change30d: diff(agg, prev30),
      change90d: diff(agg, prev90),
      userCount: agg.totalEmployees,
      measuredCount: agg.measuredEmployees,
      coveragePercent: Math.round(agg.coverage * 100),
      suppressed: agg.suppressed,
      distribution: { counts: agg.distribution, percent: agg.distributionPercent },
      dimensions: agg.dimensions,
      topRiskDrivers: agg.topRiskDrivers,
      positiveDrivers: agg.positiveDrivers,
      rates: agg.rates,
    };
    return { row, trend: t30 };
  }

  private buildAggregateRows(organizationId: string, day: string, bucket: DateBucket, members: Map<string, Set<string>>, config: RiskModelConfig) {
    const org = aggregateRisk(bucket.current, 'ORGANIZATION', config);
    const org30 = aggregateRisk(bucket.prev30, 'ORGANIZATION', config);
    const org90 = aggregateRisk(bucket.prev90, 'ORGANIZATION', config);
    const orgShort = bucket.prevShort.map((list) => aggregateRisk(list, 'ORGANIZATION', config));
    const orgRow = this.aggregateRow(organizationId, null, day, org, org30, org90, orgShort);

    const groupResults: Array<{ groupId: string; agg: AggregateRiskResult; members: EmployeeRiskResult[]; trend: { trend: import('./engine').RiskTrend; change: number | null } }> = [];
    const rows: Array<typeof riskAggregateSnapshots.$inferInsert> = [orgRow.row];
    for (const [groupId, ids] of members) {
      const pick = (list: EmployeeRiskResult[]) => list.filter((r) => ids.has(r.employeeId));
      const current = pick(bucket.current);
      if (current.length === 0) continue;
      const agg = aggregateRisk(current, 'GROUP', config);
      const groupShort = bucket.prevShort.map((list) => aggregateRisk(pick(list), 'GROUP', config));
      const built = this.aggregateRow(organizationId, groupId, day, agg, aggregateRisk(pick(bucket.prev30), 'GROUP', config), aggregateRisk(pick(bucket.prev90), 'GROUP', config), groupShort);
      rows.push(built.row);
      groupResults.push({ groupId, agg, members: current, trend: built.trend });
    }
    return { rows, org, orgTrend: orgRow.trend, groupResults };
  }

  private async persistAggregates(rows: Array<typeof riskAggregateSnapshots.$inferInsert>) {
    const set = {
      score: sql`excluded.score`,
      riskLevel: sql`excluded.risk_level`,
      confidence: sql`excluded.confidence`,
      dataState: sql`excluded.data_state`,
      trend: sql`excluded.trend`,
      change30d: sql`excluded.change_30d`,
      change90d: sql`excluded.change_90d`,
      userCount: sql`excluded.user_count`,
      measuredCount: sql`excluded.measured_count`,
      coveragePercent: sql`excluded.coverage_percent`,
      suppressed: sql`excluded.suppressed`,
      distribution: sql`excluded.distribution`,
      dimensions: sql`excluded.dimensions`,
      topRiskDrivers: sql`excluded.top_risk_drivers`,
      positiveDrivers: sql`excluded.positive_drivers`,
      rates: sql`excluded.rates`,
      calculatedAt: sql`now()`,
    };
    const orgRows = rows.filter((r) => !r.groupId);
    const groupRows = rows.filter((r) => r.groupId);
    if (orgRows.length) {
      await this.database.client
        .insert(riskAggregateSnapshots)
        .values(orgRows)
        .onConflictDoUpdate({ target: [riskAggregateSnapshots.organizationId, riskAggregateSnapshots.calculatedOn, riskAggregateSnapshots.calculationVersion], targetWhere: sql`group_id is null`, set });
    }
    for (let i = 0; i < groupRows.length; i += 200) {
      await this.database.client
        .insert(riskAggregateSnapshots)
        .values(groupRows.slice(i, i + 200))
        .onConflictDoUpdate({
          target: [riskAggregateSnapshots.organizationId, riskAggregateSnapshots.groupId, riskAggregateSnapshots.calculatedOn, riskAggregateSnapshots.calculationVersion],
          targetWhere: sql`group_id is not null`,
          set,
        });
    }
  }

  private async syncRecommendations(organizationId: string, bucket: DateBucket, built: ReturnType<RiskCalculationService['buildAggregateRows']>, _members: Map<string, Set<string>>) {
    const config = CURRENT_MODEL;
    // An organisation measured on too few people is suppressed like a group: no collective recommendation is drawn from a figure that is not shown (« aucune simulation reçue » would even be false).
    const orgRecs = built.org.suppressed ? [] : generateRecommendations(contextFromAggregate('ORGANIZATION', built.org, bucket.current, built.orgTrend), config);
    await this.recommendations.sync(organizationId, null, orgRecs, config.version);
    for (const group of built.groupResults) {
      const recs = group.agg.suppressed ? [] : generateRecommendations(contextFromAggregate('GROUP', group.agg, group.members, group.trend), config);
      await this.recommendations.sync(organizationId, group.groupId, recs, config.version);
    }
  }
}
