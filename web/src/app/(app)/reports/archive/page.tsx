import { redirect } from 'next/navigation';

/**
 * « Archives des rapports » no longer has a page of its own: the reports of finished months and quarters, their delivery and the schedule now live in /reports
 * (section « Rapports périodiques »). This address stays — bookmarks and old links keep working — and leads there. Each report's own address
 * (/reports/archive/:id) is unchanged: e-mails already sent link to it.
 */
export default function ReportArchiveRedirect() {
  redirect('/reports#rapports');
}
