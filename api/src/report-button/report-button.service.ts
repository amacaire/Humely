import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employees, realPhishingReports } from '../db/schema';
import { GamificationService } from '../gamification/gamification.service';
import { isVerdict, realReportMessageKey, verdictEffect, type RealReportVerdict } from './real-report-verdict';
import { TrackingService } from '../campaigns/tracking.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys, realReportTitle } from '../notifications/notification-rules';
import { ReportPhishingDto } from './dto';

/** One person cannot make more than this many real reports an hour: a flood is not a wave of colleagues. */
const MAX_REPORTS_PER_PERSON_PER_HOUR = 10;

@Injectable()
export class ReportButtonService {
  private readonly logger = new Logger(ReportButtonService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly trackingService: TrackingService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
    private readonly gamification: GamificationService,
  ) {}

  /** Always resolves — never throws — so the add-in can show a result to the employee no matter
   * what. Tries the simulation path first (a real token we recognize); falls back to recording a
   * genuine, unrecognized report otherwise. Response never reveals *why* a token didn't resolve
   * (expired vs. never valid vs. absent), matching this product's existing "never confirm/deny
   * resource details to an unauthenticated caller" posture. */
  async report(input: ReportPhishingDto) {
    if (input.reportToken) {
      try {
        const outcome = await this.trackingService.reportSuspicious(input.reportToken);
        if (!outcome.reported) {
          return { isSimulation: true, message: "Ce message faisait partie d'une simulation que vous avez déjà consultée : aucun nouveau signalement n'est nécessaire." };
        }
        return {
          isSimulation: true,
          message: "Bravo ! Ce message faisait partie d'une simulation de sensibilisation Humely. Votre vigilance a été enregistrée.",
        };
      } catch {
        // Not one of our tokens (or no longer resolvable) — fall through to the real-report path
        // below rather than surfacing an error to the employee.
      }
    }

    await this.recordRealReport(input);
    return {
      isSimulation: false,
      message: 'Signalement transmis à votre équipe sécurité. Merci pour votre vigilance.',
    };
  }

  private async recordRealReport(input: ReportPhishingDto) {
    const normalizedEmail = input.reporterEmail.trim().toLowerCase();

    // Best-effort org resolution only — employees.email is unique per organization, not globally, so the address alone never proves which
    // organisation the report is for. Exactly one organisation knows this person: the report is theirs. Several (a consultant, a person
    // in two companies) or none: the report is kept but belongs to nobody, and nobody is notified — guessing would hand one company's
    // report, with the reporter's address, to another.
    const matches = await this.database.client
      .select({ id: employees.id, organizationId: employees.organizationId })
      .from(employees)
      .where(and(eq(employees.email, normalizedEmail), isNull(employees.deletedAt)))
      .limit(3);
    const organisations = new Set(matches.map((m) => m.organizationId));
    const employee = organisations.size === 1 ? matches[0] : undefined;
    if (organisations.size > 1) this.logger.warn('Real phishing report from an address known to several organisations: not attributed');

    // The endpoint has no login (the add-in has none): the same person reporting the same message again, or flooding it, adds nothing.
    if (employee && (await this.isRepeat(employee.organizationId, normalizedEmail, input))) return;

    const [report] = await this.database.client
      .insert(realPhishingReports)
      .values({
        organizationId: employee?.organizationId ?? null,
        employeeId: employee?.id ?? null,
        reporterEmail: normalizedEmail,
        subject: input.subject,
        senderEmail: input.senderEmail,
        messageId: input.messageId,
        source: input.source ?? 'OTHER',
      })
      .returning({ id: realPhishingReports.id, organizationId: realPhishingReports.organizationId });

    if (report.organizationId) {
      await this.audit.record({
        organizationId: report.organizationId,
        actorEmail: normalizedEmail,
        action: 'REAL_PHISHING_REPORTED',
        resourceType: 'real_phishing_report',
        resourceId: report.id,
      });
      // The same message reported by several people is ONE notification with a count (the triage page groups them the same way).
      const messageKey = realReportMessageKey({ messageId: input.messageId ?? null, senderEmail: input.senderEmail ?? null, subject: input.subject ?? null });
      await this.notifications.notifyUsersWithPermission(report.organizationId, 'reports.view', {
        type: 'REAL_PHISHING_REPORT',
        title: realReportTitle(input.subject),
        body: `Signalé par ${normalizedEmail}`,
        link: '/phishing-reports',
        groupKey: groupKeys.realReport(report.organizationId, messageKey, report.id),
        regroupBody: '{count} personnes ont signalé ce message.',
      });
    } else {
      this.logger.warn(`Real phishing report from unrecognized reporter email: ${normalizedEmail}`);
    }
  }

