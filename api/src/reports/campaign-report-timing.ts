// Pure module (Jest-testable): when a campaign's report e-mail goes out.

/**
 * A campaign is "completed" as soon as its last e-mail has been SENT — at that moment almost nobody has opened, clicked or
 * reported yet, so a report e-mailed then said "0 % of clicks" to its readers. The report e-mail is therefore sent once
 * this observation window is over: most reactions to a phishing e-mail happen within the first days.
 */
export const CAMPAIGN_REPORT_OBSERVATION_DAYS = 7;

/** The window of one campaign: fixed when its last e-mail goes out (from the organisation's setting, common/privacy-settings.ts),
 * so changing the setting never re-opens a campaign already closed. Null only for campaigns completed before this existed. */
export function observationDaysOf(campaign: { observationDays?: number | null }): number {
  return campaign.observationDays ?? CAMPAIGN_REPORT_OBSERVATION_DAYS;
}

export function campaignReportDueAt(completedAt: Date, days = CAMPAIGN_REPORT_OBSERVATION_DAYS): Date {
  return new Date(completedAt.getTime() + days * 24 * 60 * 60 * 1000);
}
