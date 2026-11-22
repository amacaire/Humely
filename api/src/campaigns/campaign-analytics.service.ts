import { Injectable, NotFoundException } from '@nestjs/common';
import { csvCell } from '../common/csv';
import { and, between, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, employeeGroups, employees, groups, scenarioVersions } from '../db/schema';
import { scoreRecipient, badgeForRecipient } from './awareness-score';
import { DEFAULT_MIN_GROUP_SIZE } from '../common/privacy-settings';
import { observationDaysOf } from '../reports/campaign-report-timing';
import { trendBySendDay } from '../dashboard/trend';
import { buildFunnel, buildInsights, buildKpis, buildNarrative, computeBehaviorBreakdown, computePeopleStats, computeReactionDetail, computeTimingStats, submissionMeasurableSends, toFlags, type RecipientFlagsRow, type FunnelStep } from './campaign-funnel';

export type { RecipientFlagsRow, FunnelStep };

@Injectable()
export class CampaignAnalyticsService {
  constructor(private readonly database: DatabaseService) {}

  /** The one query every report/comparison/trend view is built from: grouped per recipient, per
   * campaign, entirely in SQL (bool_or / count filter), so no raw event row ever has to be pulled
   * into application memory just to compute a percentage — this stays fast however many millions
   * of events accumulate, because the aggregation happens in Postgres against indexed columns. */
  private async recipientFlags(organizationId: string, campaignIds: string[], employeeIds?: string[]): Promise<RecipientFlagsRow[]> {
    if (campaignIds.length === 0) return [];
    // `employeeIds` restricts every figure to those people (the Reports page's group filter) — in SQL, so a report filtered
    // on a group is computed exactly like an unfiltered one, just on fewer rows. An empty list means nobody, not everybody.
    if (employeeIds && employeeIds.length === 0) return [];
    const rows = await this.database.client
      .select({
        campaignId: campaignRecipients.campaignId,
        recipientId: campaignRecipients.id,
        employeeId: campaignRecipients.employeeId,
        employeeFirstName: employees.firstName,
        employeeLastName: employees.lastName,
        employeeEmail: employees.email,
        status: campaignRecipients.status,
        landingPageTemplateId: campaigns.landingPageTemplateId,
        sent: sql<boolean>`bool_or(${campaignEvents.eventType} = 'SENT')`,
        failed: sql<boolean>`bool_or(${campaignEvents.eventType} = 'FAILED')`,
        opened: sql<boolean>`bool_or(${campaignEvents.eventType} = 'OPENED')`,
        clicked: sql<boolean>`bool_or(${campaignEvents.eventType} = 'CLICKED')`,
        visited: sql<boolean>`bool_or(${campaignEvents.eventType} = 'VISITED')`,
        submitted: sql<boolean>`bool_or(${campaignEvents.eventType} = 'FORM_SUBMITTED')`,
        reported: sql<boolean>`bool_or(${campaignEvents.eventType} = 'REPORTED')`,
        // First report strictly before the first click/visit/submission = a detection; otherwise a report after a mistake.
        reportedAfterFailure: sql<boolean>`coalesce(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'REPORTED') >= min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} in ('CLICKED', 'VISITED', 'FORM_SUBMITTED')), false)`,
        openCount: sql<number>`count(*) filter (where ${campaignEvents.eventType} = 'OPENED')`,
        clickCount: sql<number>`count(*) filter (where ${campaignEvents.eventType} = 'CLICKED')`,
        visitCount: sql<number>`count(*) filter (where ${campaignEvents.eventType} = 'VISITED')`,
        submitCount: sql<number>`count(*) filter (where ${campaignEvents.eventType} = 'FORM_SUBMITTED')`,
        reportCount: sql<number>`count(*) filter (where ${campaignEvents.eventType} = 'REPORTED')`,
        lastInteractionAt: sql<string | null>`max(${campaignEvents.occurredAt})`,
        // Stored as UTC wall-clock (timestamp without time zone): read back as an explicit UTC ISO string.
        sentAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'SENT'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        firstClickAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'CLICKED'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
        firstReportAt: sql<string | null>`to_char(min(${campaignEvents.occurredAt}) filter (where ${campaignEvents.eventType} = 'REPORTED'), 'YYYY-MM-DD"T"HH24:MI:SS"Z"')`,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .leftJoin(
        campaignEvents,
        and(eq(campaignEvents.campaignRecipientId, campaignRecipients.id), eq(campaignEvents.organizationId, organizationId)),
      )
      // Joining campaigns with an organizationId match means a forged/foreign campaign ID in
      // `campaignIds` simply contributes zero rows — cross-org data can never leak through here.
      .where(and(inArray(campaignRecipients.campaignId, campaignIds), eq(campaigns.organizationId, organizationId), employeeIds ? inArray(campaignRecipients.employeeId, employeeIds) : undefined))
      .groupBy(
        campaignRecipients.campaignId,
        campaignRecipients.id,
        campaignRecipients.employeeId,
        campaignRecipients.status,
        employees.firstName,
        employees.lastName,
        employees.email,
        campaigns.landingPageTemplateId,
      );

    // Postgres returns count(*) aggregates as strings (bigint), not numbers — left uncoerced,
    // `sum + row.openCount` silently does string concatenation ("0" + "2" = "02") instead of
    // arithmetic. Normalize once, here, rather than at every call site that sums these fields.
    return rows.map((row) => ({
      ...row,
      openCount: Number(row.openCount),
      clickCount: Number(row.clickCount),
      visitCount: Number(row.visitCount),
      submitCount: Number(row.submitCount),
      reportCount: Number(row.reportCount),
    })) as RecipientFlagsRow[];
  }

  async assertOwned(organizationId: string, campaignId: string) {
    const [campaign] = await this.database.client
      .select()
      .from(campaigns)
      .where(and(eq(campaigns.id, campaignId), eq(campaigns.organizationId, organizationId)));
    if (!campaign) throw new NotFoundException('Campagne introuvable.');
    return campaign;
  }

  /** `employeeIds` limits every figure to those people (a membership limited to some groups, reports/report-audience.ts).
   * `hideBelow`: when they are fewer than this, no figure is returned at all (`privacy.suppressed`) — a "campaign result" on
   * 2 people is their individual result. */
  async getReport(organizationId: string, campaignId: string, options: { employeeIds?: string[]; hideBelow?: number } = {}) {
    const campaign = await this.assertOwned(organizationId, campaignId);
    const reached = await this.recipientFlags(organizationId, [campaignId], options.employeeIds);
    const people = new Set(reached.map((r) => r.employeeId)).size;
    const suppressed = options.hideBelow !== undefined && people > 0 && people < options.hideBelow;
    const rows = suppressed ? [] : reached;
    const funnel = buildFunnel(rows);
    const kpis = buildKpis(rows);

    // Reads the frozen version (name/category as they were when this campaign was created), not
    // the live scenario — a report about a past campaign shouldn't silently relabel itself
    // because someone renamed or recategorized the scenario afterwards.
    let scenario: ScenarioFacts | null = null;
    if (campaign.scenarioVersionId) {
      const [row] = await this.database.client
        .select({ name: scenarioVersions.name, category: scenarioVersions.category, difficulty: scenarioVersions.difficulty, subject: scenarioVersions.subject, senderName: scenarioVersions.senderName, redFlags: scenarioVersions.redFlags })
        .from(scenarioVersions)
        .where(eq(scenarioVersions.id, campaign.scenarioVersionId));
      scenario = row ? scenarioFactsOf(row) : null;
    }

    // "Previous campaign" = the last one completed before this one, for the score-trend insight.
    const previousConditions = [eq(campaigns.organizationId, organizationId), eq(campaigns.status, 'COMPLETED')];
    if (campaign.completedAt) previousConditions.push(lt(campaigns.completedAt, campaign.completedAt));
    const [previous] = await this.database.client
      .select({ id: campaigns.id, name: campaigns.name, scenarioVersionId: campaigns.scenarioVersionId })
      .from(campaigns)
      .where(and(...previousConditions))
      .orderBy(desc(campaigns.completedAt))
      .limit(1);
    let previousScore: number | null = null;
    let previousSent = 0;
    if (previous && !suppressed) {
      const previousRows = await this.recipientFlags(organizationId, [previous.id], options.employeeIds);
      previousSent = previousRows.filter((r) => r.sent).length;
      previousScore = previousSent > 0 ? buildKpis(previousRows).awarenessScore : null;
    }

    return {
      campaign: {
        id: campaign.id,
        name: campaign.name,
        status: campaign.status,
        objective: campaign.objective,
        startedAt: campaign.startedAt,
        completedAt: campaign.completedAt,
        observationDays: observationDaysOf(campaign),
        scenario,
      },
      funnel: funnel.steps,
      kpis,
      behaviorBreakdown: computeBehaviorBreakdown(rows),
      reactionDetail: computeReactionDetail(rows),
      people: computePeopleStats(rows, options.hideBelow ?? DEFAULT_MIN_GROUP_SIZE),
      timing: computeTimingStats(rows),
      submissionMeasurable: submissionMeasurableSends(rows),
      previousCampaign: previous && !suppressed && previousScore !== null ? { name: previous.name, sent: previousSent, score: previousScore } : null,
      narrative: suppressed ? [] : buildNarrative(kpis),
      insights: suppressed ? [] : buildInsights(kpis, previousScore, previousSent),
      privacy: { suppressed, minGroupSize: options.hideBelow ?? null },
      // What was set aside from every figure above, and why — so the report never hides that it filtered something.
      excludedInteractions: suppressed ? { automated: 0, late: 0, afterReveal: 0 } : await this.excludedInteractions(organizationId, campaignId, options.employeeIds),
    };
  }

  /** People whose interactions were set aside (interaction-filter.ts): a link scanner's, after the observation window, or a report made after the learning page. */
  private async excludedInteractions(organizationId: string, campaignId: string, employeeIds?: string[]) {
    return this.excludedInteractionsOf(organizationId, [campaignId], employeeIds);
  }

  /** Same, over several campaigns: DISTINCT recipients (one person × one campaign) per reason. */
  async excludedInteractionsOf(organizationId: string, campaignIds: string[], employeeIds?: string[]) {
    if (campaignIds.length === 0 || (employeeIds && employeeIds.length === 0)) return { automated: 0, late: 0, afterReveal: 0 };
    const rows = await this.database.client
      .select({ reason: sql<string>`${campaignEvents.metadata}->>'reason'`, people: sql<number>`count(distinct ${campaignEvents.campaignRecipientId})`.mapWith(Number) })
      .from(campaignEvents)
      .where(and(eq(campaignEvents.organizationId, organizationId), inArray(campaignEvents.campaignId, campaignIds), eq(campaignEvents.eventType, 'EXCLUDED_INTERACTION'), employeeIds ? inArray(campaignEvents.employeeId, employeeIds) : undefined))
      .groupBy(sql`${campaignEvents.metadata}->>'reason'`);
    const of = (reason: string) => rows.find((r) => r.reason === reason)?.people ?? 0;
    return { automated: of('automated'), late: of('late'), afterReveal: of('after-reveal') };
  }

  /** Same funnel/KPI computation as a single-campaign report, generalized to an arbitrary set of
   * campaigns (used by the org-wide Reports page) and optionally restricted to a subset of
   * employees (used by the "filter by group" control) — reuses buildFunnel/buildKpis unchanged,
   * so a multi-campaign report and a single-campaign report can never compute a rate differently. */
  async getAggregateFunnelAndKpis(organizationId: string, campaignIds: string[], employeeIds?: string[]) {
    return aggregateOf(await this.recipientFlags(organizationId, campaignIds, employeeIds));
  }

  /**
   * Every block of the Reports overview from ONE aggregation of the recipients (and one read of the campaigns), instead of
   * one per block: KPIs and funnel, behaviours, per-group table, campaign table and score trend were each re-running the
   * same `recipientFlags` on exactly the same campaigns and people. Same functions as the per-block methods below, so the
   * figures are identical either way. The campaign table covers EVERY campaign of the report (no cap), most recent first
   * — in `campaignIds` order. The send-day curve comes from the same rows too: each recipient on the day of their first
   * SENT event, with what they did afterwards (dashboard/trend.ts), in the organisation's `timeZone`.
   */
  async overviewBlocks(organizationId: string, campaignIds: string[], employeeIds: string[] | undefined, minGroupSize = DEFAULT_MIN_GROUP_SIZE, timeZone = 'UTC') {
    const [rows, meta] = await Promise.all([this.recipientFlags(organizationId, campaignIds, employeeIds), this.campaignMeta(organizationId, campaignIds)]);
    const scoped = Boolean(employeeIds);
    return {
      aggregate: aggregateOf(rows),
      behaviorBreakdown: computeBehaviorBreakdown(rows),
      reactionDetail: computeReactionDetail(rows),
      people: computePeopleStats(rows, minGroupSize),
      timing: computeTimingStats(rows),
      submissionMeasurable: submissionMeasurableSends(rows),
      excluded: await this.excludedInteractionsOf(organizationId, campaignIds, employeeIds),
      population: await this.populationOf(organizationId, rows, minGroupSize),
      campaigns: comparisonOf(meta, rows, scoped, await this.scenariosOf(meta)),
      scoreTrend: scoreTrendOf(meta, rows, scoped),
      trend: trendBySendDay(rows.filter((r) => r.sentAt).map((r) => ({ sentAt: r.sentAt!, clicked: r.clicked, submitted: r.submitted, reported: r.reported })), timeZone),
    };
  }

  /** Per-group behavior rates — a lightweight second query maps employees to their groups, then
   * the already-fetched recipient rows are bucketed in application code (recipient counts here
   * are small enough that this is simpler and just as fast as a second heavy SQL aggregation).
   * Groups with fewer than 2 targeted recipients are dropped: a "group" of one is really an
   * individual, and this report is meant to be shared without singling anyone out. */
  /** Per-group rates. A group is shown only with at least `minGroupSize` DISTINCT people who received a simulation (the
   * organisation's confidentiality threshold, common/privacy-settings.ts) — counting people, not person×campaign sends:
   * 2 people targeted by 3 campaigns are 2 people, not 6. */
  async getPopulationBreakdown(organizationId: string, campaignIds: string[], onlyEmployeeIds?: string[], minGroupSize = DEFAULT_MIN_GROUP_SIZE) {
    return this.populationOf(organizationId, await this.recipientFlags(organizationId, campaignIds, onlyEmployeeIds), minGroupSize);
  }

  private async populationOf(organizationId: string, allRows: RecipientFlagsRow[], minGroupSize: number) {
    const rows = allRows.filter((r) => r.sent);
    const employeeIds = [...new Set(rows.map((r) => r.employeeId).filter((id): id is string => Boolean(id)))];
    if (employeeIds.length === 0) return [];

    const memberships = await this.database.client
      .select({ employeeId: employeeGroups.employeeId, groupId: groups.id, groupName: groups.name })
      .from(employeeGroups)
      .innerJoin(groups, eq(groups.id, employeeGroups.groupId))
      .where(and(inArray(employeeGroups.employeeId, employeeIds), eq(groups.organizationId, organizationId)));

    const groupsByEmployee = new Map<string, Array<{ id: string; name: string }>>();
    for (const m of memberships) {
      const list = groupsByEmployee.get(m.employeeId) ?? [];
      list.push({ id: m.groupId, name: m.groupName });
      groupsByEmployee.set(m.employeeId, list);
    }

    const perGroup = new Map<string, { name: string; people: Set<string>; sent: number; opened: number; clicked: number; submitted: number; reported: number }>();
    for (const row of rows) {
      const memberGroups = groupsByEmployee.get(row.employeeId ?? '') ?? [];
      if (memberGroups.length === 0) continue;
      const flags = toFlags(row);
      for (const g of memberGroups) {
        const bucket = perGroup.get(g.id) ?? { name: g.name, people: new Set<string>(), sent: 0, opened: 0, clicked: 0, submitted: 0, reported: 0 };
        bucket.sent += 1;
        bucket.people.add(row.employeeId ?? row.recipientId);
        if (flags.opened || flags.clicked) bucket.opened += 1;
        if (flags.clicked || flags.visited) bucket.clicked += 1;
        if (flags.submitted) bucket.submitted += 1;
        if (flags.reported) bucket.reported += 1;
        perGroup.set(g.id, bucket);
      }
    }

    return Array.from(perGroup.entries())
      .map(([groupId, b]) => ({
        groupId,
        name: b.name,
        people: b.people.size,
        sent: b.sent,
        openRate: Number((b.opened / b.sent).toFixed(3)),
        clickRate: Number((b.clicked / b.sent).toFixed(3)),
        submissionRate: Number((b.submitted / b.sent).toFixed(3)),
        reportRate: Number((b.reported / b.sent).toFixed(3)),
      }))
      .filter((g) => g.people >= minGroupSize)
      .sort((a, b) => b.sent - a.sent);
  }

  async getRecipients(
    organizationId: string,
    campaignId: string,
    options: { search?: string; badge?: string; sort?: string; page?: number; pageSize?: number; scopedIds?: string[] | null; all?: boolean },
  ) {
    await this.assertOwned(organizationId, campaignId);
    let rows = await this.recipientFlags(organizationId, [campaignId]);
    // Group-scoped access (docs/audits/permissions-audit.md §J action #17): a scoped membership
    // only ever sees recipients who are also in its own scope — applied before search/sort/paging
    // so the `total` a scoped viewer sees is their own total, never the whole campaign's.
    if (options.scopedIds !== undefined && options.scopedIds !== null) {
      const scoped = new Set(options.scopedIds);
      rows = rows.filter((r) => r.employeeId !== null && scoped.has(r.employeeId));
    }
    // Strength level of the value typed on the simulated page (identified mode only; otherwise null). Never the value itself.
    const strengths = new Map(
      (await this.database.client.select({ id: campaignRecipients.id, level: campaignRecipients.passwordStrengthLevel }).from(campaignRecipients).where(eq(campaignRecipients.campaignId, campaignId))).map((r) => [r.id, r.level]),
    );

    let items = rows.map((r) => {
      const flags = toFlags(r);
      return {
        recipientId: r.recipientId,
        employeeId: r.employeeId,
        name: `${r.employeeFirstName} ${r.employeeLastName}`,
        email: r.employeeEmail,
        status: r.status,
        opened: flags.opened,
        clicked: flags.clicked,
        visited: flags.visited,
        submitted: flags.submitted,
        reported: flags.reported,
        reportedAfterFailure: Boolean(flags.reportedAfterFailure),
        score: scoreRecipient(flags),
        badge: badgeForRecipient(flags),
        lastInteractionAt: r.lastInteractionAt,
        passwordStrength: strengths.get(r.recipientId) ?? null,
      };
    });

    const search = options.search?.trim().toLowerCase();
    if (search) {
      items = items.filter((i) => i.name.toLowerCase().includes(search) || i.email.toLowerCase().includes(search));
    }
    if (options.badge && ['SAFE', 'INTERMEDIATE', 'AT_RISK'].includes(options.badge)) {
      items = items.filter((i) => i.badge === options.badge);
    }

    const sort = options.sort ?? 'name';
    items.sort((a, b) => {
      if (sort === 'score') return a.score - b.score;
      if (sort === 'lastInteraction') return (b.lastInteractionAt ?? '').localeCompare(a.lastInteractionAt ?? '');
      return a.name.localeCompare(b.name);
    });

    const total = items.length;
    // The export takes everyone (`all`); a screen gets pages of at most 100. Anything that is not a whole number falls back to the default.
    if (options.all) return { items, total, page: 1, pageSize: total };
    const whole = (value: number | undefined, fallback: number) => (Number.isFinite(value) ? Math.floor(value as number) : fallback);
    const page = Math.max(1, whole(options.page, 1));
    const pageSize = Math.min(100, Math.max(1, whole(options.pageSize, 25)));
    const start = (page - 1) * pageSize;

    return { items: items.slice(start, start + pageSize), total, page, pageSize };
  }

  async getRecipientTimeline(organizationId: string, campaignId: string, recipientId: string, scopedIds: string[] | null = null) {
    await this.assertOwned(organizationId, campaignId);
    const [recipient] = await this.database.client
      .select({ id: campaignRecipients.id, employeeId: campaignRecipients.employeeId })
      .from(campaignRecipients)
      .where(and(eq(campaignRecipients.id, recipientId), eq(campaignRecipients.campaignId, campaignId)));
    if (!recipient || (scopedIds !== null && !scopedIds.includes(recipient.employeeId))) throw new NotFoundException('Destinataire introuvable.');

    const events = await this.database.client
      .select({ eventType: campaignEvents.eventType, occurredAt: campaignEvents.occurredAt })
      .from(campaignEvents)
      .where(and(eq(campaignEvents.campaignRecipientId, recipientId), eq(campaignEvents.organizationId, organizationId)))
      .orderBy(campaignEvents.occurredAt);

    return events;
  }

  async exportRecipientsCsv(organizationId: string, campaignId: string, scopedIds: string[] | null = null): Promise<string> {
    // Every recipient: the page size of a screen (100 at most) silently cut the export to its first 100 rows.
    const { items } = await this.getRecipients(organizationId, campaignId, { all: true, scopedIds });
    const header = ['Nom', 'Email', 'Statut', 'Ouvert', 'Cliqué', 'Page visitée', 'Identifiants compromis', 'Signalé', 'Comportement', 'Robustesse du mot de passe saisi', 'Dernière interaction'];
    // Names and addresses come from imports and directory syncs: every cell goes through the formula-injection guard.
    const escape = (value: string) => csvCell(value);
    const lines = [header.map(escape).join(',')];
    for (const item of items) {
      lines.push(
        [
          item.name,
          item.email,
          item.status,
          item.opened ? 'Oui' : 'Non',
          item.clicked ? 'Oui' : 'Non',
          item.visited ? 'Oui' : 'Non',
          item.submitted ? 'Oui' : 'Non',
          item.reported ? 'Oui' : 'Non',
          item.badge,
          item.passwordStrength ?? '',
          item.lastInteractionAt ?? '',
        ]
          .map(String)
          .map(escape)
          .join(','),
      );
    }
    return lines.join('\r\n');
  }

  /** Never trusts the caller's list of IDs to already belong to this org — `recipientFlags`
   * inner-joins on organizationId, so any forged/foreign campaign ID silently contributes zero
   * rows instead of leaking another tenant's data.
   *
   * Returns the same shape a single-campaign report exposes (funnel + kpis + behaviorBreakdown),
   * minus narrative/insights — those read naturally for one campaign but need a "previous
   * campaign" of their own to mean anything, which doesn't fit a side-by-side comparison of an
   * arbitrary set. `scenario`/`objective` ride along so a comparison view can explain *why* two
   * campaigns differ (different pretext, different goal), not just *that* they do. */
  /** With `employeeIds`, each campaign's figures are those people's only, and a campaign none of them received is left out. */
  /** `limit`: how many of `campaignIds` to compare (`null`: all of them) — callers that cap say so to their users; nothing is
   * dropped silently here. Results follow the order of `campaignIds`. */
  async compareCampaigns(organizationId: string, campaignIds: string[], limit: number | null = 10, employeeIds?: string[]) {
    const boundedIds = limit === null ? campaignIds : campaignIds.slice(0, limit);
    if (boundedIds.length === 0) return [];
    const meta = await this.campaignMeta(organizationId, boundedIds);
    const rows = await this.recipientFlags(organizationId, meta.map((c) => c.id), employeeIds);
    return comparisonOf(meta, rows, Boolean(employeeIds), await this.scenariosOf(meta));
  }

  /** The organisation's campaigns among `campaignIds`, in that order (a foreign or unknown id is simply absent). */
  private async campaignMeta(organizationId: string, campaignIds: string[]): Promise<CampaignMeta[]> {
    if (campaignIds.length === 0) return [];
    const rows = await this.database.client
      .select({
        id: campaigns.id,
        name: campaigns.name,
        status: campaigns.status,
        objective: campaigns.objective,
        startedAt: campaigns.startedAt,
        completedAt: campaigns.completedAt,
        scenarioVersionId: campaigns.scenarioVersionId,
        landingPageTemplateId: campaigns.landingPageTemplateId,
      })
      .from(campaigns)
      .where(and(inArray(campaigns.id, campaignIds), eq(campaigns.organizationId, organizationId)));
    const position = new Map(campaignIds.map((id, index) => [id, index]));
    return rows.sort((x, y) => (position.get(x.id) ?? 0) - (position.get(y.id) ?? 0));
  }

  private async scenariosOf(meta: CampaignMeta[]): Promise<Map<string, ScenarioFacts>> {
    const scenarioIds = [...new Set(meta.map((c) => c.scenarioVersionId).filter((id): id is string => Boolean(id)))];
    const scenarioRows = scenarioIds.length > 0
      ? await this.database.client
          .select({ id: scenarioVersions.id, name: scenarioVersions.name, category: scenarioVersions.category, difficulty: scenarioVersions.difficulty, subject: scenarioVersions.subject, senderName: scenarioVersions.senderName, redFlags: scenarioVersions.redFlags })
          .from(scenarioVersions)
          .where(inArray(scenarioVersions.id, scenarioIds))
      : [];
    return new Map(scenarioRows.map((row) => [row.id, scenarioFactsOf(row)]));
  }

  async behaviorBreakdown(organizationId: string, campaignIds: string[], employeeIds?: string[]) {
    const rows = await this.recipientFlags(organizationId, campaignIds, employeeIds);
    return computeBehaviorBreakdown(rows);
  }

  /** Backs the "score evolution" chart: one point per completed campaign. Without `scope`, the campaigns completed in range
   * (the dashboard); with `scope.campaignIds`, the completed ones among exactly those campaigns — the Reports page passes the
   * campaigns its other blocks show — and `scope.employeeIds` restricts each score to those people. A campaign none of them
   * received has no point. */
  async scoreTrend(organizationId: string, from: Date, to: Date, scope: { campaignIds?: string[]; employeeIds?: string[] } = {}) {
    if (scope.campaignIds && scope.campaignIds.length === 0) return [];
    const completed = await this.database.client
      .select({ id: campaigns.id, name: campaigns.name, completedAt: campaigns.completedAt })
      .from(campaigns)
      .where(and(
        eq(campaigns.organizationId, organizationId),
        eq(campaigns.status, 'COMPLETED'),
        scope.campaignIds ? inArray(campaigns.id, scope.campaignIds) : between(campaigns.completedAt, from, to),
      ))
      .orderBy(campaigns.completedAt);

    if (completed.length === 0) return [];

    const rows = await this.recipientFlags(organizationId, completed.map((c) => c.id), scope.employeeIds);
    return scoreTrendOf(completed.map((c) => ({ ...c, status: 'COMPLETED' as const })), rows, Boolean(scope.employeeIds));
  }
}

/** What a report may say about the lure of a campaign — the FROZEN scenario version (a renamed scenario never relabels a past
 * campaign). `subject` has its merge fields neutralised: a report never carries a recipient's name. */
export type ScenarioFacts = { name: string; category: string; difficulty: string; subject: string; senderName: string; redFlags: string[] };

const MERGE_FIELD = /\{\{[^}]*\}\}|\[\[[^\]]*\]\]|%[A-Za-z_]+%/g;

