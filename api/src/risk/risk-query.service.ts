import { Injectable, NotFoundException } from '@nestjs/common';
import { modelWithMinGroupSize } from '../common/privacy-settings';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { and, asc, count, desc, eq, gte, ilike, inArray, isNotNull, isNull, lte, or, sql, type SQL } from 'drizzle-orm';
import { CacheService } from '../common/cache.service';
import { DatabaseService } from '../db/database.service';
import {
  campaignEvents,
  campaignRecipients,
  campaigns,
  employeeGroups,
  employees,
  groups,
  riskAggregateSnapshots,
  riskCalculationRuns,
  riskInterventionOutcomes,
  riskInterventions,
  riskSnapshots,
  trainingAssignments,
} from '../db/schema';
import {
  CURRENT_MODEL,
  DIMENSION_KEYS,
  DIMENSION_LABELS,
  RISK_LEVEL_LABELS,
  attributeMovements,
  buildExecutiveSummary,
  creditsCredentialAtPrior,
  detectCombinations,
  explainInsights,
  contextFromEmployee,
  explainModel,
  factorLabel,
  generateRecommendations,
  type DatedEvent,
  type AggregateRiskResult,
  type EmployeeRiskResult,
  type RecentFeatures,
  type RiskFactor,
} from './engine';
import { RiskRecommendationService } from './risk-recommendation.service';

export const RISK_PERIODS = { '30d': 30, '90d': 90, '180d': 180, '1y': 365 } as const;
export type RiskPeriodKey = keyof typeof RISK_PERIODS;

const DAY_MS = 86_400_000;
const CACHE_TTL_SECONDS = 300;
const MODEL = CURRENT_MODEL.version;

type AggRow = typeof riskAggregateSnapshots.$inferSelect;
type SnapRow = typeof riskSnapshots.$inferSelect;

const dayString = (d: Date) => d.toISOString().slice(0, 10);
const shiftDay = (day: string, days: number) => dayString(new Date(new Date(`${day}T00:00:00Z`).getTime() + days * DAY_MS));
const escapeLike = (term: string) => `%${term.replace(/[%_\\]/g, (m) => `\\${m}`)}%`;

const factorView = (f: RiskFactor) => ({ type: f.type, label: factorLabel(f.type), impact: Math.round(f.impact * 10) / 10, direction: f.direction, severity: f.severity, evidenceCount: f.evidenceCount, periodDays: f.periodDays });

function aggregateFromRow(row: AggRow): AggregateRiskResult {
  const dist = row.distribution as { counts?: AggregateRiskResult['distribution']; percent?: AggregateRiskResult['distributionPercent'] };
  const zero = { VERY_LOW: 0, LOW: 0, MODERATE: 0, HIGH: 0, VERY_HIGH: 0 };
  return {
    totalEmployees: row.userCount,
    measuredEmployees: row.measuredCount,
    coverage: row.coveragePercent / 100,
    suppressed: row.suppressed,
    score: row.score,
    riskLevel: row.riskLevel,
    confidence: row.confidence,
    dataState: row.dataState,
    distribution: dist.counts ?? { ...zero, unmeasured: 0 },
    distributionPercent: dist.percent ?? zero,
    dimensions: row.dimensions as AggregateRiskResult['dimensions'],
    topRiskDrivers: row.topRiskDrivers as AggregateRiskResult['topRiskDrivers'],
    positiveDrivers: row.positiveDrivers as AggregateRiskResult['positiveDrivers'],
    rates: row.rates as AggregateRiskResult['rates'],
  };
}

export function employeeFromRow(row: SnapRow): EmployeeRiskResult {
  return {
    asOf: new Date(`${row.calculatedOn}T00:00:00Z`),
    version: row.calculationVersion,
    dataState: row.dataState,
    dataQuality: row.dataQuality as EmployeeRiskResult['dataQuality'],
    score: row.score,
    riskLevel: row.riskLevel,
    confidence: row.confidence,
    dimensions: row.dimensions as EmployeeRiskResult['dimensions'],
    factors: row.factors as RiskFactor[],
    positiveSignals: row.positiveSignals as EmployeeRiskResult['positiveSignals'],
    exposureCount: row.exposureCount,
    lastExposureAt: row.lastExposureAt,
    features: row.features as RecentFeatures,
    employeeId: row.employeeId,
    previousScore: row.previousScore,
    trend: row.trend,
    trendChange: row.trendChange,
    trendWindowDays: row.trendWindowDays,
    momentum: row.momentum,
    priority: row.priority,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
  };
}

