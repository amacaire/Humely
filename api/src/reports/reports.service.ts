import { Injectable } from '@nestjs/common';
import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignRecipients, campaigns, campaignStatusEnum, groups, trainingAssignments, trainingModules } from '../db/schema';
import { THRESHOLDS } from './thresholds';
import { SAMPLE_POLICY } from './reliability';
import { previousRange, rollingPeriod, type ReportPeriodType } from './report-period';
import { safeTimeZone } from '../common/zoned-time';
import { isBelowThreshold } from '../common/privacy-settings';
import { ORGANIZATION_AUDIENCE, type ReportAudience } from './report-audience';
import { measuredAt, splitByMeasurement, type PendingCampaign } from './measurement';
import { observationDaysOf } from './campaign-report-timing';

type CampaignStatus = (typeof campaignStatusEnum.enumValues)[number];
const VALID_STATUSES = new Set<string>(campaignStatusEnum.enumValues);
import { CampaignAnalyticsService } from '../campaigns/campaign-analytics.service';
import { EmployeesService } from '../employees/employees.service';
import { OrganizationsService } from '../organizations/organizations.service';
import { PrivacySettingsService } from '../privacy/privacy-settings.service';
import { analyseOverview, REPORT_METHOD_VERSION, type ReportAnalysis } from './report-analysis';
import { forPublicAnalysis } from '../campaigns/public-report';
import type { PeopleStats, ReactionDetail, TimingStats } from '../campaigns/campaign-funnel';
import type { ScenarioFacts } from '../campaigns/campaign-analytics.service';
import { SCORE_MODEL_VERSION } from '../campaigns/awareness-score';

/** '180d' and '1y' share the Human Risk module's period keys, so the global « Rapports » page can drive every module with one period. */
export type ReportPeriod = '7d' | '30d' | '90d' | '180d' | '1y';
export const PERIOD_DAYS: Record<ReportPeriod, number> = { '7d': 7, '30d': 30, '90d': 90, '180d': 180, '1y': 365 };

export type ReportFilters = {
  period?: ReportPeriod;
  campaignIds?: string[];
  groupId?: string;
  status?: string;
};

import { decideComparison, kpi, type Comparison, type Kpi } from './comparison';

/** Explicit shared shape — not inferred from a single method's return type — because two methods
 * (org-wide getOverview, single-campaign getCampaignOverview) both produce it and `scope` must be
 * a real union ('organization' | 'campaign'), which an inferred type would collapse to whichever
 * method happened to be inferred from. ReportPdfService renders either shape identically except
 * where `scope` says to skip a section. */
