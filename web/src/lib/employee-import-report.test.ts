import { describe, expect, it } from 'vitest';
import { buildImportReport, notableRows, summaryWords, type ImportRow } from './employee-import-report';

const row = (over: Partial<ImportRow>): ImportRow => ({ row: 2, email: 'a@x.fr', action: 'create', message: 'Nouvel employé', warnings: [], ...over });

describe('import report', () => {
  it('lists the lines that need a look, not the plain new people', () => {
    const rows = [row({}), row({ row: 3, action: 'skip' }), row({ row: 4, warnings: ['prénom manquant'] }), row({ row: 5, action: 'restore' })];
    expect(notableRows(rows).map((r) => r.row)).toEqual([3, 4, 5]);
  });
  it('exports every line, with a BOM and semicolons', () => {
    const csv = buildImportReport([row({ warnings: ['a', 'b'] }), row({ row: 3, action: 'invalid', email: '', message: 'Adresse e-mail invalide : « x; y »' })]);
    expect(csv.startsWith('﻿')).toBe(true);
    const lines = csv.slice(1).trim().split('\r\n');
    expect(lines[0]).toBe('Ligne;E-mail;Résultat;Détail;Avertissements');
    expect(lines[1]).toBe('2;a@x.fr;Nouveau;Nouvel employé;a | b');
    expect(lines[2]).toContain('"Adresse e-mail invalide : « x; y »"');
  });
  it('never lets a cell start a formula', () => {
    expect(buildImportReport([row({ email: '=HYPERLINK("x")' })])).toContain("'=HYPERLINK");
  });
  it('words the counts', () => {
    expect(summaryWords({ create: 3, restore: 1, update: 0, skip: 2, invalid: 1 })).toBe('3 nouvelles personnes, 1 restaurée, 2 ignorées, 1 refusée');
    expect(summaryWords({ create: 0, restore: 0, update: 0, skip: 0, invalid: 0 })).toBe('rien à importer');
  });
});
