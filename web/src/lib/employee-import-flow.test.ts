import { describe, expect, it } from 'vitest';
import { serverFileProblem, checkFileBeforeReading, checkFileText, countRows, explainRow, formatBytes, paginate, previewVerdict, resultVerdict, rowMatches, rowStatus, searchRows } from './employee-import-flow';
import type { ImportRow } from './employee-import-report';

const row = (over: Partial<ImportRow> & { row: number }): ImportRow => ({ email: '', action: 'create', message: 'Nouvel employé', warnings: [], ...over });
const ROWS: ImportRow[] = [
  row({ row: 2, email: 'marie@x.fr', code: 'NEW', person: { firstName: 'Marie', lastName: 'Dupont', department: 'Finance', groups: ['Équipe A'] } }),
  row({ row: 3, email: 'luc@x.fr', code: 'NEW', warnings: ['x'], notes: [{ code: 'GROUP_UNKNOWN', value: 'Inconnu' }], person: { firstName: 'Luc', lastName: '', department: null, groups: ['Inconnu'] } }),
  row({ row: 4, email: 'jean@x.fr', action: 'update', code: 'UPDATED', message: 'Département mis à jour' }),
  row({ row: 5, email: 'sam@x.fr', action: 'skip', code: 'ALREADY_PRESENT', message: 'Déjà présent, rien à mettre à jour' }),
  row({ row: 6, email: 'paul@example', action: 'invalid', code: 'EMAIL_INVALID', message: 'Adresse e-mail invalide : « paul@example »' }),
  row({ row: 7, email: 'marie@x.fr', action: 'skip', code: 'DUPLICATE_IN_FILE', ref: 2, message: 'Doublon dans le fichier' }),
  row({ row: 8, email: 'old@x.fr', action: 'restore', code: 'RESTORED' }),
];

describe('checkFileBeforeReading', () => {
  it('lets a CSV or a text file through', () => {
    expect(checkFileBeforeReading({ name: 'equipe.csv', size: 1200 })).toBeNull();
    expect(checkFileBeforeReading({ name: 'EQUIPE.CSV', size: 1200 })).toBeNull();
    expect(checkFileBeforeReading({ name: 'export.txt', size: 10 })).toBeNull();
  });
  it('names a workbook, another format, an empty file and an oversized one', () => {
    expect(checkFileBeforeReading({ name: 'equipe.xlsx', size: 9000 })?.kind).toBe('excel');
    expect(checkFileBeforeReading({ name: 'equipe.pdf', size: 9000 })?.kind).toBe('not-csv');
    expect(checkFileBeforeReading({ name: 'sans-extension', size: 9000 })?.kind).toBe('not-csv');
    expect(checkFileBeforeReading({ name: 'a.csv', size: 0 })?.kind).toBe('empty');
    const big = checkFileBeforeReading({ name: 'a.csv', size: 2_400_000 });
    expect(big?.kind).toBe('too-big');
    expect(big?.text).toContain('2,4 Mo');
  });
});

describe('checkFileText', () => {
  it('refuses binary content and too many lines, with the numbers', () => {
    expect(checkFileText('PK\u0000\u0003', 3)?.kind).toBe('binary');
    const many = checkFileText('email', 2001);
    expect(many?.kind).toBe('too-many-rows');
    expect(many?.text).toContain('2001');
    expect(checkFileText('email', 0)?.kind).toBe('no-rows');
    expect(checkFileText('email\na@x.fr', 1)).toBeNull();
    expect(checkFileText('email', 2000)).toBeNull();
  });
});

describe('formatBytes', () => {
  it('speaks French units', () => {
    expect(formatBytes(412)).toBe('412 o');
    expect(formatBytes(12_400)).toBe('12,4 Ko');
    expect(formatBytes(1_250_000)).toBe('1,3 Mo');
  });
});

