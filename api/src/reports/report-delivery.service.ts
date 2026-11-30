import { BadRequestException, ConflictException, Injectable, Logger } from '@nestjs/common';
import { and, desc, eq, gte, inArray, isNull, lt } from 'drizzle-orm';
import { EmailService } from '../campaigns/email.service';
import { EntitlementsService } from '../commercial/entitlements.service';
import { DatabaseService } from '../db/database.service';
import { organizations, reportDeliveries, reportSnapshots } from '../db/schema';
import { appBaseUrl } from '../training/course-invite.service';
import { safeTimeZone } from '../common/zoned-time';
import { deliveryErrorText, isRetryable, nextGeneration, RESEND_COOLDOWN_MS, RETRY_WINDOW_MS, STALE_PENDING_MS, recipientStates, recipientsToRetry, scheduleState, summarizeDelivery, type DeliveryRow, type RecipientState } from './report-delivery';
import { periodLabel } from './report-period';
import { renderReportReadyEmail } from './report-ready-email';
import { sanitizeReportSettings, type ReportSettings } from './report-settings';
import { ReportSnapshotsService } from './report-snapshots.service';
import type { ReportOverview } from './reports.service';

export type DeliveryTrigger = 'SCHEDULED' | 'RETRY' | 'MANUAL';
type Snapshot = typeof reportSnapshots.$inferSelect;

/**
 * The e-mailing of archived reports, with a memory. Every attempt to every recipient is a row (report_deliveries): who got the report, who did not and why — the page
 * reads it, and the retry pass reads it. A recipient is CLAIMED before the send (a partial unique index lets only one live row per report and recipient exist), so two
 * API instances or two overlapping runs can never mail the same person twice; a failure is recorded and retried a bounded number of times (report-delivery.ts).
 * Nothing is marked « sent » unless a mail server actually accepted the message.
 */
@Injectable()
export class ReportDeliveryService {
  private readonly logger = new Logger(ReportDeliveryService.name);

  constructor(
    private readonly database: DatabaseService,
    private readonly snapshots: ReportSnapshotsService,
    private readonly email: EmailService,
    private readonly entitlements: EntitlementsService,
  ) {}

  private get db() { return this.database.client; }

  private mailOf(snapshot: Snapshot, timeZone: string) {
    const overview = snapshot.overview as ReportOverview;
    return renderReportReadyEmail({
      orgName: overview.organization.name,
      reportName: snapshot.name,
      periodLabel: periodLabel(snapshot.periodType, snapshot.periodFrom, timeZone),
      clickRatePercent: overview.hasData ? Math.round(overview.kpis.clickRate.value * 100) : null,
      reportRatePercent: overview.hasData ? Math.round(overview.kpis.reportRate.value * 100) : null,
      awarenessScore: overview.hasData ? overview.kpis.awarenessScore.value : null,
      // The address of an archived report is permanent: e-mails already sent keep working.
      url: `${appBaseUrl()}/reports/archive/${snapshot.id}`,
    });
  }

  /** Mails `recipients` the report, one claimed attempt each. Returns how many were delivered and how many failed. Never throws for a mail failure: it is recorded. */
  async deliver(snapshot: Snapshot, recipients: string[], trigger: DeliveryTrigger): Promise<{ sent: number; failed: number; skipped: number }> {
    const timeZone = await this.snapshots.timeZoneOf(snapshot.organizationId);
    const mail = this.mailOf(snapshot, timeZone);
    // An attempt claimed long ago and never completed (the process died) must not block this report's recipients forever: it is closed as failed first.
    await this.db.update(reportDeliveries).set({ status: 'FAILED', completedAt: new Date(), error: 'Envoi interrompu avant sa fin.' })
      .where(and(eq(reportDeliveries.snapshotId, snapshot.id), eq(reportDeliveries.status, 'PENDING'), lt(reportDeliveries.attemptedAt, new Date(Date.now() - STALE_PENDING_MS))));
    let sent = 0; let failed = 0; let skipped = 0;
    for (const recipient of recipients) {
      // The claim: a live row (pending or delivered) for this person and report already exists → someone else is on it, or it was delivered.
      const [claim] = await this.db.insert(reportDeliveries).values({ organizationId: snapshot.organizationId, snapshotId: snapshot.id, recipient, trigger, status: 'PENDING' }).onConflictDoNothing().returning({ id: reportDeliveries.id });
      if (!claim) { skipped += 1; continue; }
      try {
        const result = await this.email.sendTransactional({ organizationId: snapshot.organizationId, to: recipient, subject: mail.subject, html: mail.html, text: mail.text });
        // « delivered: false » = no transport at all: nothing left the server. Never recorded as sent.
        if (!result.delivered) throw new Error('NO_TRANSPORT');
        await this.db.update(reportDeliveries).set({ status: 'SENT', completedAt: new Date(), error: null }).where(eq(reportDeliveries.id, claim.id));
        sent += 1;
      } catch (cause) {
        this.logger.warn(`reports: e-mail failed report=${snapshot.id} org=${snapshot.organizationId}: ${(cause as Error).message}`);
        await this.db.update(reportDeliveries).set({ status: 'FAILED', completedAt: new Date(), error: deliveryErrorText(cause) }).where(eq(reportDeliveries.id, claim.id));
        failed += 1;
      }
    }
    if (sent > 0) await this.snapshots.markEmailed(snapshot.id);
    return { sent, failed, skipped };
  }

