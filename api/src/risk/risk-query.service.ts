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
  type DimensionScores,
  type EmployeeRiskResult,
  type RecentFeatures,
  type RiskFactor,
} from './engine';
import { RiskRecommendationService } from './risk-recommendation.service';
import { buildGroupsHistory } from './group-history';
import { groupCampaignMarkers, groupInterventionMarkers, withoutHiddenBehaviors } from './group-scope';
import { BAND_LABELS, BEHAVIORS, BEHAVIOR_ACTIONS, BEHAVIOR_KEYS, bandOf, behaviorToWorkOn, behaviorsFromDimensions, describeObservations, maturityOf, type BehaviorKey } from './engine/behaviors';
import { ORGANIZATION_ID, countIsRevealing, evaluateSuppression, type SuppressionVerdict } from './privacy-guard';
import { SUPPORT_LABELS, buildBehaviorCards, buildCoverageBlock, buildMaturityBlock, reliabilityOf, supportNeedOf, type Evolution } from './risk-presentation';

export const RISK_PERIODS = { '30d': 30, '90d': 90, '180d': 180, '1y': 365 } as const;
export type RiskPeriodKey = keyof typeof RISK_PERIODS;

const DAY_MS = 86_400_000;
const CACHE_TTL_SECONDS = 300;
const MODEL = CURRENT_MODEL.version;

