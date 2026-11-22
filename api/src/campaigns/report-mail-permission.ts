// Pure module (Jest-testable): who may decide that a campaign's (or an automation's) PDF report is e-mailed, and to whom.
//
// The report e-mail is an export: the whole campaign report, sent to any address typed in, inside or outside the company. The organisation's
// default list needs `organization.settings.manage` and downloading the PDF needs `reports.export`; the per-campaign list only needed
// `campaigns.create` (or `programs.create` / `programs.edit`), so a member allowed to prepare campaigns but not to export reports could have
// every report mailed to an address of their choosing. The rule now: setting or changing it takes `reports.export`; without it, the
// stored choice may only be kept as it is, or switched off (fewer people receiving a report is never a disclosure).

import { sanitizeEmailList } from '../common/email-list';

export type ReportMailSetting = { sendReportEmail: boolean; reportRecipients: string[] };
export type ReportMailRequest = { sendReportEmail?: boolean; reportRecipients?: string[] };

export function reportMailChangeAllowed(canExport: boolean, requested: ReportMailRequest, stored: ReportMailSetting | null): boolean {
  if (canExport) return true;
  const current: ReportMailSetting = stored ?? { sendReportEmail: false, reportRecipients: [] };
  const send = requested.sendReportEmail ?? current.sendReportEmail;
  if (!send) return true;
  const recipients = sanitizeEmailList(requested.reportRecipients ?? current.reportRecipients);
  const kept = new Set(sanitizeEmailList(current.reportRecipients));
  return current.sendReportEmail && recipients.length === kept.size && recipients.every((r) => kept.has(r));
}

export const REPORT_MAIL_FORBIDDEN = 'Envoyer le rapport par e-mail, ou changer ses destinataires, demande le droit d’exporter les rapports.';