  private async rowsOf(snapshotIds: string[]): Promise<Map<string, DeliveryRow[]>> {
    const map = new Map<string, DeliveryRow[]>();
    if (snapshotIds.length === 0) return map;
    const rows = await this.db.select({ snapshotId: reportDeliveries.snapshotId, recipient: reportDeliveries.recipient, status: reportDeliveries.status, attemptedAt: reportDeliveries.attemptedAt, error: reportDeliveries.error }).from(reportDeliveries).where(inArray(reportDeliveries.snapshotId, snapshotIds));
    for (const r of rows) { const list = map.get(r.snapshotId) ?? []; list.push(r); map.set(r.snapshotId, list); }
    return map;
  }

  /** The archive list, each report with where its delivery stands: for the CURRENT recipients, and, for reports made before deliveries were recorded, the date they were sent. */
  async listWithDelivery(organizationId: string) {
    const [list, settings] = await Promise.all([this.snapshots.list(organizationId), this.snapshots.getSettings(organizationId)]);
    const rows = await this.rowsOf(list.map((s) => s.id));
    const now = new Date();
    return list.map((s) => {
      const mine = rows.get(s.id) ?? [];
      const states = recipientStates(settings.recipients, mine, now);
      // Everyone who ever received it counts (a person removed from the list since still received it): the number is a fact about the past.
      const deliveredTo = new Set(mine.filter((r) => r.status === 'SENT').map((r) => r.recipient.toLowerCase())).size;
      return { ...s, delivery: { summary: summarizeDelivery(states, deliveredTo), deliveredTo, recipientsNow: settings.recipients.length, attempted: mine.length > 0, lastError: states.find((x) => x.state === 'failed')?.lastError ?? null, legacyEmailed: mine.length === 0 && s.emailedAt !== null } };
    });
  }

  /** Per-recipient detail for one report (people who may manage the settings only: it names the addresses). */
  async detail(organizationId: string, snapshotId: string): Promise<{ recipients: RecipientState[]; history: Array<{ recipient: string; status: string; trigger: string; error: string | null; attemptedAt: Date }> }> {
    await this.snapshots.get(organizationId, snapshotId);
    const [settings, history] = await Promise.all([
      this.snapshots.getSettings(organizationId),
      this.db.select({ recipient: reportDeliveries.recipient, status: reportDeliveries.status, trigger: reportDeliveries.trigger, error: reportDeliveries.error, attemptedAt: reportDeliveries.attemptedAt, snapshotId: reportDeliveries.snapshotId }).from(reportDeliveries).where(and(eq(reportDeliveries.snapshotId, snapshotId), eq(reportDeliveries.organizationId, organizationId))).orderBy(desc(reportDeliveries.attemptedAt)),
    ]);
    return { recipients: recipientStates(settings.recipients, history, new Date()), history: history.map(({ snapshotId: _id, ...h }) => h) };
  }