export function scenarioFactsOf(row: { name: string; category: string; difficulty: string; subject: string; senderName: string; redFlags: unknown }): ScenarioFacts {
  const flags = Array.isArray(row.redFlags) ? row.redFlags : [];
  return {
    name: row.name,
    category: row.category,
    difficulty: row.difficulty,
    subject: String(row.subject ?? '').replace(MERGE_FIELD, '[…]').trim(),
    senderName: String(row.senderName ?? '').replace(MERGE_FIELD, '[…]').trim(),
    redFlags: flags.map((f) => (typeof f === 'string' ? f : typeof (f as { text?: unknown })?.text === 'string' ? (f as { text: string }).text : typeof (f as { label?: unknown })?.label === 'string' ? (f as { label: string }).label : '')).map((t) => t.trim()).filter(Boolean),
  };
}

type CampaignMeta = {
  id: string; name: string; status: (typeof campaigns.$inferSelect)['status']; objective?: (typeof campaigns.$inferSelect)['objective'];
  startedAt?: Date | null; completedAt: Date | null; scenarioVersionId?: string | null; landingPageTemplateId?: string | null;
};

function byCampaignId(rows: RecipientFlagsRow[]) {
  const byCampaign = new Map<string, RecipientFlagsRow[]>();
  for (const row of rows) {
    const bucket = byCampaign.get(row.campaignId) ?? [];
    bucket.push(row);
    byCampaign.set(row.campaignId, bucket);
  }
  return byCampaign;
}

