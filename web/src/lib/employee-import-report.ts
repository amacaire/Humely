// The import's per-line report, as the screen words it and as the downloadable file holds it. The API decides every line's outcome
// (api/src/employees/import-plan.ts); this only words and exports it.

export type ImportAction = 'create' | 'restore' | 'update' | 'skip' | 'invalid';
export type ImportRow = { row: number; email: string; action: ImportAction; message: string; warnings: string[] };
export type ImportCounts = { create: number; restore: number; update: number; skip: number; invalid: number; toComplete?: number; people?: number };

export const ACTION_LABELS: Record<ImportAction, string> = { create: 'Nouveau', restore: 'Restauré', update: 'Mis à jour', skip: 'Ignoré', invalid: 'Refusé' };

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
export function summaryWords(counts: ImportCounts): string {
  const parts: string[] = [];
  const add = (n: number, one: string, many: string) => { if (n > 0) parts.push(`${n} ${n > 1 ? many : one}`); };
  add(counts.create, 'nouvelle personne', 'nouvelles personnes');
  add(counts.restore, 'restaurée', 'restaurées');
  add(counts.update, 'mise à jour', 'mises à jour');
  add(counts.skip, 'ignorée', 'ignorées');
  add(counts.invalid, 'refusée', 'refusées');
  return parts.join(', ') || 'rien à importer';
}