export type PrivacyEntry = { measured: number; verdict: SuppressionVerdict; measuredBy: Record<BehaviorKey, number>; lastExposureDays: number | null };
export type PrivacyContext = { day: string | null; minGroupSize: number; org: PrivacyEntry; groups: Record<string, PrivacyEntry> };
const zeroBehaviors = (): Record<BehaviorKey, number> => ({ recognize: 0, credentials: 0, report: 0, learn: 0 });
const TREND_TO_EVOLUTION: Record<string, Evolution> = { IMPROVING: 'IMPROVING', STABLE: 'STEADY', DETERIORATING: 'DECLINING', INSUFFICIENT_DATA: 'INSUFFICIENT_DATA' };
const SUPPRESSED_TEXT = {
  TOO_FEW: (min: number) => `Données insuffisantes pour établir une mesure fiable : moins de ${min} personnes mesurées. Rien n’est affiché pour ne pas désigner quelqu’un.`,
  COMPLEMENT: () => 'Ce groupe n’est pas affiché : avec les autres chiffres visibles, il permettrait de retrouver les résultats d’un petit nombre de personnes.',
};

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
  /** A behaviour to work on (« recognize », « credentials », « report », « learn »): the people for whom it reads « À renforcer ». */
  behavior?: string;
  /** A need of support (PRIORITY, ADVISED, FOLLOW, ON_TRACK, NOT_MEASURED). */
  support?: string;
  /** « LOW »: the people who ARE measured but whose reading is still fragile (the model's own low-confidence cut-off). Never a verdict about the person. */
  reliability?: 'LOW';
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

  // ---- confidentiality (decided here, on the server, from the people actually measured) ------------------------

  /**
   * Who is measured, where, and which aggregates may be shown: the organisation, then each group, through the rules of privacy-guard.ts (too few people, deduction
   * by difference). Cached with the overview (cleared with it when the threshold changes or scores are recalculated).
   */
  async privacyContext(organizationId: string): Promise<PrivacyContext> {
    const key = `risk:organization:${organizationId}:privacy-v1`;
    const cached = await this.cache.get<PrivacyContext>(key);
    if (cached) return cached;
    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    const day = await this.latestEmployeeDay(organizationId);
    if (!day) return { day, minGroupSize, org: { measured: 0, verdict: { suppressed: true, reason: 'TOO_FEW' }, measuredBy: zeroBehaviors(), lastExposureDays: null }, groups: {} };

    const rows = await this.database.client
      .select({ employeeId: riskSnapshots.employeeId, score: riskSnapshots.score, dimensions: riskSnapshots.dimensions, lastExposureAt: riskSnapshots.lastExposureAt })
      .from(riskSnapshots)
      .innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)))
      .where(and(eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL), eq(riskSnapshots.calculatedOn, day), isNotNull(riskSnapshots.score)));
    const memberships = await this.database.client
      .select({ employeeId: employeeGroups.employeeId, groupId: employeeGroups.groupId })
      .from(employeeGroups)
      .innerJoin(groups, and(eq(groups.id, employeeGroups.groupId), eq(groups.organizationId, organizationId)));

    const byEmployee = new Map(rows.map((r) => [r.employeeId, r]));
    const orgMembers = new Set(byEmployee.keys());
    const groupMembers = new Map<string, Set<string>>();
    for (const m of memberships) {
      if (!byEmployee.has(m.employeeId)) continue;
      const set = groupMembers.get(m.groupId) ?? new Set<string>();
      set.add(m.employeeId);
      groupMembers.set(m.groupId, set);
    }
    // A group with nobody measured is still a group: it is decided (and hidden) like any other.
    const allGroups = await this.database.client.select({ id: groups.id }).from(groups).where(eq(groups.organizationId, organizationId));
    for (const g of allGroups) if (!groupMembers.has(g.id)) groupMembers.set(g.id, new Set());

    const verdicts = evaluateSuppression({ id: ORGANIZATION_ID, members: orgMembers }, [...groupMembers].map(([id, members]) => ({ id, members })), minGroupSize);
    const describe = (ids: Iterable<string>) => {
      const measuredBy = zeroBehaviors();
      let last: Date | null = null;
      for (const id of ids) {
        const row = byEmployee.get(id)!;
        const dims = row.dimensions as DimensionScores;
        if (dims.phishing != null) measuredBy.recognize += 1;
        if (dims.credential != null) measuredBy.credentials += 1;
        if (dims.reporting != null) measuredBy.report += 1;
        if (dims.trainingEngagement != null || dims.improvement != null) measuredBy.learn += 1;
        if (row.lastExposureAt && (!last || row.lastExposureAt > last)) last = row.lastExposureAt;
      }
      return { measuredBy, lastExposureDays: last ? Math.max(0, Math.floor((Date.now() - last.getTime()) / DAY_MS)) : null };
    };
    const context: PrivacyContext = {
      day,
      minGroupSize,
      org: { measured: orgMembers.size, verdict: verdicts.get(ORGANIZATION_ID)!, ...describe(orgMembers) },
      groups: Object.fromEntries([...groupMembers].map(([id, members]) => [id, { measured: members.size, verdict: verdicts.get(id)!, ...describe(members) }])),
    };
    await this.cache.set(key, context, CACHE_TTL_SECONDS);
    return context;
  }

  // ---- overview -----------------------------------------------------------------------------------------

  /** One aggregated payload for the whole dashboard. Cached in full — the confidentiality rules are applied when it is built, so every reader gets the same protected figures. */
  async getOverview(organizationId: string, options: { period: RiskPeriodKey; groupId?: string | null; canSeeIndividuals: boolean }): Promise<OverviewPayload> {
    const groupId = options.groupId ?? null;
    if (groupId) await this.assertGroup(organizationId, groupId);
    const key = `risk:organization:${organizationId}:overview-v2:${options.period}:${groupId ?? 'all'}`;
    const cached = await this.cache.get<OverviewPayload>(key);
    const payload: OverviewPayload = cached ?? (await this.buildOverview(organizationId, options.period, groupId));
    if (!cached) await this.cache.set(key, payload, CACHE_TTL_SECONDS);
    // `individualAccess` only tells the screen whether to offer the way to the people list: no individual figure is part of this payload, for anybody.
    return { ...payload, individualAccess: options.canSeeIndividuals };
  }

  private async buildOverview(organizationId: string, period: RiskPeriodKey, groupId: string | null): Promise<OverviewPayload> {
    const days = RISK_PERIODS[period];
    const latest = await this.latestAggregate(organizationId, groupId);
    const model = { version: MODEL, name: 'Modèle HRM v1' };
    const privacy = await this.privacyContext(organizationId);
    const min = privacy.minGroupSize;
    const scope = groupId ? 'GROUP' : 'ORGANIZATION';
    const entry = groupId ? privacy.groups[groupId] : privacy.org;
    const verdict: SuppressionVerdict = entry?.verdict ?? { suppressed: true, reason: 'TOO_FEW' };
    const base = { schema: 2, period, scope, model, minGroupSize: min, individualAccess: false };
    const nothing = { hero: null, maturity: null, behaviors: null, kpis: null, series: [], markers: [], distribution: null, dimensions: null, topRiskDrivers: [], positiveSignals: [], recommendations: [], priorityActions: [], groups: [], interventions: null };

    if (!latest) {
      return { ...base, ...nothing, state: 'NO_DATA', suppressed: false, suppressedReason: null, coverage: buildCoverageBlock({ total: 0, measured: 0, measuredBy: zeroBehaviors(), minGroupSize: min, confidence: 0, daysSinceLastExposure: null }), executiveSummary: buildExecutiveSummary({ current: aggregateFromRow(this.emptyRow(organizationId)), change: null }), calculatedAt: null };
    }

    const agg = aggregateFromRow(latest);
    // Below the threshold — or deducible by difference from what else is shown — NOTHING collective leaves here: not a score, a curve, a count of people per level.
    if (verdict.suppressed) {
      return {
        ...base, ...nothing,
        state: 'SUPPRESSED',
        suppressed: true,
        suppressedReason: verdict.reason,
        calculatedAt: latest.calculatedAt,
        calculatedOn: latest.calculatedOn,
        coverage: buildCoverageBlock({ total: agg.totalEmployees, measured: entry?.measured ?? 0, measuredBy: entry?.measuredBy ?? zeroBehaviors(), minGroupSize: min, confidence: 0, daysSinceLastExposure: null }),
        executiveSummary: verdict.reason === 'COMPLEMENT' ? SUPPRESSED_TEXT.COMPLEMENT() : SUPPRESSED_TEXT.TOO_FEW(min),
      };
    }

    const from = shiftDay(latest.calculatedOn, -days);
    const seriesRows = await this.database.client
      .select({ date: riskAggregateSnapshots.calculatedOn, score: riskAggregateSnapshots.score, confidence: riskAggregateSnapshots.confidence, measured: riskAggregateSnapshots.measuredCount })
      .from(riskAggregateSnapshots)
      .where(and(this.aggScope(organizationId, groupId), gte(riskAggregateSnapshots.calculatedOn, from), isNotNull(riskAggregateSnapshots.score)))
      .orderBy(asc(riskAggregateSnapshots.calculatedOn));
    // A past day measured on fewer people than the threshold is not shown either (the curve would be those people).
    const series = seriesRows.filter((p) => p.measured >= min).map((p) => ({ date: p.date, score: p.score, maturity: maturityOf(p.score), confidence: p.confidence }));

    const [previousRow] = await this.database.client
      .select()
      .from(riskAggregateSnapshots)
      .where(and(this.aggScope(organizationId, groupId), lte(riskAggregateSnapshots.calculatedOn, from)))
      .orderBy(desc(riskAggregateSnapshots.calculatedOn))
      .limit(1);
    const previous = previousRow && !previousRow.suppressed && previousRow.measuredCount >= min ? previousRow : null;
    const prev = previous ? aggregateFromRow(previous) : null;
    const minConfidence = CURRENT_MODEL.trend.minConfidence;
    const delta = (a: number | null | undefined, b: number | null | undefined) => (a !== null && a !== undefined && b !== null && b !== undefined ? Math.round(a - b) : null);

    const lastExposureDays = entry?.lastExposureDays ?? null;
    const measuredBy = entry?.measuredBy ?? zeroBehaviors();
    // A recommendation that quotes a behaviour is that behaviour's figure in a sentence: hidden with it when too few people are measured on it.
    const recs = withoutHiddenBehaviors((await this.recommendations.listOpen(organizationId, groupId, 8)).filter((r) => r.ruleCode !== 'EXPAND_MEASUREMENT'), measuredBy, min);
    const interventions = groupId ? null : await this.interventionSummary(organizationId, days);

    const maturity = buildMaturityBlock({ riskIndex: agg.score, previousRiskIndex: prev?.score ?? null, confidence: agg.confidence, previousConfidence: prev?.confidence ?? null, dataState: agg.dataState });
    const behaviors = buildBehaviorCards({
      dimensions: agg.dimensions,
      previousDimensions: prev?.dimensions ?? null,
      previousReliable: Boolean(prev && prev.confidence >= minConfidence),
      currentReliable: agg.confidence >= minConfidence,
      rates: agg.rates,
      total: agg.totalEmployees,
      measuredBy,
      minGroupSize: min,
    });
    const drivers = (list: Array<{ type: string; employeesAffected: number }>) => list.filter((d) => !countIsRevealing(d.employeesAffected, agg.measuredEmployees, min));
    // A level held by fewer people than the threshold is not counted: « 1 personne au niveau très élevé » is one person.
    const levelCounts = Object.fromEntries(Object.entries(agg.distribution).map(([level, n]) => [level, level === 'unmeasured' || n === 0 || n >= min ? n : null]));
    const levelPercent = Object.fromEntries(Object.entries(agg.distributionPercent).map(([level, n]) => [level, (agg.distribution as Record<string, number>)[level] === 0 || (agg.distribution as Record<string, number>)[level] >= min ? n : null]));

    return {
      ...base,
      state: agg.dataState,
      suppressed: false,
      suppressedReason: null,
      calculatedAt: latest.calculatedAt,
      calculatedOn: latest.calculatedOn,
      // The headline, from the maturity (100 − risk index). The risk index stays available in `hero` for the detail views, the exports and the assistant.
      maturity,
      behaviors,
      coverage: buildCoverageBlock({ total: agg.totalEmployees, measured: agg.measuredEmployees, measuredBy, minGroupSize: min, confidence: agg.confidence, daysSinceLastExposure: lastExposureDays }),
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
      series,
      markers: await this.markers(organizationId, from, min, groupId),
      distribution: { counts: levelCounts, percent: levelPercent },
      dimensions: DIMENSION_KEYS.map((k) => ({ key: k, label: DIMENSION_LABELS[k], value: agg.dimensions[k], configDependent: k === 'credential' && creditsCredentialAtPrior(agg.dimensions) })),
      topRiskDrivers: drivers(agg.topRiskDrivers).map((d) => ({ ...d, label: factorLabel(d.type) })),
      positiveSignals: drivers(agg.positiveDrivers).map((d) => ({ ...d, label: factorLabel(d.type) })),
      recommendations: recs.map(recView),
      priorityActions: recs.slice(0, 3).map(recView),
      groups: groupId ? [] : await this.groupRows(organizationId, latest.calculatedOn, privacy),
      executiveSummary: buildExecutiveSummary({ current: agg, change: maturity && maturity.change !== null ? { points: maturity.change, days } : null }),
      interventions: interventions && interventions.measured >= min ? interventions : interventions ? { ...interventions, improved: null, averageReduction: null } : null,
    };
  }

  private emptyRow(organizationId: string): AggRow {
    return { id: '', organizationId, groupId: null, calculatedOn: dayString(new Date()), calculationVersion: MODEL, score: null, riskLevel: null, confidence: 0, dataState: 'NO_DATA', trend: 'INSUFFICIENT_DATA', change30d: null, change90d: null, userCount: 0, measuredCount: 0, coveragePercent: 0, suppressed: false, distribution: {}, dimensions: {}, topRiskDrivers: [], positiveDrivers: [], rates: {}, calculatedAt: new Date() };
  }

  /**
   * The events drawn under the curve. For the organisation: every completed campaign and every measured intervention. For a group: only what happened to the group
   * (a campaign it received, interventions of its members), and only when enough members stand behind it — see group-scope.ts.
   */
  private async markers(organizationId: string, fromDay: string, min: number, groupId: string | null = null) {
    const from = new Date(`${fromDay}T00:00:00Z`);
    const [done, days] = groupId ? await this.groupMarkerRows(organizationId, from, { groupId, min }) : await Promise.all([
      this.database.client.select({ name: campaigns.name, at: campaigns.completedAt }).from(campaigns).where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED'), gte(campaigns.completedAt, from))).orderBy(desc(campaigns.completedAt)).limit(20),
      this.outcomeDays(organizationId, from),
    ]);
    // A day's average reduction behind fewer people than the threshold is their own result: hidden on the organisation's curve exactly as on a group's
    // (it used to be shown there for any reader with risk.view, « 1 intervention mesurée, −12 pts » — audit of 2026-12-10).
    const shownDays = groupInterventionMarkers(days, min);
    return [
      ...done.filter((c) => c.at).map((c) => ({ date: dayString(c.at!), type: 'CAMPAIGN' as const, label: c.name })),
      ...shownDays.map((e) => ({ date: e.date, type: 'INTERVENTION' as const, label: `${e.people} intervention(s) mesurée(s), ${e.totalReduction >= 0 ? '−' : '+'}${Math.abs(Math.round(e.totalReduction / e.people))} pts en moyenne` })),
    ];
  }

  /**
   * The measured interventions of the period, one line per day (people, total reduction) — of the whole organisation, or of the members of one group. Counted
   * in SQL over EVERY outcome of the period: the rows used to be read with an unordered `limit` (50, or 200 for a group), so past that many the curve showed an
   * arbitrary subset of days with averages over part of them (audit of 2026-12-10). People removed from the organisation are left out, as in every list.
   */
  private async outcomeDays(organizationId: string, from: Date, groupId: string | null = null) {
    const day = sql<string>`to_char(${riskInterventionOutcomes.measuredAt}, 'YYYY-MM-DD')`;
    const query = this.database.client
      .select({ date: day, people: sql<number>`count(*)::int`, totalReduction: sql<number>`coalesce(sum(${riskInterventionOutcomes.riskReduction}), 0)::int` })
      .from(riskInterventionOutcomes)
      .innerJoin(employees, and(eq(employees.id, riskInterventionOutcomes.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)));
    const conditions = [eq(riskInterventionOutcomes.organizationId, organizationId), eq(riskInterventionOutcomes.calculationVersion, MODEL), eq(riskInterventionOutcomes.significance, 'SIGNIFICANT'), gte(riskInterventionOutcomes.measuredAt, from)];
    const rows = groupId
      ? await query.innerJoin(employeeGroups, and(eq(employeeGroups.employeeId, riskInterventionOutcomes.employeeId), eq(employeeGroups.groupId, groupId))).where(and(...conditions)).groupBy(day).orderBy(day)
      : await query.where(and(...conditions)).groupBy(day).orderBy(day);
    return rows.map((r) => ({ date: r.date, people: Number(r.people), totalReduction: Number(r.totalReduction) }));
  }

  /** The campaigns a group received (with how many of its members did) and the measured interventions of its members. */
  private async groupMarkerRows(organizationId: string, from: Date, group: { groupId: string; min: number }) {
    const members = and(eq(employeeGroups.groupId, group.groupId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt));
    const [received, days] = await Promise.all([
      this.database.client
        .select({ name: campaigns.name, at: campaigns.completedAt, members: sql<number>`count(distinct ${campaignRecipients.employeeId})::int` })
        .from(campaigns)
        .innerJoin(campaignRecipients, eq(campaignRecipients.campaignId, campaigns.id))
        .innerJoin(employeeGroups, eq(employeeGroups.employeeId, campaignRecipients.employeeId))
        .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
        .where(and(eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED'), gte(campaigns.completedAt, from), members))
        .groupBy(campaigns.id, campaigns.name, campaigns.completedAt)
        .orderBy(desc(campaigns.completedAt))
        .limit(20),
      this.outcomeDays(organizationId, from, group.groupId),
    ]);
    const done = groupCampaignMarkers(received, group.min).map((c) => ({ name: c.name, at: c.at as Date | null }));
    return [done, days] as const;
  }

  private async groupRows(organizationId: string, day: string, privacy?: PrivacyContext) {
    const context = privacy ?? (await this.privacyContext(organizationId));
    const rows = await this.database.client
      .select({ row: riskAggregateSnapshots, name: groups.name })
      .from(riskAggregateSnapshots)
      .innerJoin(groups, eq(groups.id, riskAggregateSnapshots.groupId))
      .where(and(eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, MODEL), eq(riskAggregateSnapshots.calculatedOn, day), isNotNull(riskAggregateSnapshots.groupId), eq(groups.organizationId, organizationId)));
    return rows
      .map(({ row, name }) => {
        const rates = row.rates as AggregateRiskResult['rates'];
        const entry = context.groups[row.groupId!];
        // Hidden for everybody — whatever their permissions — when too few people are measured or when it could be rebuilt by difference with other figures shown.
        const verdict: SuppressionVerdict = entry?.verdict ?? { suppressed: true, reason: 'TOO_FEW' };
        const hidden = verdict.suppressed || row.suppressed || row.measuredCount < context.minGroupSize;
        const maturity = hidden ? null : maturityOf(row.score);
        const workOn = hidden ? null : behaviorToWorkOn(row.dimensions as DimensionScores);
        return {
          groupId: row.groupId,
          name,
          users: row.userCount,
          measured: hidden ? null : row.measuredCount,
          suppressed: hidden,
          suppressedReason: hidden ? (verdict.suppressed ? verdict.reason : 'TOO_FEW') : null,
          maturity,
          band: bandOf(maturity),
          // Risk index (internal): kept for the readers that still use it (dashboard « teams », exports).
          score: hidden ? null : row.score,
          riskLevel: hidden ? null : row.riskLevel,
          trend: hidden ? 'INSUFFICIENT_DATA' : row.trend,
          evolution: hidden ? 'INSUFFICIENT_DATA' : TREND_TO_EVOLUTION[row.trend] ?? 'INSUFFICIENT_DATA',
          confidence: hidden ? null : row.confidence,
          clickRate: hidden || rates.clickRate90 === null || rates.clickRate90 === undefined ? null : Math.round(rates.clickRate90 * 100),
          reportingRate: hidden || rates.reportRate90 === null || rates.reportRate90 === undefined ? null : Math.round(rates.reportRate90 * 100),
          coverage: hidden ? null : row.coveragePercent,
          workOn: workOn ? { key: workOn.key, label: workOn.label, band: workOn.band } : null,
        };
      })
      // Where to act first (lowest maturity), never a ranking of people; hidden groups last.
      .sort((a, b) => (a.maturity ?? 1000) - (b.maturity ?? 1000) || a.name.localeCompare(b.name, 'fr'));
  }

  // ---- employees ----------------------------------------------------------------------------------------

  /** One person of the list: the model's readings, then what a supporter needs — how urgent, which behaviour to work on, and the way to act. Facts and needs, never a verdict. */
  private employeeListItem(snap: SnapRow, name: string, email: string | undefined) {
    const factors = (snap.factors as RiskFactor[]).filter((f) => f.direction === 'RISK_INCREASING');
    const dimensions = snap.dimensions as DimensionScores;
    const need = supportNeedOf(snap.priority, snap.score);
    const workOn = behaviorToWorkOn(dimensions);
    return {
      employeeId: snap.employeeId,
      name,
      email,
      score: snap.score,
      riskLevel: snap.riskLevel,
      riskLevelLabel: snap.riskLevel ? RISK_LEVEL_LABELS[snap.riskLevel] : null,
      maturity: maturityOf(snap.score),
      confidence: snap.confidence,
      /** How far THIS reading can be trusted, from the model's own cut-offs (the web never re-derives them). */
      reliability: reliabilityOf(snap.confidence, snap.dataState).level,
      dataState: snap.dataState,
      trend: snap.trend,
      evolution: TREND_TO_EVOLUTION[snap.trend] ?? 'INSUFFICIENT_DATA',
      trendChange: snap.trendChange,
      trendWindowDays: snap.trendWindowDays,
      momentum: snap.momentum,
      priority: snap.priority,
      support: { need, label: SUPPORT_LABELS[need] },
      workOn: workOn ? { key: workOn.key, label: workOn.label, band: workOn.band } : null,
      action: workOn && workOn.band !== 'SOLID' ? BEHAVIOR_ACTIONS[workOn.key] : null,
      topFactor: factors[0] ? { type: factors[0].type, label: factorLabel(factors[0].type) } : null,
      lastAssessmentAt: snap.lastExposureAt,
      nextAction: snap.nextAction,
    };
  }

  /** SQL: the people for whom this behaviour reads « À renforcer » (maturity below 50) — the same reading as the cards, over the same dimensions and weights. */
  private behaviorToReinforce(key: BehaviorKey): SQL {
    const dim = (k: string) => sql`(${riskSnapshots.dimensions} ->> ${k})::numeric`;
    if (key === 'recognize') return sql`${dim('phishing')} > 50`;
    if (key === 'credentials') return sql`${dim('credential')} > 50`;
    if (key === 'report') return sql`${dim('reporting')} > 50`;
    const w = CURRENT_MODEL.dimensionWeights;
    // Rounded before the comparison, exactly as behaviorMastery() does for the profile and the cards: 49.67 reads « 50 — À pratiquer » there, so it must not be
    // listed under « À renforcer » here (it was, before the audit of 2026-12-10).
    return sql`round((coalesce((100 - ${dim('trainingEngagement')}) * ${w.trainingEngagement}, 0) + coalesce((100 - ${dim('improvement')}) * ${w.improvement}, 0)) / nullif((case when ${dim('trainingEngagement')} is null then 0 else ${w.trainingEngagement} end) + (case when ${dim('improvement')} is null then 0 else ${w.improvement} end), 0)) < 50`;
  }

  private supportCondition(need: string): SQL | null {
    const measured = sql`${riskSnapshots.score} is not null`;
    switch (need) {
      case 'PRIORITY': return sql`${measured} and ${riskSnapshots.priority} >= 60`;
      case 'ADVISED': return sql`${measured} and ${riskSnapshots.priority} >= 40 and ${riskSnapshots.priority} < 60`;
      case 'FOLLOW': return sql`${measured} and ${riskSnapshots.priority} >= 22 and ${riskSnapshots.priority} < 40`;
      case 'ON_TRACK': return sql`${measured} and ${riskSnapshots.priority} < 22`;
      case 'NOT_MEASURED': return sql`${riskSnapshots.score} is null`;
      default: return null;
    }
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
    if (filters.behavior && (BEHAVIOR_KEYS as readonly string[]).includes(filters.behavior)) conditions.push(this.behaviorToReinforce(filters.behavior as BehaviorKey));
    const supportCondition = filters.support ? this.supportCondition(filters.support) : null;
    if (supportCondition) conditions.push(supportCondition);
    if (filters.reliability === 'LOW') conditions.push(sql`${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow}`);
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
    // The shape of the whole population (not of the current search): how many people are in each need of support, for the filters at the top of the page.
    const scope: SQL[] = [eq(riskSnapshots.organizationId, organizationId), eq(riskSnapshots.calculationVersion, MODEL), eq(riskSnapshots.calculatedOn, day), isNull(employees.deletedAt)];
    if (filters.scopedIds) scope.push(filters.scopedIds.length ? inArray(riskSnapshots.employeeId, filters.scopedIds) : sql`false`);
    const [counts] = await this.database.client
      .select({
        total: count(),
        priority: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.priority} >= 60)`,
        advised: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.priority} >= 40 and ${riskSnapshots.priority} < 60)`,
        follow: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.priority} >= 22 and ${riskSnapshots.priority} < 40)`,
        onTrack: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.priority} < 22)`,
        notMeasured: sql<number>`count(*) filter (where ${riskSnapshots.score} is null)`,
        // How the measured people read: moving the right way, steady, or not comparable yet — and how many readings are still fragile (low confidence), in total and per need.
        improving: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.trend} = 'IMPROVING')`,
        steady: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.trend} = 'STABLE')`,
        declining: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.trend} = 'DETERIORATING')`,
        notComparable: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.trend} = 'INSUFFICIENT_DATA')`,
        fragile: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow})`,
        fragilePriority: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow} and ${riskSnapshots.priority} >= 60)`,
        fragileAdvised: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow} and ${riskSnapshots.priority} >= 40 and ${riskSnapshots.priority} < 60)`,
        fragileFollow: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow} and ${riskSnapshots.priority} >= 22 and ${riskSnapshots.priority} < 40)`,
        fragileOnTrack: sql<number>`count(*) filter (where ${riskSnapshots.score} is not null and ${riskSnapshots.confidence} < ${CURRENT_MODEL.confidence.lowBelow} and ${riskSnapshots.priority} < 22)`,
      })
      .from(riskSnapshots)
      .innerJoin(employees, and(eq(employees.id, riskSnapshots.employeeId), eq(employees.organizationId, organizationId)))
      .where(and(...scope));
    const summary = { total: Number(counts?.total ?? 0), PRIORITY: Number(counts?.priority ?? 0), ADVISED: Number(counts?.advised ?? 0), FOLLOW: Number(counts?.follow ?? 0), ON_TRACK: Number(counts?.onTrack ?? 0), NOT_MEASURED: Number(counts?.notMeasured ?? 0),
      /** Among the people who ARE measured: how they move, and how many readings are still fragile (overall and inside each need of support). */
      evolution: { IMPROVING: Number(counts?.improving ?? 0), STEADY: Number(counts?.steady ?? 0), DECLINING: Number(counts?.declining ?? 0), INSUFFICIENT_DATA: Number(counts?.notComparable ?? 0) },
      fragile: { total: Number(counts?.fragile ?? 0), PRIORITY: Number(counts?.fragilePriority ?? 0), ADVISED: Number(counts?.fragileAdvised ?? 0), FOLLOW: Number(counts?.fragileFollow ?? 0), ON_TRACK: Number(counts?.fragileOnTrack ?? 0) } };
    return { items: rows.map((r) => this.employeeListItem(r.snap, `${r.firstName} ${r.lastName}`.trim(), r.email)), total: Number(totals[0]?.value ?? 0), page, limit, calculatedOn: day, summary };
  }

  async getEmployee(organizationId: string, employeeId: string, scopedIds: string[] | null = null) {
    // Checked before the per-employee cache below, so a cached profile can never be served out of scope.
    if (scopedIds !== null && !scopedIds.includes(employeeId)) throw new NotFoundException('Employé introuvable.');
    const [employee] = await this.database.client
      .select({ id: employees.id, firstName: employees.firstName, lastName: employees.lastName, email: employees.email, deletedAt: employees.deletedAt })
      .from(employees)
      .where(and(eq(employees.id, employeeId), eq(employees.organizationId, organizationId)));
    if (!employee || employee.deletedAt) throw new NotFoundException('Employé introuvable.');

    const key = `risk:employee:${organizationId}:v4:${employeeId}`;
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
      const empty = { ...base, state: 'NO_DATA', current: null, history: [], behaviors: null, observations: [], support: null, workOn: null, suggestedActions: [], riskDrivers: [], positiveSignals: [], recommendations: [], combinations: [], movements: [], timeline: await this.timeline(organizationId, employeeId), interventions: [] };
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
        maturity: maturityOf(result.score),
        evolution: TREND_TO_EVOLUTION[result.trend] ?? 'INSUFFICIENT_DATA',
        riskLevel: result.riskLevel,
        riskLevelLabel: result.riskLevel ? RISK_LEVEL_LABELS[result.riskLevel] : null,
        confidence: result.confidence,
        reliability: reliabilityOf(result.confidence, result.dataState).level,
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
      history: [...history].reverse().filter((h) => h.score !== null).map((h) => ({ date: h.calculatedOn, score: h.score, maturity: maturityOf(h.score), confidence: h.confidence })),
      support: { need: supportNeedOf(result.priority, result.score), label: SUPPORT_LABELS[supportNeedOf(result.priority, result.score)] },
      // The four behaviours, as the dashboard shows them (same bands), with what was observed — counts, never a judgement. A behaviour not measured is not a weak one.
      behaviors: behaviorsFromDimensions(result.dimensions).map((b) => ({ ...b, definition: BEHAVIORS[b.key].definition, bandLabel: BAND_LABELS[b.band], finding: this.behaviorFinding(b.key, result.features, b.band), configDependent: b.key === 'credentials' && creditsCredentialAtPrior(result.dimensions) })),
      observations: describeObservations(result.features),
      workOn: this.workOn(result),
      suggestedActions: this.suggestedActions(result, employeeId),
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

  /** The behaviour to start with for this person, or null when nothing is measured / everything is solid. */
  private workOn(result: EmployeeRiskResult) {
    const behavior = behaviorToWorkOn(result.dimensions);
    return behavior && behavior.band !== 'SOLID' ? { key: behavior.key, label: behavior.label, band: behavior.band } : null;
  }

  /** What the person in charge can do next, through the screens that already exist (assign a course, a new simulation, a programme). Nothing is sent from here. */
  private suggestedActions(result: EmployeeRiskResult, employeeId: string) {
    const actions: Array<{ code: string; label: string; href: string | null }> = [];
    const need = supportNeedOf(result.priority, result.score);
    const work = this.workOn(result);
    if (result.score !== null && need !== 'ON_TRACK') actions.push({ code: 'ASSIGN_TRAINING', label: 'Proposer une formation', href: null });
    if (work && work.key !== 'learn') actions.push({ code: 'NEW_SIMULATION', label: 'Prévoir une nouvelle simulation', href: '/campaigns?create=1' });
    if (work) actions.push({ code: 'PROGRAM', label: 'Inclure dans un programme de formation', href: `/programs?create=1&preset=${work.key}&employee=${employeeId}` });
    if (result.score === null) actions.push({ code: 'NEW_SIMULATION', label: 'Inclure dans une prochaine simulation', href: '/campaigns?create=1' });
    return actions;
  }

  /** One factual sentence per behaviour, from the counts the model holds (90 days). */
  private behaviorFinding(key: BehaviorKey, f: RecentFeatures, band: string): string {
    if (band === 'NOT_MEASURED') return key === 'credentials' ? 'Aucune simulation avec fausse page de connexion reçue : rien à mesurer.' : key === 'learn' ? 'Aucune formation assignée ou terminée sur la période.' : 'Pas encore mesuré.';
    const n = f.exposures90;
    switch (key) {
      case 'recognize': return `Interaction avec le lien dans ${f.clicks90} simulation${f.clicks90 > 1 ? 's' : ''} sur ${n} (90 jours).`;
      case 'credentials': return f.credential90 === 0 ? `Aucune saisie sur une page de connexion simulée (${n} simulation${n > 1 ? 's' : ''}, 90 jours).` : `Saisie sur une page de connexion simulée dans ${f.credential90} simulation${f.credential90 > 1 ? 's' : ''} sur ${n} (90 jours).`;
      case 'report': return `${f.reported90} simulation${f.reported90 > 1 ? 's' : ''} signalée${f.reported90 > 1 ? 's' : ''} sur ${n} (90 jours).`;
      case 'learn': return f.trainingAssigned > 0 ? `${f.trainingCompleted} formation${f.trainingCompleted > 1 ? 's' : ''} terminée${f.trainingCompleted > 1 ? 's' : ''} sur ${f.trainingAssigned} assignée${f.trainingAssigned > 1 ? 's' : ''}.` : 'Aucune formation assignée.';
    }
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

  /**
   * The maturity of every group that may be shown today, over the chosen period (the window ends at the latest calculation, like the overview's). The rules of a curve
   * are in group-history.ts: a group hidden today is not listed, a day measured on too few people is not a point. Cached like the overview, cleared with it.
   */
  async getGroupsHistory(organizationId: string, period: RiskPeriodKey) {
    const key = `risk:organization:${organizationId}:groups-history-v1:${period}`;
    const cached = await this.cache.get<Awaited<ReturnType<RiskQueryService['buildGroupsHistory']>>>(key);
    if (cached) return cached;
    const payload = await this.buildGroupsHistory(organizationId, period);
    await this.cache.set(key, payload, CACHE_TTL_SECONDS);
    return payload;
  }

  private async buildGroupsHistory(organizationId: string, period: RiskPeriodKey) {
    const privacy = await this.privacyContext(organizationId);
    const min = privacy.minGroupSize;
    const latest = await this.latestAggregate(organizationId, null);
    const empty = { period, minGroupSize: min, from: null as string | null, to: null as string | null, groups: [] as ReturnType<typeof buildGroupsHistory> };
    if (!latest || privacy.org.verdict.suppressed) return empty;
    const visible = Object.entries(privacy.groups).filter(([, g]) => !g.verdict.suppressed).map(([id]) => id);
    if (visible.length === 0) return { ...empty, to: latest.calculatedOn };

    const from = shiftDay(latest.calculatedOn, -RISK_PERIODS[period]);
    const rows = await this.database.client
      .select({ groupId: riskAggregateSnapshots.groupId, date: riskAggregateSnapshots.calculatedOn, score: riskAggregateSnapshots.score, measured: riskAggregateSnapshots.measuredCount, suppressed: riskAggregateSnapshots.suppressed })
      .from(riskAggregateSnapshots)
      .where(and(eq(riskAggregateSnapshots.organizationId, organizationId), eq(riskAggregateSnapshots.calculationVersion, MODEL), inArray(riskAggregateSnapshots.groupId, visible), gte(riskAggregateSnapshots.calculatedOn, from), isNotNull(riskAggregateSnapshots.score)))
      .orderBy(asc(riskAggregateSnapshots.calculatedOn));
    const groups = buildGroupsHistory(rows.map((r) => ({ groupId: r.groupId!, date: r.date, score: r.score, measured: r.measured, suppressed: r.suppressed })), new Set(visible), min);
    return { period, minGroupSize: min, from, to: latest.calculatedOn, groups };
  }

  async getGroup(organizationId: string, groupId: string, period: RiskPeriodKey, canSeeIndividuals: boolean) {
    const group = await this.assertGroup(organizationId, groupId);
    const overview = await this.getOverview(organizationId, { period, groupId, canSeeIndividuals });
    return { group, ...overview };
  }

  /** What was observed after past interventions, over `days`. People removed from the organisation are left out, as in the interventions list itself
   * (they used to be counted here and not there — audit of 2026-12-10). */
  async interventionSummary(organizationId: string, days: number) {
    const since = new Date(Date.now() - days * DAY_MS);
    const rows = await this.database.client
      .select({ significance: riskInterventionOutcomes.significance, reduction: riskInterventionOutcomes.riskReduction })
      .from(riskInterventionOutcomes)
      .innerJoin(employees, and(eq(employees.id, riskInterventionOutcomes.employeeId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt)))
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

  async model(organizationId: string) {
    return { ...explainModel(modelWithMinGroupSize(CURRENT_MODEL, await this.privacy.minGroupSize(organizationId))), insights: explainInsights() };
  }

  async lastRuns(organizationId: string) {
    return this.database.client.select().from(riskCalculationRuns).where(eq(riskCalculationRuns.organizationId, organizationId)).orderBy(desc(riskCalculationRuns.startedAt)).limit(10);
  }
}
