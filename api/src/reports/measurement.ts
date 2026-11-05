// Pure module (Jest-testable): which campaigns a period's score may be computed on.
import { CAMPAIGN_REPORT_OBSERVATION_DAYS, campaignReportDueAt, observationDaysOf } from './campaign-report-timing';

/**
 * A campaign is COMPLETED as soon as its last e-mail is SENT — at that moment almost nobody has reacted yet, and every
 * recipient without a reaction counts as "ignored" (90 points, campaigns/awareness-score.ts): a campaign sent an hour ago
 * scored about 90, "Vigilance solide". Its results are therefore final only once the observation window after the last
 * sending is over — the same window as the campaign report e-mail (campaign-report-timing.ts). Until then the campaign is
 * "being measured": shown as such, never inside a score, a rate or a curve of the period.
 *
 * Only COMPLETED campaigns are ever measured — exactly the campaigns the score curve draws a point for, so the period's
 * score and its curve are always computed on the same campaigns. Running, queued and paused campaigns are being measured;
 * drafts and scheduled ones have sent nothing; cancelled and failed ones never reach a final result.
 */
export const OBSERVATION_DAYS = CAMPAIGN_REPORT_OBSERVATION_DAYS;

export type MeasurableCampaign = { id: string; name: string; status: string; completedAt: Date | null; observationDays?: number | null };
export type PendingCampaign = { campaignId: string; name: string; status: string; measuredAt: string | null };

const SENDING = new Set(['QUEUED', 'RUNNING', 'PAUSED']);

/** When the campaign's results become final; null while it is still sending (or for a campaign that never completes). */
export function measuredAt(campaign: Pick<MeasurableCampaign, 'status' | 'completedAt' | 'observationDays'>): Date | null {
  return campaign.status === 'COMPLETED' && campaign.completedAt ? campaignReportDueAt(campaign.completedAt, observationDaysOf(campaign)) : null;
}

export function isMeasured(campaign: Pick<MeasurableCampaign, 'status' | 'completedAt' | 'observationDays'>, now = new Date()): boolean {
  const at = measuredAt(campaign);
  return at !== null && at.getTime() <= now.getTime();
}

/** `campaigns` keeps its order in both lists. */
export function splitByMeasurement(campaigns: MeasurableCampaign[], now = new Date()): { measured: string[]; pending: PendingCampaign[] } {
  const measured: string[] = [];
  const pending: PendingCampaign[] = [];
  for (const campaign of campaigns) {
    if (isMeasured(campaign, now)) measured.push(campaign.id);
    else if (campaign.status === 'COMPLETED' || SENDING.has(campaign.status)) {
      pending.push({ campaignId: campaign.id, name: campaign.name, status: campaign.status, measuredAt: measuredAt(campaign)?.toISOString() ?? null });
    }
  }
  return { measured, pending };
}
