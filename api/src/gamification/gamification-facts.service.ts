import { Injectable } from '@nestjs/common';
import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { campaignEvents, campaignRecipients, campaigns, employees, learningSessions, organizations, realPhishingReports, scenarioVersions, trainingAssignments } from '../db/schema';
import { safeTimeZone } from '../common/zoned-time';
import { observationDaysOf } from '../reports/campaign-report-timing';
import type { Difficulty, Exposure, RealReportFact, TrainingItem } from './engine';
import { realReportMessageKey } from '../report-button/real-report-verdict';

export interface EmployeeHistory {
  exposures: Exposure[];
  trainings: TrainingItem[];
  /** Real phishings this person reported that the security team confirmed (report-button triage). */
  realReports?: RealReportFact[];
  /** The organisation's time zone: weeks (caps, challenges) and days are cut in it (UTC when absent). */
  timeZone?: string;
}

const KNOWN_CATEGORIES = new Set(['Identity', 'Finance', 'HR', 'Collaboration', 'Cloud', 'IT', 'Documents', 'General']);
const DIFFICULTIES = new Set(['EASY', 'MEDIUM', 'HARD', 'EXPERT']);
/** Interaction with the simulation (the same notion of "failure" as the Human Risk engine: click, visit, form). */
const FAILURE_EVENTS = ['CLICKED', 'VISITED', 'FORM_SUBMITTED'] as const;

/**
 * Loads the recorded behavioural facts the XP/badge engine derives everything from. Read-only, tenant-scoped on EVERY
 * query (organization_id on the campaign, the events and the employee), so an id from another tenant yields nothing.
 */
@Injectable()
export class GamificationFactsService {
  constructor(private readonly database: DatabaseService) {}