describe('row views', () => {
  it('sorts lines into the five views, which are not exclusive', () => {
    expect(ROWS.filter((r) => rowMatches(r, 'new')).map((r) => r.row)).toEqual([2, 3, 8]);
    expect(ROWS.filter((r) => rowMatches(r, 'existing')).map((r) => r.row)).toEqual([4, 5]);
    expect(ROWS.filter((r) => rowMatches(r, 'warnings')).map((r) => r.row)).toEqual([3, 7]);
    expect(ROWS.filter((r) => rowMatches(r, 'errors')).map((r) => r.row)).toEqual([6]);
    expect(countRows(ROWS)).toEqual({ all: 7, new: 3, existing: 2, warnings: 2, errors: 1 });
  });
  it('recognises a duplicate line from an API without codes', () => {
    expect(rowMatches(row({ row: 2, action: 'skip', message: 'Doublon dans le fichier (même adresse…' }), 'warnings')).toBe(true);
    expect(rowMatches(row({ row: 2, action: 'skip', message: 'Déjà présent, rien à mettre à jour' }), 'existing')).toBe(true);
  });
  it('searches the table, accent- and case-blind, every word required', () => {
    expect(searchRows(ROWS, 'équipe a').map((r) => r.row)).toEqual([2]);
    expect(searchRows(ROWS, 'EQUIPE').map((r) => r.row)).toEqual([2]);
    expect(searchRows(ROWS, 'marie finance').map((r) => r.row)).toEqual([2]);
    expect(searchRows(ROWS, '6').map((r) => r.row)).toEqual([6]);
    expect(searchRows(ROWS, '  ')).toBe(ROWS);
    expect(searchRows(ROWS, 'introuvable')).toEqual([]);
  });
  it('pages without going out of range', () => {
    const items = Array.from({ length: 53 }, (_, i) => i);
    expect(paginate(items, 1, 25)).toMatchObject({ page: 1, pages: 3, from: 1, to: 25, total: 53 });
    expect(paginate(items, 3, 25)).toMatchObject({ page: 3, from: 51, to: 53 });
    expect(paginate(items, 9, 25).page).toBe(3);
    expect(paginate([], 1, 25)).toMatchObject({ page: 1, pages: 1, from: 0, to: 0, total: 0, items: [] });
  });
});

describe('rowStatus and explainRow', () => {
  it('says each state in one word', () => {
    expect(ROWS.map((r) => rowStatus(r).label)).toEqual(['Nouveau', 'Nouveau', 'Mis à jour', 'Déjà présent', 'Erreur', 'Ignoré', 'Restauré']);
  });
  it('tells what is wrong, that the line is not imported, and what to correct', () => {
    const [story] = explainRow(ROWS[4]);
    expect(story.tone).toBe('error');
    expect(story.text).toContain('« paul@example »');
    expect(story.text).toContain('ne sera pas importée');
    expect(story.fix).toContain('Corrigez');
    expect(explainRow(row({ row: 2, action: 'invalid', code: 'EMAIL_MISSING' }))[0].text).toContain('vide');
  });
  it('points a duplicate at the line that is kept', () => {
    expect(explainRow(ROWS[5])[0].text).toContain('ligne 2');
  });
  it('explains an unknown group and a missing name on a line that is still imported', () => {
    const stories = explainRow(row({ row: 9, code: 'NEW', notes: [{ code: 'NAME_MISSING', fields: ['firstName', 'lastName'] }, { code: 'GROUP_UNKNOWN', value: 'Site Lyon' }, { code: 'GROUP_AUTOMATIC', value: 'Finance' }, { code: 'DEPARTMENT_MANAGED' }] }));
    expect(stories.map((s) => s.tone)).toEqual(['warn', 'warn', 'warn', 'warn']);
    expect(stories[0].text).toContain('prénom et le nom manquent');
    expect(stories[1].text).toContain('« Site Lyon »');
    expect(stories[1].fix).toContain('Groupes');
    expect(stories[2].text).toContain('automatique');
  });
  it('never says an existing person is replaced or removed', () => {
    for (const code of ['ALREADY_PRESENT', 'UPDATED'] as const) {
      const text = explainRow(row({ row: 1, action: code === 'UPDATED' ? 'update' : 'skip', code, message: 'Département mis à jour' }))[0].text;
      expect(text).toContain('pas recréée');
      expect(text).not.toMatch(/supprim|remplac/);
    }
  });
  it('falls back on the API sentences without codes', () => {
    expect(explainRow(row({ row: 3, action: 'invalid', message: 'Adresse e-mail invalide : « x »' }))[0].text).toBe('Adresse e-mail invalide : « x »');
    expect(explainRow(row({ row: 3, warnings: ['nom manquant'] }))[0]).toMatchObject({ tone: 'warn', text: 'nom manquant' });
  });
});