export type ReportOverview = {
  scope: 'organization' | 'campaign';
  campaignName: string | null;
  organization: { name: string };
  /** The organisation's time zone: days of the curve, months of the archive and dates of the PDF are cut in it (T7). Absent
   * in reports archived before it existed (they were cut in UTC). */
  timeZone?: string;
  period: { from: string; to: string; comparisonFrom: string; comparisonTo: string; preset: ReportPeriod | ReportPeriodType };
  filters: { campaignIds: string[]; groupId: string | null; status: string | null };
  /** Whether the KPIs carry an evolution vs the previous period, and why not when they don't (see comparison.ts). */
  comparison: Comparison;
  /** The organisation's confidentiality threshold applied to group figures, and whether this report was blanked because
   * its group filter covers fewer people (common/privacy-settings.ts). Absent in reports archived before it existed. */
  privacy?: {
    minGroupSize: number; suppressedGroup: boolean;
    /** The scope (a group filter, or a membership limited to groups) holds fewer people than the confidentiality threshold and is shown
     * anyway, to a reader allowed individual results: the document must say it is not for wide circulation. Absent in older reports. */
    belowThreshold?: boolean;
  };
  /** Set when the reader's membership is limited to some groups (report-audience.ts): every figure covers their people only. */
  restrictedToGroups?: string[] | null;
  /** 'final' (the live views, without a campaign or status filter): every figure covers the campaigns whose results are
   * final (reports/measurement.ts); the period's other sent campaigns are listed in `pending`, outside every figure.
   * 'all': every campaign retained by the filters. Absent in reports archived before it existed. */
  measurement?: { mode: 'final' | 'all'; observationDays: number; pending: PendingCampaign[]; provisional?: PendingCampaign[] };
  hasData: boolean;
  kpis: {
    campaignCount: Kpi; participantCount: Kpi; sent: Kpi;
    openRate: Kpi; clickRate: Kpi; submissionRate: Kpi; reportRate: Kpi; awarenessScore: Kpi;
  };
  scoreExplanation: string;
  funnel: Awaited<ReturnType<CampaignAnalyticsService['getReport']>>['funnel'];
  /** One point per SEND day — see dashboard/trend.ts. `sent` is absent in reports archived before it existed. */
  trend: Array<{ date: string; sent?: number; clickRate: number; submissionRate: number; reportRate: number }>;
  scoreTrend: Awaited<ReturnType<CampaignAnalyticsService['scoreTrend']>>;
  behaviorBreakdown: Record<string, number>;
  population: Awaited<ReturnType<CampaignAnalyticsService['getPopulationBreakdown']>>;
  campaigns: Awaited<ReturnType<CampaignAnalyticsService['compareCampaigns']>>;
  narrative: string[];
  insights: string[];
  recommendations: string[];
  // --- Read by the PDF only (report-pdf/), all optional: reports archived before they existed simply lack them. ---
  /** The group filter's name, when the report is filtered on one. */
  groupName?: string | null;
  /** The raw counts behind the rates, per send (one campaign × one person), as buildKpis computes them. Null when blanked. */
  counts?: ReportCounts | null;
  /** Single-campaign reports: the campaign's own facts (dates, scenario, measurement window). */
  campaign?: ReportCampaignFacts;
  /** Follow-up trainings recorded in Humely for the report's campaigns (assigned after a click), within the report's people. */
  followUp?: ReportFollowUp[] | null;
  // --- Method 2 (see report-analysis.ts). All optional: a report archived before them is rendered from what it carries. ---
  /** Absent = the original method. The conclusions of a report are those it was BUILT with: archives never recompute them. */
  methodVersion?: number;
  /** Version of the score scale, and the score as it would be if a detected open counted like no measured interaction. */
  scoreModel?: { version: string; ignoringOpens: number } | null;
  /** The reports, split by timing (before / after a click or a submission): the exclusive reaction partition is built from it. */
  reactionDetail?: ReactionDetail | null;
  people?: PeopleStats | null;
  timing?: TimingStats | null;
  /** Interactions set aside from every figure (link scanners, after the observation window, reports after the reveal). */
  excluded?: { automated: number; late: number; afterReveal: number } | null;
  /** Sends in campaigns with a page to type on: the only ones where a submission can exist (the submission rate's honest base). */
  submissionMeasurable?: number | null;
  analysis?: ReportAnalysis | null;
  /** The server-owned vigilance cutoffs and sample policy the figures above are judged against — returned by the live view only (never frozen
   * in an archive), so the page reads them instead of keeping a second copy. */
  constants?: { thresholds: typeof THRESHOLDS; samplePolicy: typeof SAMPLE_POLICY };
};

export type ReportCounts = { targeted: number; sent: number; failed: number; openedDetected: number; openedInferred: number; clicked: number; visited: number; submitted: number; reported: number };
export type ReportCampaignFacts = {
  id: string; status: string; objective: string | null; scheduledAt: string | null; startedAt: string | null; completedAt: string | null;
  scenario: ScenarioFacts | null; hasLandingPage: boolean;
  /** The last campaign completed before this one (campaign report): the only point of comparison of a single campaign. */
  previous?: { name: string; sent: number; score: number } | null;
  /** End of the observation window after the last sending (measurement.ts); null while the campaign is still sending. */
  measuredAt: string | null;
  /** This campaign's observation window, in days. */
  observationDays?: number;
};
export type ReportFollowUp = { title: string; assigned: number; completed: number };