  /** History of one employee (or of every active employee of the organisation when `employeeId` is omitted). */
  async load(organizationId: string, employeeId?: string): Promise<Map<string, EmployeeHistory>> {
    const db = this.database.client;
    const employeeFilter = employeeId ? eq(campaignRecipients.employeeId, employeeId) : undefined;

    const recipients = await db
      .select({
        id: campaignRecipients.id, employeeId: campaignRecipients.employeeId, campaignId: campaigns.id, status: campaigns.status,
        sentAt: campaignRecipients.sentAt, startedAt: campaigns.startedAt, createdAt: campaignRecipients.createdAt, observationDays: campaigns.observationDays,
        difficulty: scenarioVersions.difficulty, category: scenarioVersions.category,
      })
      .from(campaignRecipients)
      .innerJoin(campaigns, eq(campaigns.id, campaignRecipients.campaignId))
      .innerJoin(employees, eq(employees.id, campaignRecipients.employeeId))
      .leftJoin(scenarioVersions, eq(scenarioVersions.id, campaigns.scenarioVersionId))
      .where(and(eq(campaigns.organizationId, organizationId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), employeeFilter));

    const events = await db
      .select({
        recipientId: campaignEvents.campaignRecipientId,
        eventType: campaignEvents.eventType,
        first: sql<Date>`min(${campaignEvents.occurredAt})`.mapWith((v) => new Date(v as string)),
      })
      .from(campaignEvents)
      .innerJoin(campaignRecipients, eq(campaignRecipients.id, campaignEvents.campaignRecipientId))
      .where(and(eq(campaignEvents.organizationId, organizationId), inArray(campaignEvents.eventType, ['REPORTED', ...FAILURE_EVENTS]), employeeFilter))
      .groupBy(campaignEvents.campaignRecipientId, campaignEvents.eventType);
    const byRecipient = new Map<string, { reportedAt?: Date; failed: boolean }>();
    for (const e of events) {
      if (!e.recipientId) continue;
      const entry = byRecipient.get(e.recipientId) ?? { failed: false };
      if (e.eventType === 'REPORTED') entry.reportedAt = e.first;
      else entry.failed = true;
      byRecipient.set(e.recipientId, entry);
    }

    const [org] = await db.select({ timezone: organizations.timezone }).from(organizations).where(eq(organizations.id, organizationId));
    const timeZone = safeTimeZone(org?.timezone);
    const out = new Map<string, EmployeeHistory>();
    const bucket = (id: string) => {
      let h = out.get(id);
      if (!h) out.set(id, (h = { exposures: [], trainings: [], realReports: [], timeZone }));
      return h;
    };

    // A simulation only counts as "passed with no click" once people had time to react: a campaign is COMPLETED as soon as its
    // e-mails are sent, so "completed" alone would reward a message nobody had opened yet (and the XP journal never takes it back
    // if they click later). Same observation window as the end-of-campaign report e-mail.
    const now = Date.now();
    for (const r of recipients) {
      const ev = byRecipient.get(r.id);
      // A recipient nothing was ever sent to and who did nothing is not an exposure.
      if (!r.sentAt && !ev) continue;
      const difficulty = (DIFFICULTIES.has(r.difficulty ?? '') ? r.difficulty : 'MEDIUM') as Difficulty;
      bucket(r.employeeId).exposures.push({
        id: r.id, campaignId: r.campaignId, difficulty,
        category: KNOWN_CATEGORIES.has(r.category ?? '') ? (r.category as string) : 'General',
        at: ev?.reportedAt ?? r.sentAt ?? r.startedAt ?? r.createdAt,
        campaignCompleted: r.status === 'COMPLETED' && (r.sentAt ?? r.startedAt ?? r.createdAt).getTime() <= now - observationDaysOf(r) * 86_400_000,
        failed: ev?.failed ?? false,
        reported: Boolean(ev?.reportedAt),
      });
    }

    const trainings = await db
      .select({ id: trainingAssignments.id, employeeId: trainingAssignments.employeeId, trainingId: trainingAssignments.trainingId, completedAt: trainingAssignments.completedAt, score: trainingAssignments.score })
      .from(trainingAssignments)
      .innerJoin(employees, eq(employees.id, trainingAssignments.employeeId))
      .where(and(eq(trainingAssignments.organizationId, organizationId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(trainingAssignments.status, 'COMPLETED'), sql`${trainingAssignments.completedAt} is not null`, employeeId ? eq(trainingAssignments.employeeId, employeeId) : undefined));
    for (const t of trainings) bucket(t.employeeId).trainings.push({ id: t.id, kind: 'TRAINING', key: t.trainingId, completedAt: t.completedAt!, score: t.score });

    const learnings = await db
      .select({ id: learningSessions.id, employeeId: learningSessions.employeeId, campaignId: learningSessions.campaignId, completedAt: learningSessions.completedAt })
      .from(learningSessions)
      .innerJoin(employees, eq(employees.id, learningSessions.employeeId))
      .where(and(eq(learningSessions.organizationId, organizationId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), sql`${learningSessions.completedAt} is not null`, employeeId ? eq(learningSessions.employeeId, employeeId) : undefined));
    for (const l of learnings) bucket(l.employeeId).trainings.push({ id: l.id, kind: 'LEARNING', key: `learning:${l.campaignId}`, completedAt: l.completedAt!, score: null });

    // Real phishings confirmed by the security team. Tenant-scoped twice (the report AND the person), like every query above.
    const realReports = await db
      .select({ id: realPhishingReports.id, employeeId: realPhishingReports.employeeId, qualifiedAt: realPhishingReports.qualifiedAt, messageId: realPhishingReports.messageId, senderEmail: realPhishingReports.senderEmail, subject: realPhishingReports.subject })
      .from(realPhishingReports)
      .innerJoin(employees, eq(employees.id, realPhishingReports.employeeId))
      .where(and(eq(realPhishingReports.organizationId, organizationId), eq(employees.organizationId, organizationId), isNull(employees.deletedAt), eq(realPhishingReports.verdict, 'CONFIRMED_PHISHING'), sql`${realPhishingReports.qualifiedAt} is not null`, employeeId ? eq(realPhishingReports.employeeId, employeeId) : undefined));
    for (const r of realReports) {
      if (!r.employeeId || !r.qualifiedAt) continue;
      bucket(r.employeeId).realReports!.push({ id: r.id, qualifiedAt: r.qualifiedAt, messageKey: realReportMessageKey(r) });
    }

    return out;
  }
}
