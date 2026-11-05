import { Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gt, gte, inArray, isNotNull, isNull, lt, ne, sql, type SQL } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignRecipients, campaigns, employees, realPhishingReports, trainingAssignments, trainingModules } from '../db/schema';

/** A campaign as the "À faire" list names it — `sent`/`recipients` counted on the reader's people only when scoped. */
export type AttentionCampaign = { id: string; name: string; sent: number; recipients: number };

/**
 * Everything "À faire maintenant" needs, already counted: the page used to download EVERY campaign, every course and every real
 * report to derive five lines from them. Bounded whatever the organisation's history (counts, at most 2 named items per kind).
 */
export type AttentionFacts = {
  failed: { count: number; names: string[] };
  paused: { count: number; top: AttentionCampaign[] };
  sending: AttentionCampaign[];
  nextScheduled: { id: string; name: string; scheduledAt: string } | null;
  drafts: number;
  /** Something is running, queued or scheduled: no "launch your drafts" nudge then. */
  activeOrScheduled: boolean;
  /** No campaign at all and no course of the organisation's own: the "getting started" card instead of the list. */
  nothingStarted: boolean;
  /** Real reports still waiting for a verdict (null when the reader may not see reports — filled per reader). */
  realReportsToQualify: { count: number; oldestAt: string | null } | null;
};

@Injectable()
export class DashboardRepository {
  constructor(private readonly database: DatabaseService) {}

  /** The training assignments created in [from, to) and how many are completed — the dashboard's training figures (every
   * campaign figure comes from ReportsService.getOverview, the Reports page's calculation). `rate` in % (0–100).
   * `employeeIds`: those people's assignments only (a membership limited to some groups). */
  async trainingCompletionForRange(organizationId: string, from: Date, to: Date, employeeIds?: string[]): Promise<{ assigned: number; completed: number; rate: number }> {
    if (employeeIds && employeeIds.length === 0) return { assigned: 0, completed: 0, rate: 0 };
    const [row] = await this.database.client
      .select({
        assigned: sql<number>`count(*)`,
        completed: sql<number>`count(*) filter (where ${trainingAssignments.status} = 'COMPLETED')`,
      })
      .from(trainingAssignments)
      .where(and(eq(trainingAssignments.organizationId, organizationId), gte(trainingAssignments.createdAt, from), lt(trainingAssignments.createdAt, to), employeeIds ? inArray(trainingAssignments.employeeId, employeeIds) : undefined));
    const assigned = Number(row?.assigned ?? 0);
    const completed = Number(row?.completed ?? 0);
    return { assigned, completed, rate: assigned > 0 ? Math.round((completed / assigned) * 100) : 0 };
  }