const countsOf = (k: { targeted: number; sent: number; failed: number; openDetectedUnique: number; openInferredUnique: number; clickedUnique: number; visitedUnique: number; submittedUnique: number; reportedUnique: number }): ReportCounts => ({
  targeted: k.targeted, sent: k.sent, failed: k.failed, openedDetected: k.openDetectedUnique, openedInferred: k.openInferredUnique,
  clicked: k.clickedUnique, visited: k.visitedUnique, submitted: k.submittedUnique, reported: k.reportedUnique,
});

/** Thresholds behind the report's automatically-generated points of attention and
 * recommendations — documented here, in one place, so the PDF and the web page can never
 * disagree about what counts as "worth flagging." Not a statistical model: fixed, explainable
 * cutoffs an administrator can question and understand. Now lives in ./thresholds.ts (re-exported
 * here for existing importers) so ProgramDecisionService can use the exact same "high click rate"
 * / "low report rate" definitions without pulling in this file's NestJS/DB imports. */
export { THRESHOLDS };

@Injectable()
export class ReportsService {
  constructor(
    private readonly database: DatabaseService,
    private readonly analytics: CampaignAnalyticsService,
    private readonly employeesService: EmployeesService,
    private readonly organizationsService: OrganizationsService,
    private readonly privacy: PrivacySettingsService,
  ) {}

  /** "The last N days" is a duration ending now — N × 24 h, whatever the server's own time zone (`setDate` used to follow
   * it: a server in another zone, or a DST change, moved the window by an hour). Calendar days only matter where days are
   * drawn or named (the curve, the archive), and those follow the organisation's time zone. */
  private resolvePeriod(period: ReportPeriod = '30d', now = new Date()) {
    return rollingPeriod(PERIOD_DAYS[period] ?? 30, now);
  }