const recView = (r: { id: string; ruleCode: string; scope: string; title: string; description: string; reason: string; priority: number; action: unknown; expectedOutcome: string; createdAt: Date }) => ({
  id: r.id,
  ruleCode: r.ruleCode,
  scope: r.scope,
  title: r.title,
  description: r.description,
  reason: r.reason,
  priority: r.priority,
  action: r.action,
  expectedOutcome: r.expectedOutcome,
  createdAt: r.createdAt,
});

/** The overview payload is a single JSON document consumed as-is by the dashboard (documented in docs/security/human-risk-model.md). */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type OverviewPayload = Record<string, any>;

export interface EmployeeListFilters {
  page?: number;
  limit?: number;
  search?: string;
  level?: string;
  trend?: string;
  groupId?: string;
  dimension?: string;
  sort?: 'priority' | 'score' | 'name' | 'lastAssessment';
  /** Restrict to these people (resolved server-side from an Action Center rule; never taken from the client). */
  ids?: string[];
  /** Group-scoped access (docs/audits/permissions-audit.md §J action #17) — `null`/absent = unrestricted; intersected with `ids`, never replacing it. */
  scopedIds?: string[] | null;
}

@Injectable()
export class RiskQueryService {
  constructor(
    private readonly database: DatabaseService,
    private readonly cache: CacheService,
    private readonly recommendations: RiskRecommendationService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  // ---- helpers ------------------------------------------------------------------------------------------

  private aggScope(organizationId: string, groupId: string | null) {
    const base = [eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, MODEL)];
    return and(...base, groupId ? eq(riskAggregateSnapshots.groupId, groupId) : isNull(riskAggregateSnapshots.groupId))!;
  }

  private async assertGroup(organizationId: string, groupId: string) {
    const [group] = await this.database.client.select({ id: groups.id, name: groups.name }).from(groups).where(and(eq(groups.id, groupId), eq(groups.organizationId, organizationId)));
    if (!group) throw new NotFoundException('Groupe introuvable.');
    return group;
  }

  private async latestAggregate(organizationId: string, groupId: string | null) {
    const [row] = await this.database.client.select().from(riskAggregateSnapshots).where(this.aggScope(organizationId, groupId)).orderBy(desc(riskAggregateSnapshots.calculatedOn)).limit(1);
    return row ?? null;
  }