/** KPIs, funnel and participants of a set of recipient rows — the one formula of every report. */
function aggregateOf(rows: RecipientFlagsRow[]) {
  const funnel = buildFunnel(rows);
  const kpis = buildKpis(rows);
  const participantCount = new Set(rows.map((r) => r.employeeId).filter(Boolean)).size;
  return { funnel: funnel.steps, kpis, participantCount };
}

/** One row per campaign (in `meta` order); with a people scope, only campaigns that reached them. */
function comparisonOf(meta: CampaignMeta[], rows: RecipientFlagsRow[], scoped: boolean, scenarioById: Map<string, ScenarioFacts>) {
  const byCampaign = byCampaignId(rows);
  return meta.filter((campaign) => !scoped || byCampaign.has(campaign.id)).map((campaign) => {
    const campaignRows = byCampaign.get(campaign.id) ?? [];
    const funnel = buildFunnel(campaignRows);
    const kpis = buildKpis(campaignRows);
    return {
      campaignId: campaign.id,
      name: campaign.name,
      status: campaign.status,
      objective: campaign.objective,
      startedAt: campaign.startedAt,
      completedAt: campaign.completedAt,
      scenario: campaign.scenarioVersionId ? scenarioById.get(campaign.scenarioVersionId) ?? null : null,
      /** Whether the campaign had a page to type on: without one, no submission can exist and its rate says nothing. */
      hasLandingPage: Boolean(campaign.landingPageTemplateId),
      funnel: funnel.steps,
      behaviorBreakdown: computeBehaviorBreakdown(campaignRows),
      kpis,
    };
  });
}

/** Score of each COMPLETED campaign, in completion order; with a people scope, only those that were sent to them. */
function scoreTrendOf(meta: CampaignMeta[], rows: RecipientFlagsRow[], scoped: boolean) {
  const byCampaign = byCampaignId(rows);
  return meta
    .filter((c) => c.status === 'COMPLETED')
    .sort((x, y) => (x.completedAt?.getTime() ?? 0) - (y.completedAt?.getTime() ?? 0))
    .filter((c) => !scoped || byCampaign.get(c.id)?.some((r) => r.sent))
    .map((c) => ({ campaignId: c.id, name: c.name, date: c.completedAt, score: buildKpis(byCampaign.get(c.id) ?? []).awarenessScore }));
}
