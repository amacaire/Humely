// Small pure helpers of the assignment dialog (kept out of the components so they can be unit-tested).

const EMAIL = /[^\s,;<>()"'[\]]+@[^\s,;<>()"'[\]]+\.[^\s,;<>()"'[\]]+/g;

/** Every e-mail found in pasted text — from a spreadsheet column, a mail's "To:" line ("Alice <a@x.fr>; b@x.fr"), one per line or
 * separated by commas/semicolons. Lower-cased, de-duplicated, in order, capped so a huge paste can't flood the server. */
export function parsePastedEmails(text: string, max = 200): string[] {
  const seen = new Set<string>();
  for (const match of text.match(EMAIL) ?? []) {
    const email = match.replace(/^[.:]+|[.:]+$/g, '').toLowerCase();
    if (email.includes('@')) seen.add(email);
    if (seen.size >= max) break;
  }
  return [...seen];
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return ((parts[0][0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] ?? '' : '')).toUpperCase();
}

/** A semicolon-separated CSV (name, e-mail, link) ready for a mail merge; a cell can never start a spreadsheet formula. */
export function linksCsv(rows: Array<{ name: string; email: string; url: string }>): string {
  const cell = (value: string) => {
    const text = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
    return /[";\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
  };
  return `﻿${[['Nom', 'E-mail', 'Lien'], ...rows.map((r) => [r.name, r.email, r.url])].map((row) => row.map(cell).join(';')).join('\r\n')}\r\n`;
}

/** `YYYY-MM-DD` of a date in the browser's own calendar — what a date input holds. */
export function localDateInput(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

/** The deadlines offered as one click: in a week, two weeks, a month. The server accepts today or later, so none of them is ever refused. */
export function dueDatePresets(now: Date = new Date()): Array<{ days: number; label: string; value: string }> {
  return [7, 14, 30].map((days) => {
    const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);
    return { days, label: `Dans ${days} jours`, value: localDateInput(date) };
  });
}

/** "12 décembre 2026" from a `YYYY-MM-DD`, read at noon so no time zone can shift the day. */
export function longDate(yyyyMmDd: string): string {
  return new Date(`${yyyyMmDd}T12:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

/** Where the e-mails of an assignment stand, from each person's own status: the three outcomes a person waits for, and those not sent at all. */
export function inviteTally(statuses: ReadonlyArray<'PENDING' | 'SENT' | 'FAILED' | 'NOT_SENT'>): { sent: number; pending: number; failed: number; notSent: number } {
  const count = (status: string) => statuses.filter((s) => s === status).length;
  return { sent: count('SENT'), pending: count('PENDING'), failed: count('FAILED'), notSent: count('NOT_SENT') };
}
