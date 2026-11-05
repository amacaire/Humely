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
