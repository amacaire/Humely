// Pure module (Jest-testable): the triage verdicts of a real reported e-mail, and what each one means for the Cyber League.

export const REAL_REPORT_VERDICTS = ['PENDING', 'CONFIRMED_PHISHING', 'SPAM', 'LEGITIMATE'] as const;
export type RealReportVerdict = (typeof REAL_REPORT_VERDICTS)[number];

export const VERDICT_LABELS: Record<RealReportVerdict, string> = {
  PENDING: 'À qualifier',
  CONFIRMED_PHISHING: 'Phishing confirmé',
  SPAM: 'Spam / indésirable',
  LEGITIMATE: 'Légitime',
};

export const isVerdict = (value: unknown): value is RealReportVerdict => typeof value === 'string' && (REAL_REPORT_VERDICTS as readonly string[]).includes(value);

/**
 * What a verdict change does to the reporter's points: only a CONFIRMED phishing earns them; moving away from it withdraws
 * them (the fact they rested on no longer exists). Spam or a legitimate e-mail never costs anything — reporting in good faith
 * is never penalised.
 */
export function verdictEffect(before: RealReportVerdict, after: RealReportVerdict): 'AWARD' | 'WITHDRAW' | 'NONE' {
  if (before === after) return 'NONE';
  if (after === 'CONFIRMED_PHISHING') return 'AWARD';
  if (before === 'CONFIRMED_PHISHING') return 'WITHDRAW';
  return 'NONE';
}

/** The same message, whoever reported it: its Message-ID, else sender + subject (normalised); null when nothing identifies it. */
export function realReportMessageKey(r: { messageId: string | null; senderEmail: string | null; subject: string | null }): string | null {
  const id = r.messageId?.trim().toLowerCase();
  if (id) return `id:${id}`;
  const sender = r.senderEmail?.trim().toLowerCase();
  const subject = r.subject?.trim().toLowerCase().replace(/\s+/g, ' ');
  return sender && subject ? `from:${sender}|${subject}` : null;
}