  /** Courses overdue right now: a due date in the past and not completed (the definition of trainingAssignments.dueAt, as
   * on the employee portal) — for active people (`employeeIds`: the reader's groups). Not period-bound: a delay is a state. */
  async overdueTrainings(organizationId: string, employeeIds?: string[], now = new Date()): Promise<number> {
    if (employeeIds && employeeIds.length === 0) return 0;
    const [row] = await this.database.client
      .select({ total: sql<number>`count(*)` })
      .from(trainingAssignments)
      .innerJoin(employees, and(eq(employees.id, trainingAssignments.employeeId), eq(employees.organizationId, organizationId)))
      .where(and(
        eq(trainingAssignments.organizationId, organizationId), ne(trainingAssignments.status, 'COMPLETED'), isNotNull(trainingAssignments.dueAt), lt(trainingAssignments.dueAt, now),
        eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), employeeIds ? inArray(trainingAssignments.employeeId, employeeIds) : undefined,
      ));
    return Number(row?.total ?? 0);
  }

  /** Coverage: of the active people (`employeeIds`: those in the reader's groups), how many received at least one simulation
   * SENT in [from, to) — whether or not its results are final yet. Answers "is the whole company being tested?". */
  async coverageForRange(organizationId: string, from: Date, to: Date, employeeIds?: string[]): Promise<{ population: number; tested: number }> {
    if (employeeIds && employeeIds.length === 0) return { population: 0, tested: 0 };
    const tested = this.database.client
      .selectDistinct({ id: campaignRecipients.employeeId })
      .from(campaignRecipients)
      .innerJoin(campaigns, and(eq(campaigns.id, campaignRecipients.campaignId), eq(campaigns.organizationId, organizationId)))
      .where(and(isNotNull(campaignRecipients.sentAt), gte(campaignRecipients.sentAt, from), lt(campaignRecipients.sentAt, to)));
    const [row] = await this.database.client
      .select({
        population: sql<number>`count(*)`,
        tested: sql<number>`count(*) filter (where ${inArray(employees.id, tested)})`,
      })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.status, 'ACTIVE'), isNull(employees.deletedAt), employeeIds ? inArray(employees.id, employeeIds) : undefined));
    return { population: Number(row?.population ?? 0), tested: Number(row?.tested ?? 0) };
  }

  /** `employeeIds`: only the campaigns that reached at least one of those people (a membership limited to some groups). */
  private reaching(organizationId: string, employeeIds?: string[]): SQL[] {
    const conditions = [eq(campaigns.organizationId, organizationId)];
    if (employeeIds) {
      conditions.push(inArray(campaigns.id, this.database.client.selectDistinct({ id: campaignRecipients.campaignId }).from(campaignRecipients).where(inArray(campaignRecipients.employeeId, employeeIds))));
    }
    return conditions;
  }

  /** The `limit` most recent campaigns (the campaign list's order: newest first) — read as such, never the whole list. */
  async recentCampaigns(organizationId: string, employeeIds?: string[], limit = 5) {
    if (employeeIds && employeeIds.length === 0) return [];
    return this.database.client
      .select({ id: campaigns.id, name: campaigns.name, status: campaigns.status, completedAt: campaigns.completedAt, createdAt: campaigns.createdAt, observationDays: campaigns.observationDays })
      .from(campaigns)
      // Drafts have no results to show and are already counted in "À faire" ("N brouillons prêts à lancer"): the list keeps
      // its five rows for campaigns that were actually scheduled or sent.
      .where(and(...this.reaching(organizationId, employeeIds), ne(campaigns.status, 'DRAFT')))
      .orderBy(desc(campaigns.createdAt))
      .limit(limit);
  }

  /** Campaigns in `statuses`, newest first, with how many e-mails went out (on the reader's people only when scoped). */
  private async campaignsWithProgress(organizationId: string, statuses: Array<(typeof campaigns.$inferSelect)['status']>, employeeIds: string[] | undefined, limit: number): Promise<AttentionCampaign[]> {
    const rows = await this.database.client
      .select({
        id: campaigns.id,
        name: campaigns.name,
        recipients: sql<number>`count(${campaignRecipients.id})`,
        sent: sql<number>`count(${campaignRecipients.id}) filter (where ${campaignRecipients.sentAt} is not null)`,
      })
      .from(campaigns)
      .leftJoin(campaignRecipients, and(eq(campaignRecipients.campaignId, campaigns.id), employeeIds ? inArray(campaignRecipients.employeeId, employeeIds) : undefined))
      .where(and(...this.reaching(organizationId, employeeIds), inArray(campaigns.status, statuses)))
      .groupBy(campaigns.id)
      .orderBy(desc(campaigns.createdAt))
      .limit(limit);
    return rows.map((r) => ({ id: r.id, name: r.name, recipients: Number(r.recipients), sent: Number(r.sent) }));
  }

  /** Real reports still waiting for a verdict — the organisation's whole triage queue, whatever their age. */
  async realReportsToQualify(organizationId: string): Promise<{ count: number; oldestAt: string | null }> {
    const [row] = await this.database.client
      .select({ count: sql<number>`count(*)`, oldestAt: sql<Date | null>`min(${realPhishingReports.createdAt})` })
      .from(realPhishingReports)
      .where(and(eq(realPhishingReports.organizationId, organizationId), eq(realPhishingReports.verdict, 'PENDING')));
    const oldest = row?.oldestAt ? new Date(row.oldestAt) : null;
    return { count: Number(row?.count ?? 0), oldestAt: oldest ? oldest.toISOString() : null };
  }

  async attentionFacts(organizationId: string, employeeIds?: string[], now = new Date()): Promise<Omit<AttentionFacts, 'realReportsToQualify'>> {
    if (employeeIds && employeeIds.length === 0) {
      return { failed: { count: 0, names: [] }, paused: { count: 0, top: [] }, sending: [], nextScheduled: null, drafts: 0, activeOrScheduled: false, nothingStarted: false };
    }
    const scope = this.reaching(organizationId, employeeIds);
    const [byStatus, failed, paused, sending, [next], [ownCourses]] = await Promise.all([
      this.database.client.select({ status: campaigns.status, total: sql<number>`count(*)` }).from(campaigns).where(and(...scope)).groupBy(campaigns.status),
      this.database.client.select({ name: campaigns.name }).from(campaigns).where(and(...scope, eq(campaigns.status, 'FAILED'))).orderBy(desc(campaigns.createdAt)).limit(2),
      this.campaignsWithProgress(organizationId, ['PAUSED'], employeeIds, 2),
      this.campaignsWithProgress(organizationId, ['RUNNING', 'QUEUED'], employeeIds, 2),
      this.database.client.select({ id: campaigns.id, name: campaigns.name, scheduledAt: campaigns.scheduledAt }).from(campaigns)
        .where(and(...scope, eq(campaigns.status, 'SCHEDULED'), gt(campaigns.scheduledAt, now))).orderBy(asc(campaigns.scheduledAt)).limit(1),
      this.database.client.select({ total: sql<number>`count(*)` }).from(trainingModules)
        .where(and(eq(trainingModules.organizationId, organizationId), eq(trainingModules.scope, 'ORGANIZATION'), ne(trainingModules.status, 'ARCHIVED'))),
    ]);
    const count = (...statuses: string[]) => byStatus.filter((r) => statuses.includes(r.status)).reduce((sum, r) => sum + Number(r.total), 0);
    const totalCampaigns = byStatus.reduce((sum, r) => sum + Number(r.total), 0);
    return {
      failed: { count: count('FAILED'), names: failed.map((f) => f.name) },
      paused: { count: count('PAUSED'), top: paused },
      sending,
      nextScheduled: next?.scheduledAt ? { id: next.id, name: next.name, scheduledAt: next.scheduledAt.toISOString() } : null,
      drafts: count('DRAFT'),
      activeOrScheduled: count('RUNNING', 'QUEUED', 'SCHEDULED') > 0,
      // A limited reader's "nothing" is only theirs to judge on their campaigns; the organisation's own courses count either way.
      nothingStarted: totalCampaigns === 0 && Number(ownCourses?.total ?? 0) === 0,
    };
  }
}