  /** Already reported by this person within a day (same message), or a burst from one address: only the first counts. */
  private async isRepeat(organizationId: string, reporterEmail: string, input: ReportPhishingDto): Promise<boolean> {
    const day = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const hour = new Date(Date.now() - 60 * 60 * 1000);
    const sameMessage = input.messageId
      ? eq(realPhishingReports.messageId, input.messageId)
      : input.senderEmail && input.subject
        ? and(eq(realPhishingReports.senderEmail, input.senderEmail), eq(realPhishingReports.subject, input.subject))
        : undefined;
    const [again, burst] = await Promise.all([
      sameMessage
        ? this.database.client.select({ id: realPhishingReports.id }).from(realPhishingReports).where(and(eq(realPhishingReports.organizationId, organizationId), eq(realPhishingReports.reporterEmail, reporterEmail), gte(realPhishingReports.createdAt, day), sameMessage)).limit(1)
        : Promise.resolve([]),
      this.database.client.select({ n: sql<number>`count(*)` }).from(realPhishingReports).where(and(eq(realPhishingReports.organizationId, organizationId), eq(realPhishingReports.reporterEmail, reporterEmail), gte(realPhishingReports.createdAt, hour))),
    ]);
    return again.length > 0 || Number(burst[0]?.n ?? 0) >= MAX_REPORTS_PER_PERSON_PER_HOUR;
  }

  async list(organizationId: string) {
    const rows = await this.database.client
      .select({
        id: realPhishingReports.id, reporterEmail: realPhishingReports.reporterEmail, subject: realPhishingReports.subject, senderEmail: realPhishingReports.senderEmail,
        messageId: realPhishingReports.messageId, source: realPhishingReports.source, createdAt: realPhishingReports.createdAt, verdict: realPhishingReports.verdict,
        qualifiedAt: realPhishingReports.qualifiedAt, employeeMatched: sql<boolean>`${realPhishingReports.employeeId} is not null`,
        // Whether the reporter actually got Cyber League points for it (the weekly ceiling or a duplicate can leave a confirmed report unpaid).
        // Qualified explicitly: inside the subquery, an unqualified column would resolve against gamification_xp_events itself.
        pointsAwarded: sql<boolean>`exists (select 1 from gamification_xp_events x where x.organization_id = "real_phishing_reports"."organization_id" and x.event_type = 'REAL_PHISHING_REPORTED' and x.source_id = "real_phishing_reports"."id"::text)`,
      })
      .from(realPhishingReports)
      .where(eq(realPhishingReports.organizationId, organizationId))
      .orderBy(desc(realPhishingReports.createdAt))
      .limit(200);
    // Reports of the same message, so the triage screen can offer to qualify a whole wave at once.
    const keys = rows.map((r) => realReportMessageKey(r));
    const counts = new Map<string, number>();
    for (const key of keys) if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
    return rows.map((r, i) => ({ ...r, sameMessageCount: keys[i] ? counts.get(keys[i]!)! : 1 }));
  }

  /**
   * The security team's verdict on one real reported e-mail (and, on request, on the other still-to-qualify reports of the same
   * message). Only a CONFIRMED phishing earns the reporter Cyber League points — capped per week, the same message once, through
   * the one XP entry point (GamificationService.awardXP, which re-derives everything from the recorded facts). Moving a report
   * away from "confirmed" withdraws them. Tenant-scoped: a report of another organisation is a 404.
   */
  async qualify(organizationId: string, reportId: string, verdict: RealReportVerdict, actor: { userId: string; email: string }, applyToSameMessage = false) {
    const db = this.database.client;
    const [report] = await db.select().from(realPhishingReports).where(and(eq(realPhishingReports.id, reportId), eq(realPhishingReports.organizationId, organizationId)));
    if (!report) throw new NotFoundException('Signalement introuvable.');
    const targets = [report];
    const key = realReportMessageKey(report);
    if (applyToSameMessage && key) {
      const pending = await db.select().from(realPhishingReports).where(and(eq(realPhishingReports.organizationId, organizationId), eq(realPhishingReports.verdict, 'PENDING')));
      targets.push(...pending.filter((r) => r.id !== report.id && realReportMessageKey(r) === key));
    }
    let awarded = 0;
    for (const target of targets) {
      const before = isVerdict(target.verdict) ? target.verdict : 'PENDING';
      await db
        .update(realPhishingReports)
        .set({ verdict, qualifiedAt: verdict === 'PENDING' ? null : new Date(), qualifiedBy: verdict === 'PENDING' ? null : actor.userId })
        .where(and(eq(realPhishingReports.id, target.id), eq(realPhishingReports.organizationId, organizationId)));
      if (!target.employeeId) continue;
      const effect = verdictEffect(before, verdict);
      if (effect === 'AWARD') {
        const reward = await this.gamification.awardXP({ organizationId, employeeId: target.employeeId, eventType: 'REAL_PHISHING_REPORTED', sourceId: target.id });
        if (reward && reward.awards.some((a) => a.eventType === 'REAL_PHISHING_REPORTED')) awarded += 1;
      } else if (effect === 'WITHDRAW') {
        await this.gamification.withdrawRealReport(organizationId, target.employeeId, target.id);
      }
    }
    await this.audit.record({
      organizationId, actorEmail: actor.email, action: 'REAL_PHISHING_REPORT_QUALIFIED', resourceType: 'real_phishing_report', resourceId: report.id,
      metadata: { verdict, reports: targets.length, pointsAwarded: awarded },
    });
    return { updated: targets.length, pointsAwarded: awarded };
  }
}