describe('verdicts', () => {
  const counts = (o: Partial<Record<'create' | 'restore' | 'update' | 'skip' | 'invalid', number>>) => ({ create: 0, restore: 0, update: 0, skip: 0, invalid: 0, ...o });
  it('blocks first when the subscription cannot hold the file', () => {
    expect(previewVerdict({ counts: counts({ create: 5 }), seats: { fits: false }, warnings: 0 }).tone).toBe('blocked');
  });
  it('says there is nothing to do, and why', () => {
    expect(previewVerdict({ counts: counts({ skip: 3 }), seats: { fits: true }, warnings: 0 })).toMatchObject({ tone: 'empty', title: 'Rien à importer' });
    expect(previewVerdict({ counts: counts({ invalid: 3 }), seats: { fits: true }, warnings: 0 }).title).toBe('Aucune ligne ne peut être importée');
    // A file imported already, still holding refused lines: not « every line has a problem ».
    expect(previewVerdict({ counts: counts({ invalid: 2, skip: 5 }), seats: { fits: true }, warnings: 0 }).title).toBe('Rien de nouveau à importer');
  });
  it('warns about refused lines without blocking the rest, then about points to check, else is ready', () => {
    const refused = previewVerdict({ counts: counts({ create: 2, invalid: 1 }), seats: { fits: true }, warnings: 0 });
    expect(refused.tone).toBe('attention');
    expect(refused.title).toContain('1 ligne est refusée');
    expect(previewVerdict({ counts: counts({ create: 2 }), seats: { fits: true }, warnings: 2 }).title).toContain('2 points à vérifier');
    expect(previewVerdict({ counts: counts({ create: 2 }), seats: { fits: true }, warnings: 0 }).tone).toBe('ready');
  });
  it('words the result from what the import really did', () => {
    const r = (status: string, c: ReturnType<typeof counts>, toComplete = 0, warnings = 0) => resultVerdict({ status, counts: c, toComplete, warnings }).tone;
    expect(r('COMPLETED', counts({ create: 4 }))).toBe('success');
    expect(r('COMPLETED', counts({ create: 4 }), 1)).toBe('attention');
    expect(r('PARTIAL_FAILURE', counts({ create: 4, invalid: 2 }))).toBe('partial');
    expect(r('FAILED', counts({ invalid: 2 }))).toBe('failed');
    expect(r('COMPLETED', counts({ skip: 3 }))).toBe('success');
    expect(resultVerdict({ status: 'COMPLETED', counts: counts({ skip: 3 }), toComplete: 0, warnings: 0 }).title).toContain('rien à ajouter');
  });
});

describe('serverFileProblem', () => {
  it('turns the API refusals into problems with the file', () => {
    expect(serverFileProblem('IMPORT_NO_EMAIL_COLUMN', 'x').title).toContain('email');
    expect(serverFileProblem('IMPORT_TOO_MANY_ROWS', 'Le fichier contient 2001 lignes').text).toContain('2001');
    expect(serverFileProblem(undefined, 'Boom')).toMatchObject({ kind: 'server', text: 'Boom' });
  });
});
