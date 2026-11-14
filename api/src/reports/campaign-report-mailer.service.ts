import { Injectable, Logger } from '@nestjs/common';
import { NotificationsService } from '../notifications/notifications.service';
import { reportReadyBody } from '../notifications/notification-rules';
import { EmailService } from '../campaigns/email.service';
import { appBaseUrl } from '../training/course-invite.service';
import { renderCampaignReportEmail } from './campaign-report-email';
import { ReportSnapshotsService } from './report-snapshots.service';
import { ReportsService } from './reports.service';
import { ReportPdfService } from './report-pdf.service';

/** This campaign's own report-e-mail choice, made in the creation wizard — see campaigns.sendReportEmail / reportRecipients. */
export type CampaignReportMailOptions = { sendReportEmail: boolean; reportRecipients: string[] };

/**
 * E-mails the campaign's PDF report once its observation window is over — CampaignReportSchedulerService is the single
 * call site (CampaignsService.markCompleted only schedules it: at that moment nobody has had time to react yet). The recipient list is the UNION of two independent, both opt-in sources, deduplicated:
 *   - the organization-wide default (ReportSettings.sendOnCampaignCompletion / recipients — Rapports → Archives des
 *     rapports → "Envoi automatique"), which applies to every campaign;
 *   - this specific campaign's own addition (set in the creation wizard), for a one-off recipient who only cares
 *     about this campaign.
 * Neither list can turn the other one off — this is always an addition, never an override.
 *
 * Never throws: a PDF/SMTP failure here must never undo or block the campaign's own completion, which has already
 * been committed to the database by the caller before this runs — same reasoning as every per-recipient try/catch
 * already in this codebase (campaign-queue.service, report-scheduler.service).
 */
@Injectable()
export class CampaignReportMailerService {
  private readonly logger = new Logger(CampaignReportMailerService.name);

  constructor(
    private readonly reportsService: ReportsService,
    private readonly reportPdfService: ReportPdfService,
    private readonly snapshots: ReportSnapshotsService,
    private readonly email: EmailService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Tells the campaign's creator, in the app, that its report is final — with the figures, so that the notification is worth opening. This is the
   * only notification of a campaign that finished: "completed" (every e-mail sent) is not news yet. Independent of the report e-mail (nobody may be
   * on its list). Never throws.
   */
  async announceReportReady(organizationId: string, campaign: { id: string; name: string; createdBy: string | null }): Promise<void> {
    if (!campaign.createdBy) return;
    try {
      const overview = await this.reportsService.getCampaignOverview(organizationId, campaign.id);
      const figures = overview.hasData
        ? { clickRatePercent: Math.round(overview.kpis.clickRate.value * 100), reportRatePercent: Math.round(overview.kpis.reportRate.value * 100), recipients: overview.counts?.targeted ?? 0 }
        : null;
      await this.notifications.notifyUser(organizationId, campaign.createdBy, {
        type: 'CAMPAIGN_REPORT_READY',
        title: `Rapport prêt : « ${campaign.name} »`,
        body: reportReadyBody(figures),
        link: `/campaigns/${campaign.id}/report`,
      });
    } catch (error) {
      this.logger.warn(`report-ready notification failed org=${organizationId} campaign=${campaign.id}: ${(error as Error).message}`);
    }
  }

  async notifyCampaignCompleted(organizationId: string, campaignId: string, campaign: CampaignReportMailOptions): Promise<void> {
    try {
      const orgSettings = await this.snapshots.getSettings(organizationId);
      const recipients = new Set<string>();
      if (orgSettings.sendOnCampaignCompletion) for (const to of orgSettings.recipients) recipients.add(to);
      if (campaign.sendReportEmail) for (const to of campaign.reportRecipients) recipients.add(to);
      if (recipients.size === 0) return;

      const overview = await this.reportsService.getCampaignOverview(organizationId, campaignId);
      const pdf = await this.reportPdfService.generate(overview, organizationId);
      const mail = renderCampaignReportEmail({
        orgName: overview.organization.name,
        campaignName: overview.campaignName ?? 'Campagne',
        clickRatePercent: overview.hasData ? Math.round(overview.kpis.clickRate.value * 100) : null,
        reportRatePercent: overview.hasData ? Math.round(overview.kpis.reportRate.value * 100) : null,
        awarenessScore: overview.hasData ? overview.kpis.awarenessScore.value : null,
        url: `${appBaseUrl()}/campaigns/${campaignId}/report`,
        observationDays: overview.campaign?.observationDays,
      });
      const attachments = [{ filename: this.reportPdfService.fileName(overview), content: pdf, contentType: 'application/pdf' }];

      for (const to of recipients) {
        try {
          await this.email.sendTransactional({ organizationId, to, subject: mail.subject, html: mail.html, text: mail.text, attachments });
        } catch (error) {
          this.logger.warn(`campaign report e-mail failed to=${to} org=${organizationId} campaign=${campaignId}: ${(error as Error).message}`);
        }
      }
    } catch (error) {
      this.logger.warn(`campaign report generation failed org=${organizationId} campaign=${campaignId}: ${(error as Error).message}`);
    }
  }
}
