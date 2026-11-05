// Pure module (Jest-testable): automatic report-mailing settings for an organization.

import { sanitizeEmailList } from '../common/email-list';

export type ReportFrequency = 'MONTHLY' | 'QUARTERLY';

export interface ReportSettings {
  /** Master switch. Off by default: nobody gets an unsolicited automatic e-mail until an admin opts in. */
  enabled: boolean;
  frequency: ReportFrequency;
  /** Who gets the "new report" e-mail — validated addresses only, deduplicated, capped so the field can never grow unbounded.
   * Shared with sendOnCampaignCompletion below: one recipient list for every automatic report e-mail this organization gets. */
  recipients: string[];
  /** Independent of `enabled`/`frequency` (those govern the periodic monthly/quarterly archive): when true, the PDF report
   * is e-mailed to `recipients` once a campaign's observation window is over (by default 7 days after its last sending — see
   * campaign-report-timing.ts; sent by CampaignReportSchedulerService), on top of
   * whatever the periodic schedule already does. Off by default — same opt-in posture as every other report e-mail.
   * A campaign can also carry its own extra recipients (campaigns.sendReportEmail / reportRecipients, set in the
   * creation wizard) — CampaignReportMailerService merges both lists (deduplicated) at send time, so this org-wide
   * switch is a floor every campaign gets, never a ceiling that blocks a campaign-specific addition. */
  sendOnCampaignCompletion: boolean;
}

export const DEFAULT_REPORT_SETTINGS: ReportSettings = { enabled: false, frequency: 'MONTHLY', recipients: [], sendOnCampaignCompletion: false };

/** Never trusts input: unknown keys are dropped, mistyped values fall back to the default, and an invalid e-mail is simply
 * left out rather than rejecting the whole update (the same "no full-request failure over one bad field" choice as every
 * other settings sanitizer in this codebase). */
export function sanitizeReportSettings(raw: unknown): ReportSettings {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const enabled = typeof src.enabled === 'boolean' ? src.enabled : DEFAULT_REPORT_SETTINGS.enabled;
  const frequency = src.frequency === 'MONTHLY' || src.frequency === 'QUARTERLY' ? src.frequency : DEFAULT_REPORT_SETTINGS.frequency;
  const recipients = 'recipients' in src ? sanitizeEmailList(src.recipients) : DEFAULT_REPORT_SETTINGS.recipients;
  const sendOnCampaignCompletion = typeof src.sendOnCampaignCompletion === 'boolean' ? src.sendOnCampaignCompletion : DEFAULT_REPORT_SETTINGS.sendOnCampaignCompletion;
  return { enabled, frequency, recipients, sendOnCampaignCompletion };
}