  private async latestEmployeeDay(organizationId: string): Promise<string | null> {
    const [row] = await this.database.client
      .select({ day: sql<string | null>`max(${riskSnapshots.calculatedOn})` })
      .from(riskSnapshots)
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL)));
    return row?.day ?? null;
  }

  // ---- overview -----------------------------------------------------------------------------------------

  /** One aggregated payload for the whole dashboard. Cached in full, redacted per caller on the way out. */
  async getOverview(organizationId: string, options: { period: RiskPeriodKey; groupId?: string | null; canSeeIndividuals: boolean }): Promise<OverviewPayload> {
    const groupId = options.groupId ?? null;
    if (groupId) await this.assertGroup(organizationId, groupId);
    const key = `risk:organization:${organizationId}:overview:${options.period}:${groupId ?? 'all'}`;
    const cached = await this.cache.get<OverviewPayload>(key);
    const payload: OverviewPayload = cached ?? (await this.buildOverview(organizationId, options.period, groupId));
    if (!cached) await this.cache.set(key, payload, CACHE_TTL_SECONDS);
    return options.canSeeIndividuals ? { ...payload, individualAccess: true } : { ...payload, attentionEmployees: null, individualAccess: false };
  }

  private async buildOverview(organizationId: string, period: RiskPeriodKey, groupId: string | null): Promise<OverviewPayload> {
    const days = RISK_PERIODS[period];
    const latest = await this.latestAggregate(organizationId, groupId);
    const model = { version: MODEL, name: 'Modèle HRM v1' };
    if (!latest) {
      return { state: 'NO_DATA', period, model, hero: null, kpis: null, series: [], markers: [], distribution: null, dimensions: null, topRiskDrivers: [], positiveSignals: [], recommendations: [], groups: [], attentionEmployees: [], executiveSummary: buildExecutiveSummary({ current: aggregateFromRow(this.emptyRow(organizationId)), change30: null }), interventions: null, scope: groupId ? 'GROUP' : 'ORGANIZATION', calculatedAt: null };
    }

    const agg = aggregateFromRow(latest);
    const from = shiftDay(latest.calculatedOn, -days);
    const series = await this.database.client
      .select({ date: riskAggregateSnapshots.calculatedOn, score: riskAggregateSnapshots.score, confidence: riskAggregateSnapshots.confidence })
      .from(riskAggregateSnapshots)
      .where(and(this.aggScope(organizationId, groupId), gte(riskAggregateSnapshots.calculatedOn, from), isNotNull(riskAggregateSnapshots.score)))
      .orderBy(asc(riskAggregateSnapshots.calculatedOn));

    const [previous] = await this.database.client
      .select()
      .from(riskAggregateSnapshots)
      .where(and(this.aggScope(organizationId, groupId), lte(riskAggregateSnapshots.calculatedOn, from)))
      .orderBy(desc(riskAggregateSnapshots.calculatedOn))
      .limit(1);
    const prev = previous ? aggregateFromRow(previous) : null;
    const delta = (a: number | null | undefined, b: number | null | undefined) => (a !== null && a !== undefined && b !== null && b !== undefined ? Math.round(a - b) : null);
    const rateDelta = (a: number | null, b: number | null | undefined) => (a !== null && b !== null && b !== undefined ? Math.round((a - b) * 100) : null);

    const recs = await this.recommendations.listOpen(organizationId, groupId, 8);
    const interventions = groupId ? null : await this.interventionSummary(organizationId, days);

    return {
      state: agg.dataState,
      // The organisation's confidentiality threshold (Paramètres → Human Risk): pages and exports quote it, never a fixed 5.
      minGroupSize: await this.privacy.minGroupSize(organizationId),
      period,
      scope: groupId ? 'GROUP' : 'ORGANIZATION',
      model,
      calculatedAt: latest.calculatedAt,
      calculatedOn: latest.calculatedOn,
      suppressed: agg.suppressed,
      hero: {
        score: agg.score,
        riskLevel: agg.riskLevel,
        riskLevelLabel: agg.riskLevel ? RISK_LEVEL_LABELS[agg.riskLevel] : null,
        confidence: agg.confidence,
        dataState: agg.dataState,
        trend: latest.trend,
        change30d: latest.change30d,
        change90d: latest.change90d,
        changeVsPeriod: delta(agg.score, prev?.score),
        previousScore: prev?.score ?? null,
        users: agg.totalEmployees,
        measured: agg.measuredEmployees,
      },
      kpis: {
        humanRisk: { value: agg.score, delta: delta(agg.score, prev?.score) },
        phishing: { value: agg.dimensions.phishing, delta: delta(agg.dimensions.phishing, prev?.dimensions.phishing) },
        reportingRate: { value: agg.rates.reportRate90 === null ? null : Math.round(agg.rates.reportRate90 * 100), delta: rateDelta(agg.rates.reportRate90, prev?.rates.reportRate90) },
        trainingEffectiveness: interventions ? { averageReduction: interventions.averageReduction, measured: interventions.measured, improved: interventions.improved } : null,
        coverage: { value: latest.coveragePercent, delta: previous && previous.measuredCount > 0 ? latest.coveragePercent - previous.coveragePercent : null },
      },
      series,
      markers: await this.markers(organizationId, from),
      distribution: { counts: agg.distribution, percent: agg.distributionPercent },
      // `configDependent`: "Non mesurée" on `credential` can mean "no simulation this period included
      // a fake login page" (a campaign-configuration fact) rather than a real lack of data — unlike
      // every other dimension, where null really does mean nobody has been tested on it at all. Reuses
      // the same predicate the scoring fix (docs/audits/risque-humain-audit.md §11.4) relies on, so the
      // UI note and the engine's own treatment of this dimension can never drift apart.
      dimensions: DIMENSION_KEYS.map((k) => ({ key: k, label: DIMENSION_LABELS[k], value: agg.dimensions[k], configDependent: k === 'credential' && creditsCredentialAtPrior(agg.dimensions) })),
      topRiskDrivers: agg.topRiskDrivers.map((d) => ({ ...d, label: factorLabel(d.type) })),
      positiveSignals: agg.positiveDrivers.map((d) => ({ ...d, label: factorLabel(d.type) })),
      recommendations: recs.map(recView),
      priorityActions: recs.slice(0, 3).map(recView),
      groups: groupId ? [] : await this.groupRows(organizationId, latest.calculatedOn),
      attentionEmployees: await this.attentionEmployees(organizationId, groupId),
      executiveSummary: buildExecutiveSummary({ current: agg, change30: latest.change30d }),
      interventions,
    };
  }

  private emptyRow(organizationId: string): AggRow {
    return { id: '', organizationId, groupId: null, calculatedOn: dayString(new Date()), calculationVersion: MODEL, score: null, riskLevel: null, confidence: 0, dataState: 'NO_DATA', trend: 'INSUFFICIENT_DATA', change30d: null, change90d: null, userCount: 0, measuredCount: 0, coveragePercent: 0, suppressed: false, distribution: {}, dimensions: {}, topRiskDrivers: [], positiveDrivers: [], rates: {}, calculatedAt: new Date() };
  }

  private async markers(organizationId: string, fromDay: string) {
    const from = new Date(`${fromDay}T00:00:00Z`);
    const [done, outcomes] = await Promise.all([
      this.database.client.select({ name: campaigns.name, at: campaigns.completedAt }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED'), gte(campaigns.completedAt, from))).orderBy(desc(campaigns.completedAt)).limit(20),
      this.database.client.select({ at: riskInterventionOutcomes.measuredAt, reduction: riskInterventionOutcomes.riskReduction }).from(riskInterventionOutcomes).where(and(eq(riskInterventionOutcomes.organizationId, organizationId), eq(riskInterventionOutcomes.significance, 'SIGNIFICANT'), gte(riskInterventionOutcomes.measuredAt, from))).limit(50),
    ]);
    const byDay = new Map<string, { n: number; total: number }>();
    for (const o of outcomes) {
      const d = dayString(o.at);
      const e = byDay.get(d) ?? { n: 0, total: 0 };
      e.n += 1;
      e.total += o.reduction ?? 0;
      byDay.set(d, e);
    }
    return [
      ...done.filter((c) => c.at).map((c) => ({ date: dayString(c.at!), type: 'CAMPAIGN' as const, label: c.name })),
      ...[...byDay.entries()].map(([date, e]) => ({ date, type: 'INTERVENTION' as const, label: `${e.n} intervention(s) mesurée(s), ${e.total >= 0 ? '−' : '+'}${Math.abs(Math.round(e.total / e.n))} pts en moyenne` })),
    ];
  }

  private async groupRows(organizationId: string, day: string) {
    const rows = await this.database.client
      .select({ row: riskAggregateSnapshots, name: groups.name })
      .from(riskAggregateSnapshots)
      .innerJoin(groups, eq(groups.id, riskAggregateSnapshots.groupId))
      .where(and(eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, MODEL), eq(riskAggregateSnapshots.calculatedOn, day), isNotNull(riskAggregateSnapshots.groupId), eq(groups.organizationId, organizationId)));
    return rows
      .map(({ row, name }) => {
        const rates = row.rates as AggregateRiskResult['rates'];
        return {
          groupId: row.groupId,
          name,
          users: row.userCount,
          measured: row.measuredCount,
          suppressed: row.suppressed,
          score: row.suppressed ? null : row.score,
          riskLevel: row.suppressed ? null : row.riskLevel,
          trend: row.suppressed ? 'INSUFFICIENT_DATA' : row.trend,
          confidence: row.suppressed ? null : row.confidence,
          clickRate: row.suppressed || rates.clickRate90 === null || rates.clickRate90 === undefined ? null : Math.round(rates.clickRate90 * 100),
          reportingRate: row.suppressed || rates.reportRate90 === null || rates.reportRate90 === undefined ? null : Math.round(rates.reportRate90 * 100),
          coverage: row.coveragePercent,
        };
      })
      .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  }

  private async attentionEmployees(organizationId: string, groupId: string | null) {
    const day = await this.latestEmployeeDay(organizationId);
    if (!day) return [];
    const conditions: SQL[] = [eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL), eq(riskSnapshots.calculatedOn, day), isNotNull(riskSnapshots.score), isNull(employees.deletedAt), gte(riskSnapshots.priority, 25)];
    if (groupId) conditions.push(inArray(riskSnapshots.employeeId, this.database.client.select({ id: employeeGroups.employeeId }).from(employeeGroups).where(eq(employeeGroups.groupId, groupId))));
    const rows = await this.database.client
      .select({ snap: riskSnapshots, firstName: employees.firstName, lastName: employees.lastName })
      .from(riskSnapshots)
      .innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId)))
      .where(and(...conditions))
      .orderBy(desc(riskSnapshots.priority))
      .limit(8);
    return rows.map(({ snap, firstName, lastName }) => this.employeeListItem(snap, `${firstName} ${lastName}`.trim(), undefined));
  }

  // ---- employees ----------------------------------------------------------------------------------------

  private employeeListItem(snap: SnapRow, name: string, email: string | undefined) {
    const factors = (snap.factors as RiskFactor[]).filter((f) => f.direction === 'RISK_INCREASING');
    return {
      employeeId: snap.employeeId,
      name,
      email,
      score: snap.score,
      riskLevel: snap.riskLevel,
      riskLevelLabel: snap.riskLevel ? RISK_LEVEL_LABELS[snap.riskLevel] : null,
      confidence: snap.confidence,
      dataState: snap.dataState,
      trend: snap.trend,
      trendChange: snap.trendChange,
      trendWindowDays: snap.trendWindowDays,
      momentum: snap.momentum,
      priority: snap.priority,
      topFactor: factors[0] ? { type: factors[0].type, label: factorLabel(factors[0].type) } : null,
      lastAssessmentAt: snap.lastExposureAt,
      nextAction: snap.nextAction,
    };
  }

  async listEmployees(organizationId: string, filters: EmployeeListFilters) {
    const day = await this.latestEmployeeDay(organizationId);
    const page = Math.max(1, filters.page ?? 1);
    const limit = Math.min(100, Math.max(1, filters.limit ?? 25));
    if (!day) return { items: [], total: 0, page, limit, calculatedOn: null };

    const conditions: SQL[] = [eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL), eq(riskSnapshots.calculatedOn, day), isNull(employees.deletedAt)];
    if (filters.ids) conditions.push(filters.ids.length ? inArray(riskSnapshots.employeeId, filters.ids) : sql`false`);
    if (filters.scopedIds) conditions.push(filters.scopedIds.length ? inArray(riskSnapshots.employeeId, filters.scopedIds) : sql`false`);
    if (filters.level === 'UNMEASURED') conditions.push(isNull(riskSnapshots.score));
    else if (filters.level) conditions.push(eq(riskSnapshots.riskLevel, filters.level as SnapRow['riskLevel'] & string));
    if (filters.trend) conditions.push(eq(riskSnapshots.trend, filters.trend as SnapRow['trend']));
    if (filters.groupId) {
      await this.assertGroup(organizationId, filters.groupId);
      conditions.push(inArray(riskSnapshots.employeeId, this.database.client.select({ id: employeeGroups.employeeId }).from(employeeGroups).where(eq(employeeGroups.groupId, filters.groupId))));
    }
    if (filters.dimension && (DIMENSION_KEYS as readonly string[]).includes(filters.dimension)) {
      conditions.push(sql`(${riskSnapshots.dimensions} ->> ${filters.dimension})::int >= ${CURRENT_MODEL.recommendation.highDimension}`);
    }
    const search = filters.search?.trim();
    if (search) {
      const term = escapeLike(search);
      conditions.push(or(ilike(employees.firstName, term), ilike(employees.lastName, term), ilike(employees.email, term))!);
    }
    const where = and(...conditions);
    const order =
      filters.sort === 'score' ? [sql`${riskSnapshots.score} desc nulls last`] : filters.sort === 'name' ? [asc(employees.lastName), asc(employees.firstName)] : filters.sort === 'lastAssessment' ? [sql`${riskSnapshots.lastExposureAt} desc nulls last`] : [desc(riskSnapshots.priority), sql`${riskSnapshots.score} desc nulls last`];

    const base = this.database.client.select({ snap: riskSnapshots, firstName: employees.firstName, lastName: employees.lastName, email: employees.email }).from(riskSnapshots).innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId)));
    const [rows, totals] = await Promise.all([
      base.where(where).orderBy(...order).limit(limit).offset((page - 1) * limit),
      this.database.client.select({ value: count() }).from(riskSnapshots).innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId))).where(where),
    ]);
    return { items: rows.map((r) => this.employeeListItem(r.snap, `${r.firstName} ${r.lastName}`.trim(), r.email)), total: Number(totals[0]?.value ?? 0), page, limit, calculatedOn: day };
  }

  async getEmployee(organizationId: string, employeeId: string, scopedIds: string[] | null = null) {
    // Checked before the per-employee cache below, so a cached profile can never be served out of scope.
    if (scopedIds !== null && !scopedIds.includes(employeeId)) throw new NotFoundException('Employé introuvable.');
    const [employee] = await this.database.client
      .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    if (!employee || employee.deletedAt) throw new NotFoundException('Employé introuvable.');

    const key = `risk:employee:${organizationId}:${employeeId}`;
    const cached = await this.cache.get<Record<string, unknown>>(key);
    if (cached) return cached;

    const history = await this.database.client
      .select()
      .from(riskSnapshots)
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.employeeId, employeeId), eq(riskSnapshots.calculationVersion, MODEL)))
      .orderBy(desc(riskSnapshots.calculatedOn))
      .limit(120);
    const latest = history[0] ?? null;
    const groupRows = await this.database.client.select({ id: groups.id, name: groups.name }).from(employeeGroups).innerJoin(groups, eq(groups.id, employeeGroups.groupId)).where(and(eq(employeeGroups.employeeId, employeeId), eq(groups.organizationId, organizationId)));

    const base = { employee: { id: employee.id, name: `${employee.firstName} ${employee.lastName}`.trim(), email: employee.email, groups: groupRows }, model: { version: MODEL, name: 'Modèle HRM v1' } };
    if (!latest) {
      const empty = { ...base, state: 'NO_DATA', current: null, history: [], dimensions: null, riskDrivers: [], positiveSignals: [], recommendations: [], combinations: [], movements: [], timeline: await this.timeline(organizationId, employeeId), interventions: [] };
      await this.cache.set(key, empty, CACHE_TTL_SECONDS);
      return empty;
    }
    const result = employeeFromRow(latest);
    const timeline = await this.timeline(organizationId, employeeId);
    const POSITIVE_KINDS = new Set(['REPORTED', 'TRAINING_COMPLETED', 'OUTCOME']);
    const events: DatedEvent[] = timeline.map((t) => ({ at: t.at, kind: t.kind, label: t.detail && t.kind !== 'OUTCOME' ? `${t.label} · ${t.detail}` : t.label, positive: POSITIVE_KINDS.has(t.kind) }));
    const increasing = result.factors.filter((f) => f.direction === 'RISK_INCREASING').map(factorView);
    const reducing = result.factors.filter((f) => f.direction === 'RISK_REDUCING').map(factorView);
    const payload = {
      ...base,
      state: result.dataState,
      calculatedOn: latest.calculatedOn,
      current: {
        score: result.score,
        riskLevel: result.riskLevel,
        riskLevelLabel: result.riskLevel ? RISK_LEVEL_LABELS[result.riskLevel] : null,
        confidence: result.confidence,
        dataState: result.dataState,
        dataQuality: result.dataQuality,
        trend: result.trend,
        trendChange: result.trendChange,
        trendWindowDays: result.trendWindowDays,
        previousScore: result.previousScore,
        momentum: result.momentum,
        priority: result.priority,
        lastAssessmentAt: result.lastExposureAt,
        exposureCount: result.exposureCount,
      },
      history: [...history].reverse().filter((h) => h.score !== null).map((h) => ({ date: h.calculatedOn, score: h.score, confidence: h.confidence })),
      dimensions: DIMENSION_KEYS.map((k) => ({ key: k, label: DIMENSION_LABELS[k], value: result.dimensions[k], configDependent: k === 'credential' && creditsCredentialAtPrior(result.dimensions) })),
      riskDrivers: increasing.slice(0, 3),
      allFactors: [...increasing, ...reducing],
      positiveSignals: [...reducing.slice(0, 3), ...result.positiveSignals.map((p) => ({ ...p, label: factorLabel(p.type) }))],
      recommendations: generateRecommendations(contextFromEmployee(result)).slice(0, 4),
      combinations: detectCombinations(result),
      movements: attributeMovements([...history].reverse().map((h) => ({ date: h.calculatedOn, score: h.score })), events),
      timeline,
      interventions: await this.employeeInterventions(organizationId, employeeId),
    };
    await this.cache.set(key, payload, CACHE_TTL_SECONDS);
    return payload;
  }

  private async timeline(organizationId: string, employeeId: string) {
    const LABELS: Record<string, string> = { SENT: 'Simulation reçue', CLICKED: 'Lien de la simulation ouvert', VISITED: 'Page simulée consultée', FORM_SUBMITTED: 'Interaction avec une page de connexion simulée', REPORTED: 'Simulation signalée' };
    const events = await this.database.client
      .select({ recipientId: campaignRecipients.id, type: campaignEvents.eventType, at: campaignEvents.occurredAt, campaign: campaigns.name })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(campaignEvents, eq(campaignEvents.campaignRecipientId, campaignRecipients.id))
      .where(and(eq(campaigns.organizationId, organizationId), eq(campaignRecipients.employeeId, employeeId), inArray(campaignEvents.eventType, ['SENT', 'CLICKED', 'VISITED', 'FORM_SUBMITTED', 'REPORTED'])))
      .orderBy(desc(campaignEvents.occurredAt))
      .limit(150);
    const seen = new Set<string>();
    const items: Array<{ at: Date; kind: string; label: string; detail?: string }> = [];
    for (const e of events) {
      const key = `${e.recipientId}:${e.type}`;
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ at: e.at, kind: e.type, label: LABELS[e.type] ?? e.type, detail: e.campaign });
    }
    const trainings = await this.database.client.select().from(trainingAssignments).where(and(eq(trainingAssignments.organizationId, organizationId), eq(trainingAssignments.employeeId, employeeId))).orderBy(desc(trainingAssignments.createdAt)).limit(20);
    for (const t of trainings) {
      items.push({ at: t.createdAt, kind: 'TRAINING_ASSIGNED', label: 'Formation assignée' });
      if (t.completedAt) items.push({ at: t.completedAt, kind: 'TRAINING_COMPLETED', label: 'Formation terminée', detail: t.score === null ? undefined : `Score ${t.score}/100` });
    }
    const outcomes = await this.employeeInterventions(organizationId, employeeId);
    for (const o of outcomes) {
      if (o.outcome && o.outcome.significance === 'SIGNIFICANT' && o.outcome.riskReduction !== null) {
        items.push({ at: o.outcome.measuredAt, kind: 'OUTCOME', label: `Risque mesuré après intervention : ${o.outcome.beforeScore} → ${o.outcome.afterScore}`, detail: `${o.outcome.riskReduction >= 0 ? '−' : '+'}${Math.abs(o.outcome.riskReduction)} points` });
      }
    }
    return items.sort((a, b) => b.at.getTime() - a.at.getTime()).slice(0, 40);
  }

  private async employeeInterventions(organizationId: string, employeeId: string) {
    const rows = await this.database.client
      .select({ intervention: riskInterventions, outcome: riskInterventionOutcomes })
      .from(riskInterventions)
      .leftJoin(riskInterventionOutcomes, and(eq(riskInterventionOutcomes.interventionId, riskInterventions.id), eq(riskInterventionOutcomes.calculationVersion, MODEL)))
      .where(and(eq(riskInterventions.organizationId, organizationId), eq(riskInterventions.employeeId, employeeId)))
      .orderBy(desc(riskInterventions.startedAt))
      .limit(20);
    return rows.map((r) => ({ id: r.intervention.id, type: r.intervention.type, status: r.intervention.status, startedAt: r.intervention.startedAt, completedAt: r.intervention.completedAt, outcome: r.outcome }));
  }

  // ---- groups / interventions / misc --------------------------------------------------------------------

  async listGroups(organizationId: string) {
    const latest = await this.latestAggregate(organizationId, null);
    return latest ? this.groupRows(organizationId, latest.calculatedOn) : [];
  }

  async getGroup(organizationId: string, groupId: string, period: RiskPeriodKey, canSeeIndividuals: boolean) {
    const group = await this.assertGroup(organizationId, groupId);
    const overview = await this.getOverview(organizationId, { period, groupId, canSeeIndividuals });
    return { group, ...overview };
  }

  async interventionSummary(organizationId: string, days: number) {
    const since = new Date(Date.now() - days * DAY_MS);
    const rows = await this.database.client
      .select({ significance: riskInterventionOutcomes.significance, reduction: riskInterventionOutcomes.riskReduction })
      .from(riskInterventionOutcomes)
      .where(and(eq(riskInterventionOutcomes.organizationId, organizationId), eq(riskInterventionOutcomes.calculationVersion, MODEL), gte(riskInterventionOutcomes.measuredAt, since)));
    const significant = rows.filter((r) => r.significance === 'SIGNIFICANT' && r.reduction !== null);
    return {
      total: rows.length,
      measured: significant.length,
      insufficientData: rows.length - significant.length,
      improved: significant.filter((r) => (r.reduction ?? 0) > 0).length,
      averageReduction: significant.length ? Math.round(significant.reduce((a, r) => a + (r.reduction ?? 0), 0) / significant.length) : null,
    };
  }

  async listInterventions(organizationId: string, canSeeIndividuals: boolean) {
    const summary = await this.interventionSummary(organizationId, 365);
    if (!canSeeIndividuals) return { summary, items: null };
    const rows = await this.database.client
      .select({ i: riskInterventions, o: riskInterventionOutcomes, firstName: employees.firstName, lastName: employees.lastName })
      .from(riskInterventions)
      .innerJoin(employees, and(eq(employees.id, riskInterventions.employeeId), eq(employees.organizationId, organizationId)))
      .leftJoin(riskInterventionOutcomes, and(eq(riskInterventionOutcomes.interventionId, riskInterventions.id), eq(riskInterventionOutcomes.calculationVersion, MODEL)))
      .where(and(eq(riskInterventions.organizationId, organizationId), isNull(employees.deletedAt)))
      .orderBy(desc(riskInterventions.startedAt))
      .limit(50);
    return { summary, items: rows.map((r) => ({ id: r.i.id, employeeId: r.i.employeeId, employee: `${r.firstName} ${r.lastName}`.trim(), type: r.i.type, status: r.i.status, startedAt: r.i.startedAt, completedAt: r.i.completedAt, outcome: r.o })) };
  }

  async model(organizationId: string) {
    return { ...explainModel(modelWithMinGroupSize(CURRENT_MODEL, await this.privacy.minGroupSize(organizationId))), insights: explainInsights() };
  }

  async lastRuns(organizationId: string) {
    return this.database.client.select().from(riskCalculationRuns).where(eq(riskCalculationRuns.organizationId, organizationId)).orderBy(desc(riskCalculationRuns.startedAt)).limit(10);
  }
}
