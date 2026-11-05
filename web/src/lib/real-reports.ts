// Real reported e-mails (the "Signaler" button, outside any simulation), gathered by message for triage.

export type Verdict = 'PENDING' | 'CONFIRMED_PHISHING' | 'SPAM' | 'LEGITIMATE';
export type ReportSource = 'OUTLOOK' | 'GMAIL' | 'OTHER';

export type RealReport = {
  id: string;
  reporterEmail: string;
  subject: string | null;
  senderEmail: string | null;
  messageId: string | null;
  source: ReportSource;
  createdAt: string;
  verdict: Verdict;
  qualifiedAt: string | null;
  employeeMatched: boolean;
  pointsAwarded: boolean;
  sameMessageCount: number;
};

/** Same labels as api/src/report-button/real-report-verdict.ts. */
export const VERDICT_LABELS: Record<Verdict, string> = { PENDING: 'À qualifier', CONFIRMED_PHISHING: 'Phishing confirmé', SPAM: 'Spam / indésirable', LEGITIMATE: 'Légitime' };
export const SOURCE_LABELS: Record<ReportSource, string> = { OUTLOOK: 'Outlook', GMAIL: 'Gmail', OTHER: 'Autre' };

/**
 * The same message, whoever reported it — must stay identical to the API's realReportMessageKey (checked by a test), since
 * qualifying "the other reports of the same message" is decided by the API with its own copy.
 */
export function realReportMessageKey(r: { messageId: string | null; senderEmail: string | null; subject: string | null }): string | null {
  const id = r.messageId?.trim().toLowerCase();
  if (id) return `id:${id}`;
  const sender = r.senderEmail?.trim().toLowerCase();
  const subject = r.subject?.trim().toLowerCase().replace(/\s+/g, ' ');
  return sender && subject ? `from:${sender}|${subject}` : null;
}

export type ReportGroup = {
  key: string;
  /** Whether the API recognises these reports as one message (else a lone report: nothing identifies its message). */
  identified: boolean;
  reports: RealReport[];
  pending: RealReport[];
  subject: string | null;
  senderEmail: string | null;
  latestAt: string;
  reporters: string[];
  sources: ReportSource[];
  /** The group's verdict once every report is qualified — 'MIXED' when they were not all qualified alike. */
  verdict: Verdict | 'MIXED';
  pointsAwarded: number;
};

/** One entry per reported message — to be qualified first, then most recent first. */
export function groupReports(reports: RealReport[]): ReportGroup[] {
  const byKey = new Map<string, RealReport[]>();
  for (const report of reports) {
    const key = realReportMessageKey(report) ?? `report:${report.id}`;
    byKey.set(key, [...(byKey.get(key) ?? []), report]);
  }
  const groups = [...byKey.entries()].map(([key, list]): ReportGroup => {
    const sorted = [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const pending = sorted.filter((r) => r.verdict === 'PENDING');
    const verdicts = new Set(sorted.map((r) => r.verdict));
    return {
      key,
      identified: !key.startsWith('report:'),
      reports: sorted,
      pending,
      subject: sorted.find((r) => r.subject)?.subject ?? null,
      senderEmail: sorted.find((r) => r.senderEmail)?.senderEmail ?? null,
      latestAt: sorted[0].createdAt,
      reporters: [...new Set(sorted.map((r) => r.reporterEmail))],
      sources: [...new Set(sorted.map((r) => r.source))],
      verdict: pending.length > 0 ? 'PENDING' : verdicts.size === 1 ? sorted[0].verdict : 'MIXED',
      pointsAwarded: sorted.filter((r) => r.pointsAwarded).length,
    };
  });
  return groups.sort((a, b) => Number(b.pending.length > 0) - Number(a.pending.length > 0) || b.latestAt.localeCompare(a.latestAt));
}

/** Reports a change of verdict would touch on an already-qualified message: every report not already at that verdict. */
export function reportsToRequalify(group: ReportGroup, verdict: Verdict): RealReport[] {
  return group.reports.filter((r) => r.verdict !== verdict);
}

/** How many reporters would lose the Cyber League points they were credited, if the message moved to `verdict`. */
export function pointsWithdrawn(group: ReportGroup, verdict: Verdict): number {
  if (verdict === 'CONFIRMED_PHISHING') return 0;
  return group.reports.filter((r) => r.verdict === 'CONFIRMED_PHISHING' && r.pointsAwarded).length;
}

export function matchesSearch(group: ReportGroup, term: string): boolean {
  const t = term.trim().toLowerCase();
  if (!t) return true;
  return [group.subject, group.senderEmail, ...group.reporters].some((v) => v?.toLowerCase().includes(t));
}
