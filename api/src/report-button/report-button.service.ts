import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { and, desc, eq, gte, isNull, sql } from 'drizzle-orm';
import { DatabaseService } from '../db/database.service';
import { employees, realPhishingReports, reportButtonKeys } from '../db/schema';
import { generateSecureToken, hashToken } from '../common/tokens';
import { decryptSecret, encryptSecret } from '../common/crypto';
import { GamificationService } from '../gamification/gamification.service';
import { isVerdict, realReportMessageKey, verdictEffect, type RealReportVerdict } from './real-report-verdict';
import { TrackingService } from '../campaigns/tracking.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { groupKeys, realReportTitle } from '../notifications/notification-rules';
import { ReportPhishingDto } from './dto';

/** What a person is told when the add-in carries no valid organisation key (an installation older than the key, or a forged request). */
export const UNKEYED_REPORT_MESSAGE = 'Ce bouton doit être mis à jour par votre service informatique : le signalement n’a pas pu être transmis. Transférez le message suspect à votre équipe sécurité.';
const REPORT_KEY_PURPOSE = 'report-button';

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
    // A simulation is recognised by its own tracking token (a secret carried by the message itself): no organisation key needed.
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

    // A real phishing report counts only with the organisation's key (report-button/key): without it, nothing says which organisation it
    // is for, and anybody on the Internet could file reports — and the notifications that go with them — in the name of any employee
    // whose address they know. Nothing is stored; the person is told to forward the message instead (an outdated installation).
    const organizationId = input.reportKey ? await this.organizationForKey(input.reportKey) : null;
    if (!organizationId) {
      return { isSimulation: false, message: UNKEYED_REPORT_MESSAGE };
    }
    await this.recordRealReport(organizationId, input);
    return {
      isSimulation: false,
      message: 'Signalement transmis à votre équipe sécurité. Merci pour votre vigilance.',
    };
  }

  // --- The organisation's key ---------------------------------------------------------------------------------------------------------

  private async organizationForKey(key: string): Promise<string | null> {
    if (!/^[A-Za-z0-9_-]{20,200}$/.test(key)) return null;
    const [row] = await this.database.client.select({ organizationId: reportButtonKeys.organizationId }).from(reportButtonKeys).where(eq(reportButtonKeys.keyHash, hashToken(key)));
    return row?.organizationId ?? null;
  }

  /** The key to paste into the add-ins (created the first time it is asked for). */
  async installationKey(organizationId: string): Promise<{ key: string; createdAt: Date }> {
    const [row] = await this.database.client.select().from(reportButtonKeys).where(eq(reportButtonKeys.organizationId, organizationId));
    if (row) return { key: decryptSecret(row.keyEncrypted, REPORT_KEY_PURPOSE), createdAt: row.createdAt };
    const key = generateSecureToken();
    const [created] = await this.database.client
      .insert(reportButtonKeys)
      .values({ organizationId, keyHash: hashToken(key), keyEncrypted: encryptSecret(key, REPORT_KEY_PURPOSE) })
      // Two first visits at the same time: the one that lost reads the winner's key.
      .onConflictDoNothing()
      .returning();
    if (!created) return this.installationKey(organizationId);
    return { key, createdAt: created.createdAt };
  }

  /** A new key: the add-ins installed with the old one stop being accepted for real reports until they are updated. */
  async rotateInstallationKey(organizationId: string): Promise<{ key: string; createdAt: Date }> {
    const key = generateSecureToken();
    const createdAt = new Date();
    await this.database.client
      .insert(reportButtonKeys)
      .values({ organizationId, keyHash: hashToken(key), keyEncrypted: encryptSecret(key, REPORT_KEY_PURPOSE), createdAt })
      .onConflictDoUpdate({ target: reportButtonKeys.organizationId, set: { keyHash: hashToken(key), keyEncrypted: encryptSecret(key, REPORT_KEY_PURPOSE), createdAt } });
    return { key, createdAt };
  }

  private async recordRealReport(organizationId: string, input: ReportPhishingDto) {
    const normalizedEmail = input.reporterEmail.trim().toLowerCase();

    // The organisation comes from the key; the person, from the address, among THAT organisation's people only. An address it does not
    // know (an alias, a shared mailbox) still files the report for the organisation, attributed to nobody.
    const [employee] = await this.database.client
      .select({ id: employees.id })
      .from(employees)
      .where(and(eq(employees.organizationId, organizationId), eq(employees.email, normalizedEmail), isNull(employees.deletedAt)))
      .limit(1);

    // The endpoint has no login (the add-in has none): the same person reporting the same message again, or flooding it, adds nothing.
    if (await this.isRepeat(organizationId, normalizedEmail, input)) return;

    const [report] = await this.database.client
      .insert(realPhishingReports)
      .values({
        organizationId,
        employeeId: employee?.id ?? null,
        reporterEmail: normalizedEmail,
        subject: input.subject,
        senderEmail: input.senderEmail,
        messageId: input.messageId,
        source: input.source ?? 'OTHER',
      })
      .returning({ id: realPhishingReports.id });

    await this.audit.record({
      organizationId,
      actorEmail: normalizedEmail,
      action: 'REAL_PHISHING_REPORTED',
      resourceType: 'real_phishing_report',
      resourceId: report.id,
    });
    // The same message reported by several people is ONE notification with a count (the triage page groups them the same way).
    const messageKey = realReportMessageKey({ messageId: input.messageId ?? null, senderEmail: input.senderEmail ?? null, subject: input.subject ?? null });
    await this.notifications.notifyUsersWithPermission(organizationId, 'reports.view', {
      type: 'REAL_PHISHING_REPORT',
      title: realReportTitle(input.subject),
      body: `Signalé par ${normalizedEmail}`,
      link: '/phishing-reports',
      groupKey: groupKeys.realReport(organizationId, messageKey, report.id),
      regroupBody: '{count} personnes ont signalé ce message.',
    });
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
