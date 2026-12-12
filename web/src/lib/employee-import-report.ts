// The import's per-line report, as the screen words it and as the downloadable file holds it. The API decides every line's outcome
// (api/src/employees/import-plan.ts); this only words and exports it.

import { inFrench, type Translator } from './employee-i18n';
import { tx } from './i18n';

export type ImportAction = 'create' | 'restore' | 'update' | 'skip' | 'invalid';
/** Why a line has its outcome (api: ImportRowCode). Absent from an older API: the screen then falls back on the message. */
export type ImportRowCode = 'EMAIL_MISSING' | 'EMAIL_INVALID' | 'EMAIL_TOO_LONG' | 'NAME_TOO_LONG' | 'DUPLICATE_IN_FILE' | 'NEW' | 'RESTORED' | 'UPDATED' | 'ALREADY_PRESENT' | 'OUT_OF_SCOPE' | 'NO_GROUP_IN_SCOPE';
export type ImportNote =
  | { code: 'NAME_MISSING'; fields: Array<'firstName' | 'lastName'> }
  | { code: 'GROUP_UNKNOWN'; value: string }
  | { code: 'GROUP_AUTOMATIC'; value: string }
  | { code: 'DEPARTMENT_MANAGED' }
  | { code: 'GROUP_ADDED_FOR_SCOPE'; value: string };
export type ImportRow = {
  row: number;
  email: string;
  action: ImportAction;
  code?: ImportRowCode;
  message: string;
  warnings: string[];
  notes?: ImportNote[];
  /** What the file says about the person (preview only; a name left empty is ''). */
  person?: { firstName: string; lastName: string; department: string | null; groups: string[] };
  /** Duplicate line: the line that is kept. */
  ref?: number;
};
export type ImportCounts = { create: number; restore: number; update: number; skip: number; invalid: number; toComplete?: number; people?: number };

export const ACTION_LABELS: Record<ImportAction, string> = { create: tx('Nouveau'), restore: tx('Restauré'), update: tx('Mis à jour'), skip: tx('Ignoré'), invalid: tx('Refusé') };

/** Lines worth showing on screen: everything but a plain new person with nothing to say. */
export function notableRows(rows: ImportRow[]): ImportRow[] {
  return rows.filter((r) => r.action !== 'create' || r.warnings.length > 0);
}

const cell = (value: string | number) => {
  const text = String(value);
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
};

/** A semicolon CSV with a byte-order mark (a French Excel opens it correctly); no cell can start a spreadsheet formula. */
export function buildImportReport(rows: ImportRow[]): string {
  const lines = [['Ligne', 'E-mail', 'Résultat', 'Détail', 'Avertissements'], ...rows.map((r) => [r.row, r.email, ACTION_LABELS[r.action], r.message, r.warnings.join(' | ')])];
  return `﻿${lines.map((l) => l.map(cell).join(';')).join('\r\n')}\r\n`;
}

/** "3 nouveaux, 1 restauré…" for a heading. */
export function summaryWords(counts: ImportCounts, t: Translator = inFrench): string {
  const parts: string[] = [];
  const add = (n: number, text: string) => { if (n > 0) parts.push(t(text, { count: n })); };
  add(counts.create, '{count, plural, one {# nouvelle personne} other {# nouvelles personnes}}');
  add(counts.restore, '{count, plural, one {# restaurée} other {# restaurées}}');
  add(counts.update, '{count, plural, one {# mise à jour} other {# mises à jour}}');
  add(counts.skip, '{count, plural, one {# ignorée} other {# ignorées}}');
  add(counts.invalid, '{count, plural, one {# refusée} other {# refusées}}');
  return parts.join(', ') || t('rien à importer');
}