  /** A campaign is "in" a period by when it was SENT (launched: `startedAt`) — a campaign created 35 days ago and sent 5
   * days ago belongs to the last 30 days. One never launched is placed by its planned date, else by its creation (it has sent
   * nothing, so it adds no figure; it only stays findable through the status filter). */
  private async resolveCampaigns(organizationId: string, from: Date, to: Date, status?: string) {
    const sentOn = sql`coalesce(${campaigns.startedAt}, ${campaigns.scheduledAt}, ${campaigns.createdAt})`;
    // A raw expression has no column type to encode a Date parameter with: bound as ISO text (timestamps are UTC).
    const conditions = [eq(campaigns.organizationId, organizationId), gte(sentOn, from.toISOString()), lt(sentOn, to.toISOString())];
    if (status && VALID_STATUSES.has(status)) conditions.push(eq(campaigns.status, status as CampaignStatus));
    // Most recent first: the order of the report's campaign table.
    return this.database.client
      .select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, completedAt: campaigns.completedAt, observationDays: campaigns.observationDays })
      .from(campaigns)
      .where(and(...conditions))
      .orderBy(desc(sentOn));
  }

  private async resolveCampaignIds(organizationId: string, from: Date, to: Date, status?: string): Promise<string[]> {
    return (await this.resolveCampaigns(organizationId, from, to, status)).map((r) => r.id);
  }

  /** The period's campaigns split into those with final results and those still being measured (measurement.ts). */
  private async measuredCampaigns(organizationId: string, from: Date, to: Date, employeeIds: string[] | undefined, now: Date) {
    const rows = await this.resolveCampaigns(organizationId, from, to);
    const reached = new Set(await this.reaching(organizationId, rows.map((r) => r.id), employeeIds));
    return splitByMeasurement(rows.filter((r) => reached.has(r.id)), now);
  }

  /** The campaigns among `campaignIds` that reached at least one of `employeeIds` (all of them without a people scope). */
  private async reaching(organizationId: string, campaignIds: string[], employeeIds: string[] | undefined): Promise<string[]> {
    if (!employeeIds || campaignIds.length === 0) return campaignIds;
    if (employeeIds.length === 0) return [];
    const rows = await this.database.client
      .selectDistinct({ id: campaignRecipients.campaignId })
      .from(campaignRecipients)
      .innerJoin(campaigns, and(eq(campaigns.id, campaignRecipients.campaignId), eq(campaigns.organizationId, organizationId)))
      .where(and(inArray(campaignRecipients.campaignId, campaignIds), inArray(campaignRecipients.employeeId, employeeIds)));
    const reached = new Set(rows.map((r) => r.id));
    return campaignIds.filter((id) => reached.has(id));
  }

  private async assertOwnedCampaignIds(organizationId: string, campaignIds: string[]): Promise<string[]> {
    if (campaignIds.length === 0) return [];
    const rows = await this.database.client
      .select({ id: campaigns.id })
      .from(campaigns)
      .where(and(inArray(campaigns.id, campaignIds), eq(campaigns.organizationId, organizationId)))
      .orderBy(desc(campaigns.createdAt));
    return rows.map((r) => r.id);
  }

  /** Trainings assigned through the report's campaigns (a click on a campaign with a follow-up training), as recorded —
   * limited to the report's people. Read-only. */
  private async followUpOf(organizationId: string, campaignIds: string[], employeeIds: string[] | undefined): Promise<ReportFollowUp[]> {
    if (campaignIds.length === 0 || (employeeIds && employeeIds.length === 0)) return [];
    const rows = await this.database.client
      .select({
        title: trainingModules.title,
        assigned: sql<number>`count(*)::int`,
        completed: sql<number>`(count(*) filter (where ${trainingAssignments.status} = 'COMPLETED'))::int`,
      })
      .from(trainingAssignments)
      .innerJoin(trainingModules, eq(trainingModules.id, trainingAssignments.trainingId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), inArray(trainingAssignments.campaignId, campaignIds), employeeIds ? inArray(trainingAssignments.employeeId, employeeIds) : undefined))
      .groupBy(trainingModules.title)
      .orderBy(desc(sql`count(*)`));
    return rows.map((r) => ({ title: r.title, assigned: Number(r.assigned), completed: Number(r.completed) }));
  }

  /** `canSeeIndividuals` (reports.individual.view): without it, a group filter covering fewer people than the organisation's
   * threshold yields no figures — a "group" of 2 would otherwise show those 2 people's own results. Off by default. */
  /** Without a campaign or status filter (the dashboard, the Reports page as it opens), figures cover the campaigns whose
   * results are final only (measurement.ts): a campaign sent yesterday does not lift the score with its "ignored" recipients.
   * A filter is an explicit question about those campaigns: it gets them all, as they stand. */
  async getOverview(organizationId: string, filters: ReportFilters, audience: ReportAudience = ORGANIZATION_AUDIENCE, now = new Date()): Promise<ReportOverview> {
    const { from, to, comparisonFrom, comparisonTo } = this.resolvePeriod(filters.period, now);
    const measurement = (filters.campaignIds?.length ?? 0) === 0 && !filters.status ? 'final' : 'all';
    const overview = await this.buildOverview(organizationId, { from, to, comparisonFrom, comparisonTo, preset: filters.period ?? '30d' }, filters, audience, measurement, now);
    return { ...overview, constants: { thresholds: THRESHOLDS, samplePolicy: SAMPLE_POLICY } };
  }

  /** The archive's counterpart to getOverview: an explicit CALENDAR month/quarter (see report-period.ts) instead of a
   * rolling window from "now" — so a report generated today for last month keeps the exact same boundaries whenever it is
   * regenerated or re-read. Same aggregation, same comparison-to-previous-period logic, just a different way to land on
   * `{from, to, comparisonFrom, comparisonTo}`. Never persisted itself — ReportSnapshotsService freezes the RESULT. */
  async getOverviewForRange(organizationId: string, periodType: ReportPeriodType, from: Date, to: Date, filters: Omit<ReportFilters, 'period'> = {}): Promise<ReportOverview> {
    const timeZone = safeTimeZone((await this.organizationsService.getCurrent(organizationId)).timezone);
    const { from: comparisonFrom, to: comparisonTo } = previousRange(periodType, from, timeZone);
    return this.buildOverview(organizationId, { from, to, comparisonFrom, comparisonTo, preset: periodType }, filters);
  }

  /** The legacy `insights` / `recommendations` lists (read by the web page and the public share) come from the SAME analysis as the
   * PDF: only the points of attention, and the first sentence of each action — one set of rules, one set of conclusions. */
  private withAnalysis(overview: ReportOverview): ReportOverview {
    const analysis = analyseOverview(overview);
    return {
      ...overview,
      analysis,
      insights: analysis ? analysis.findings.filter((f) => f.tone === 'attention' || f.id === 'sample').map((f) => f.text) : [],
      recommendations: analysis ? analysis.actions.map((a) => a.action) : [],
    };
  }

  private async buildOverview(organizationId: string, range: { from: Date; to: Date; comparisonFrom: Date; comparisonTo: Date; preset: ReportPeriod | ReportPeriodType }, filters: Omit<ReportFilters, 'period'>, audience: ReportAudience = ORGANIZATION_AUDIENCE, measurement: 'final' | 'all' = 'all', now = new Date()): Promise<ReportOverview> {
    const { from, to, comparisonFrom, comparisonTo, preset } = range;

    // One scope for EVERY block — KPIs, funnel, behaviours, curves, campaigns, groups, insights, and so the PDF: the campaigns
    // retained by the period/status/campaign filters, and the people of the group filter and/or of the reader's own groups
    // (a membership limited to some groups never sees anyone else's figures). A block computed on a different population
    // than the KPIs above it would contradict them.
    let employeeIds: string[] | undefined;
    let groupName: string | null = null;
    if (filters.groupId) {
      employeeIds = await this.employeesService.listMemberIdsOfGroup(organizationId, filters.groupId);
      const [group] = await this.database.client.select({ name: groups.name }).from(groups).where(and(eq(groups.id, filters.groupId), eq(groups.organizationId, organizationId)));
      groupName = group?.name ?? null;
    }
    if (audience.scope) {
      const allowed = new Set(audience.scope.employeeIds);
      employeeIds = employeeIds ? employeeIds.filter((id) => allowed.has(id)) : [...allowed];
    }

    // With people in scope, a campaign belongs to the report only if it reached at least one of them — otherwise "Campagnes"
    // would count (and the campaign table could name) campaigns that are none of this report's business.
    // A hand-picked set of campaigns has no "previous" equivalent (see comparison.ts): no previous figures are even computed.
    const explicitCampaignSelection = Boolean(filters.campaignIds && filters.campaignIds.length > 0);
    let campaignIds: string[];
    let previousCampaignIds: string[];
    let pending: PendingCampaign[] = [];
    if (measurement === 'final') {
      const [current, before] = await Promise.all([
        this.measuredCampaigns(organizationId, from, to, employeeIds, now),
        this.measuredCampaigns(organizationId, comparisonFrom, comparisonTo, employeeIds, now),
      ]);
      campaignIds = current.measured;
      pending = current.pending;
      previousCampaignIds = before.measured;
    } else {
      campaignIds = await this.reaching(organizationId, explicitCampaignSelection
        ? await this.assertOwnedCampaignIds(organizationId, filters.campaignIds!)
        : await this.resolveCampaignIds(organizationId, from, to, filters.status), employeeIds);
      previousCampaignIds = explicitCampaignSelection ? [] : await this.reaching(organizationId, await this.resolveCampaignIds(organizationId, comparisonFrom, comparisonTo, filters.status), employeeIds);
    }

    // 'all' mode counts the campaigns as they stand, including those still inside their observation window: they are named, so the page can
    // say which figures are provisional (the 'final' mode lists them in `pending` instead, outside every figure).
    let provisional: PendingCampaign[] = [];
    if (measurement === 'all' && campaignIds.length > 0) {
      const rows = await this.database.client
        .select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, completedAt: campaigns.completedAt, observationDays: campaigns.observationDays })
        .from(campaigns)
        .where(and(inArray(campaigns.id, campaignIds), eq(campaigns.organizationId, organizationId)));
      provisional = splitByMeasurement(rows, now).pending;
    }

    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    const organization = await this.organizationsService.getCurrent(organizationId);
    const timeZone = safeTimeZone(organization.timezone);

    // One aggregation of the period's recipients feeds KPIs, funnel, behaviours, groups, campaigns, score trend and the
    // send-day curve; only the previous period (other campaigns) needs its own.
    const [blocks, previous] = await Promise.all([
      this.analytics.overviewBlocks(organizationId, campaignIds, employeeIds, minGroupSize, timeZone),
      this.analytics.getAggregateFunnelAndKpis(organizationId, previousCampaignIds, employeeIds),
    ]);
    const { aggregate: current, scoreTrend, behaviorBreakdown, population, campaigns: comparison, trend, reactionDetail, people, timing, excluded, submissionMeasurable } = blocks;
    // A group filter — or a membership limited to groups — on fewer people than the threshold shows their individual results
    // under a "group" label: blanked for anyone who may not see individual data. (Those who may, see the people anyway.)
    const narrowed = Boolean(filters.groupId) || Boolean(audience.scope);
    const suppressedGroup = isBelowThreshold({ narrowed, canSeeIndividuals: audience.canSeeIndividuals, people: current.participantCount, minGroupSize });
    const belowThreshold = narrowed && !suppressedGroup && current.participantCount > 0 && current.participantCount < minGroupSize;

    const periodComparison = decideComparison({ explicitCampaignSelection, previousSent: previous.kpis.sent });

    const overview: ReportOverview = {
      scope: 'organization' as const,
      campaignName: null as string | null,
      organization: { name: organization.name },
      timeZone,
      period: {
        from: from.toISOString(),
        to: to.toISOString(),
        comparisonFrom: comparisonFrom.toISOString(),
        comparisonTo: comparisonTo.toISOString(),
        preset,
      },
      filters: { campaignIds: filters.campaignIds ?? [], groupId: filters.groupId ?? null, status: filters.status ?? null },
      comparison: periodComparison,
      privacy: { minGroupSize, suppressedGroup, belowThreshold },
      restrictedToGroups: audience.scope?.groupNames ?? null,
      measurement: { mode: measurement, observationDays: (await this.privacy.get(organizationId)).observationDays, pending, ...(measurement === 'all' ? { provisional } : {}) },
      hasData: current.kpis.sent > 0 && !suppressedGroup,
      kpis: {
        campaignCount: kpi(campaignIds.length, previousCampaignIds.length, periodComparison),
        participantCount: kpi(current.participantCount, previous.participantCount, periodComparison),
        sent: kpi(current.kpis.sent, previous.kpis.sent, periodComparison),
        openRate: kpi(current.kpis.openRate, previous.kpis.openRate, periodComparison),
        clickRate: kpi(current.kpis.clickRate, previous.kpis.clickRate, periodComparison),
        submissionRate: kpi(current.kpis.submissionRate, previous.kpis.submissionRate, periodComparison),
        reportRate: kpi(current.kpis.reportRate, previous.kpis.reportRate, periodComparison),
        awarenessScore: kpi(current.kpis.awarenessScore, previous.kpis.awarenessScore, periodComparison),
      },
      scoreExplanation: current.kpis.scoreExplanation,
      funnel: current.funnel,
      trend,
      scoreTrend,
      behaviorBreakdown,
      population,
      campaigns: comparison,
      narrative: [] as string[],
      insights: [] as string[],
      recommendations: [] as string[],
      groupName,
      counts: countsOf(current.kpis),
      followUp: suppressedGroup ? null : await this.followUpOf(organizationId, campaignIds, employeeIds),
      methodVersion: REPORT_METHOD_VERSION,
      scoreModel: { version: SCORE_MODEL_VERSION, ignoringOpens: current.kpis.awarenessScoreIgnoringOpens },
      reactionDetail,
      people,
      timing,
      excluded,
      submissionMeasurable,
      analysis: null,
    };
    if (!suppressedGroup) return this.withAnalysis(overview);
    // Not a single figure leaves the server for a group under the threshold — not only hidden by the page.
    const none = { available: false, reason: null } as Comparison;
    const zero = kpi(0, 0, none);
    return {
      ...overview,
      comparison: none,
      kpis: { campaignCount: zero, participantCount: zero, sent: zero, openRate: zero, clickRate: zero, submissionRate: zero, reportRate: zero, awarenessScore: zero },
      funnel: [], trend: [], scoreTrend: [], behaviorBreakdown: {}, population: [], campaigns: [], insights: [], recommendations: [], counts: null,
      scoreModel: null, reactionDetail: null, people: null, timing: null, excluded: null, submissionMeasurable: null, analysis: null,
    };
  }

  /** The single-campaign counterpart to getOverview — reuses CampaignAnalyticsService.getReport
   * (same funnel/KPI/narrative/insight logic already used by the campaign's own report page) and
   * reshapes it into the exact same ReportOverview contract, so ReportPdfService never needs a
   * second rendering path for "one campaign" vs "many campaigns". No period/comparison-period
   * concept applies to a single campaign — the KPI cards simply show no delta, and the
   * time-evolution/campaign-comparison sections are skipped entirely by the PDF renderer. */
  /** One campaign's report page (GET /campaigns/:id/report) for this reader: limited to their groups' people when their
   * membership is, and blanked when those people are fewer than the confidentiality threshold (unless they may see
   * individual results). */
  async getCampaignReport(organizationId: string, campaignId: string, audience: ReportAudience = ORGANIZATION_AUDIENCE) {
    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    const hideBelow = audience.scope && !audience.canSeeIndividuals ? minGroupSize : undefined;
    const report = await this.analytics.getReport(organizationId, campaignId, { employeeIds: audience.scope?.employeeIds, hideBelow });
    return { ...report, restrictedToGroups: audience.scope?.groupNames ?? null };
  }

  async getCampaignOverview(organizationId: string, campaignId: string, audience: ReportAudience = ORGANIZATION_AUDIENCE): Promise<ReportOverview> {
    const minGroupSize = await this.privacy.minGroupSize(organizationId);
    const employeeIds = audience.scope?.employeeIds;
    const [organization, report, population, row] = await Promise.all([
      this.organizationsService.getCurrent(organizationId),
      this.getCampaignReport(organizationId, campaignId, audience),
      this.analytics.getPopulationBreakdown(organizationId, [campaignId], employeeIds, minGroupSize),
      this.analytics.assertOwned(organizationId, campaignId),
    ]);
    const suppressed = report.privacy.suppressed;
    const iso = (d: Date | null | undefined) => (d ? new Date(d).toISOString() : null);

    // One campaign has no previous period: its KPIs carry no evolution at all (null, not a 0 that reads as "stable").
    const single: Comparison = { available: false, reason: 'SINGLE_CAMPAIGN' };
    const noDelta = (value: number) => kpi(value, value, single);
    const referenceDate = new Date(report.campaign.completedAt ?? report.campaign.startedAt ?? new Date()).toISOString();

    const overview: ReportOverview = {
      scope: 'campaign' as const,
      campaignName: report.campaign.name,
      organization: { name: organization.name },
      timeZone: safeTimeZone(organization.timezone),
      period: { from: referenceDate, to: referenceDate, comparisonFrom: referenceDate, comparisonTo: referenceDate, preset: '30d' },
      filters: { campaignIds: [campaignId], groupId: null, status: report.campaign.status },
      comparison: single,
      privacy: { minGroupSize, suppressedGroup: suppressed, belowThreshold: Boolean(audience.scope) && !suppressed && report.people !== null && report.people.distinct < minGroupSize },
      restrictedToGroups: report.restrictedToGroups,
      hasData: report.kpis.sent > 0 && !suppressed,
      kpis: {
        campaignCount: noDelta(1),
        participantCount: noDelta(report.kpis.targeted),
        sent: noDelta(report.kpis.sent),
        openRate: noDelta(report.kpis.openRate),
        clickRate: noDelta(report.kpis.clickRate),
        submissionRate: noDelta(report.kpis.submissionRate),
        reportRate: noDelta(report.kpis.reportRate),
        awarenessScore: noDelta(report.kpis.awarenessScore),
      },
      scoreExplanation: report.kpis.scoreExplanation,
      funnel: report.funnel,
      trend: [],
      scoreTrend: [],
      behaviorBreakdown: report.behaviorBreakdown,
      population: suppressed ? [] : population,
      campaigns: [],
      narrative: report.narrative,
      insights: [] as string[],
      recommendations: [] as string[],
      counts: suppressed ? null : countsOf(report.kpis),
      campaign: {
        id: row.id, status: row.status, objective: row.objective ?? null, scheduledAt: iso(row.scheduledAt), startedAt: iso(row.startedAt), completedAt: iso(row.completedAt),
        scenario: report.campaign.scenario, hasLandingPage: Boolean(row.landingPageTemplateId), measuredAt: iso(measuredAt(row)), observationDays: observationDaysOf(row),
        previous: report.previousCampaign,
      },
      followUp: suppressed ? null : await this.followUpOf(organizationId, [campaignId], employeeIds),
      methodVersion: REPORT_METHOD_VERSION,
      scoreModel: suppressed ? null : { version: SCORE_MODEL_VERSION, ignoringOpens: report.kpis.awarenessScoreIgnoringOpens },
      reactionDetail: suppressed ? null : report.reactionDetail,
      people: suppressed ? null : report.people,
      timing: suppressed ? null : report.timing,
      excluded: suppressed ? null : report.excludedInteractions,
      submissionMeasurable: suppressed ? null : report.submissionMeasurable,
      analysis: null,
    };
    return suppressed ? overview : this.withAnalysis(overview);
  }

  /**
   * The analysis the PUBLIC share link carries: the campaign's own findings and recommendations, computed with nothing of the rest of the organisation in the
   * rules engine's input (groups, previous campaign, training follow-up, the lure's warning signs — see campaigns/public-report.ts).
   */
  async getPublicCampaignAnalysis(organizationId: string, campaignId: string): Promise<ReportAnalysis | null> {
    const overview = await this.getCampaignOverview(organizationId, campaignId);
    return analyseOverview(forPublicAnalysis(overview));
  }

  /**
   * What the campaign report page reads beyond the raw figures: the SAME analysis the PDF carries (verdict, findings, recommendations: one rules engine,
   * report-rules.ts), the per-group rates, and the cutoffs those rules use — so the page never keeps a second copy of a threshold. Built from the
   * campaign overview, with the reader's audience (a restricted reader sees only their groups' figures; a blanked scope returns no analysis).
   */
  async getCampaignAnalysis(organizationId: string, campaignId: string, audience: ReportAudience = ORGANIZATION_AUDIENCE) {
    const overview = await this.getCampaignOverview(organizationId, campaignId, audience);
    return {
      analysis: overview.analysis,
      groups: overview.population,
      hasLandingPage: overview.campaign?.hasLandingPage ?? false,
      thresholds: THRESHOLDS,
      samplePolicy: SAMPLE_POLICY,
      methodVersion: overview.methodVersion,
    };
  }
}