  /** « Renvoyer »: tries again the recipients who have not received this report. Someone who already got it is never mailed twice (the claim refuses). */
  async resend(organizationId: string, snapshotId: string, now = new Date()) {
    const snapshot = await this.snapshots.get(organizationId, snapshotId);
    const settings = await this.snapshots.getSettings(organizationId);
    if (settings.recipients.length === 0) throw new BadRequestException('Aucun destinataire n’est configuré : ajoutez-en dans la programmation de l’envoi.');
    const rows = (await this.rowsOf([snapshotId])).get(snapshotId) ?? [];
    const last = rows.reduce<Date | null>((m, r) => (m === null || r.attemptedAt > m ? r.attemptedAt : m), null);
    if (last && now.getTime() - last.getTime() < RESEND_COOLDOWN_MS) throw new ConflictException('Un envoi vient d’être tenté pour ce rapport : patientez une minute avant de recommencer.');
    const missing = recipientStates(settings.recipients, rows, now).filter((s) => s.state === 'failed' || s.state === 'none').map((s) => s.recipient);
    if (missing.length === 0) throw new ConflictException('Tous les destinataires ont déjà reçu ce rapport.');
    return this.deliver(snapshot, missing, 'MANUAL');
  }

  /**
   * The retry pass, run every hour after the generation: recent cron-generated reports whose delivery is incomplete (a refused mail, a mail server down, a restart between
   * generation and sending). Bounded by the attempt limit and the backoff (report-delivery.ts); organisations that switched the schedule off, lost their offer or have no
   * recipient any more are left alone.
   */
  async retryPending(now = new Date()): Promise<number> {
    const recent = await this.db
      .select()
      .from(reportSnapshots)
      .where(and(isNull(reportSnapshots.generatedBy), gte(reportSnapshots.createdAt, new Date(now.getTime() - RETRY_WINDOW_MS))));
    let retried = 0;
    const settingsOf = new Map<string, ReportSettings | null>();
    for (const snapshot of recent) {
      if (!isRetryable(snapshot, now)) continue;
      let settings = settingsOf.get(snapshot.organizationId);
      if (settings === undefined) {
        const [org] = await this.db.select({ s: organizations.reportSettings, active: organizations.isActive }).from(organizations).where(eq(organizations.id, snapshot.organizationId));
        const parsed = org?.active ? sanitizeReportSettings(org.s) : null;
        settings = parsed && scheduleState(parsed) === 'active' && (await this.entitlements.can(snapshot.organizationId, 'reports.archive')) ? parsed : null;
        settingsOf.set(snapshot.organizationId, settings);
      }
      if (!settings) continue;
      const rows = (await this.rowsOf([snapshot.id])).get(snapshot.id) ?? [];
      const due = recipientsToRetry(recipientStates(settings.recipients, rows, now), now);
      if (due.length === 0) continue;
      const result = await this.deliver(snapshot, due, rows.length === 0 ? 'SCHEDULED' : 'RETRY');
      retried += result.sent + result.failed;
    }
    return retried;
  }

  /** What the page says about the schedule: honest about whether anything will really be sent, when, to how many, and how the last report went. */
  async getSchedule(organizationId: string, now = new Date()) {
    const [settings, timeZone, entitled, last] = await Promise.all([
      this.snapshots.getSettings(organizationId),
      this.snapshots.timeZoneOf(organizationId),
      this.entitlements.can(organizationId, 'reports.archive', { write: false }),
      this.db.select().from(reportSnapshots).where(eq(reportSnapshots.organizationId, organizationId)).orderBy(desc(reportSnapshots.periodFrom)).limit(1),
    ]);
    const state = scheduleState(settings);
    const next = state === 'active' ? nextGeneration(settings.frequency, now, timeZone) : null;
    let lastReport: { id: string; name: string; summary: ReturnType<typeof summarizeDelivery>; emailedAt: Date | null } | null = null;
    if (last[0]) {
      const rows = (await this.rowsOf([last[0].id])).get(last[0].id) ?? [];
      lastReport = { id: last[0].id, name: last[0].name, summary: summarizeDelivery(recipientStates(settings.recipients, rows, now), rows.filter((r) => r.status === 'SENT').length), emailedAt: last[0].emailedAt };
    }
    return {
      entitled,
      state,
      frequency: settings.frequency,
      recipientCount: settings.recipients.length,
      sendOnCampaignCompletion: settings.sendOnCampaignCompletion,
      timeZone: safeTimeZone(timeZone),
      generationHour: 4,
      next: next ? { at: next.at.toISOString(), covers: next.covers, periodType: next.periodType } : null,
      lastReport,
    };
  }
}
