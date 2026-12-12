import { ImportFileError, MAX_IMPORT_ROWS, MISSING_NAME, classifyImport, parseImportFile, splitGroupNames, summarizePlan, type ExistingPerson, type ImportGroups } from './import-plan';

const noGroups: ImportGroups = { manual: new Map(), automaticNames: new Set() };
const person = (over: Partial<ExistingPerson> & { email: string }): ExistingPerson => ({ id: `id-${over.email}`, deletedAt: null, externalId: null, department: null, ...over });
const csv = (...lines: string[]) => lines.join('\n');

describe('parseImportFile', () => {
  it('reads the model columns, with commas or semicolons and a BOM', () => {
    const parsed = parseImportFile(`﻿email;first_name;last_name;department\nmarie@x.fr;Marie;Dupont;Finance`);
    expect(parsed.entries).toEqual([expect.objectContaining({ row: 2, email: 'marie@x.fr', firstName: 'Marie', lastName: 'Dupont', department: 'Finance', hasNames: true })]);
    expect(parsed.columns).toEqual({ email: true, firstName: true, lastName: true, department: true, groups: false });
  });

  it('refuses an empty file and a file without the email column', () => {
    expect(() => parseImportFile('')).toThrow(ImportFileError);
    expect(() => parseImportFile('first_name,last_name\nA,B')).toThrow(/« email »/);
  });

  it('refuses a file over the cap instead of cutting it silently, and says how many lines it has', () => {
    const lines = ['email', ...Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => `p${i}@x.fr`)];
    try {
      parseImportFile(lines.join('\n'));
      throw new Error('should have thrown');
    } catch (error) {
      expect(error).toBeInstanceOf(ImportFileError);
      expect((error as ImportFileError).code).toBe('TOO_MANY_ROWS');
      expect((error as ImportFileError).message).toContain('2001');
      expect((error as ImportFileError).message).toContain('2000');
    }
  });

  it('accepts exactly the cap', () => {
    const lines = ['email', ...Array.from({ length: MAX_IMPORT_ROWS }, (_, i) => `p${i}@x.fr`)];
    expect(parseImportFile(lines.join('\n')).entries).toHaveLength(MAX_IMPORT_ROWS);
  });

  it('flags invalid addresses, over-long values and in-file duplicates with the right line, first occurrence wins', () => {
    const parsed = parseImportFile(csv('email,first_name,last_name', 'ok@x.fr,A,B', 'pas-un-mail,C,D', 'OK@x.fr,E,F', `z@x.fr,${'n'.repeat(121)},G`));
    expect(parsed.entries.map((e) => e.email)).toEqual(['ok@x.fr']);
    expect(parsed.issues).toEqual([
      { row: 3, kind: 'invalid', code: 'EMAIL_INVALID', email: 'pas-un-mail', message: expect.stringContaining('pas-un-mail') },
      { row: 4, kind: 'skipped', code: 'DUPLICATE_IN_FILE', email: 'ok@x.fr', ref: 2, message: expect.stringContaining('ligne 2') },
      { row: 5, kind: 'invalid', code: 'NAME_TOO_LONG', email: 'z@x.fr', message: expect.stringContaining('trop long') },
    ]);
    expect(parsed.totalRows).toBe(4);
  });

  it('marks absent names with the placeholder and reads the groups column', () => {
    const [entry] = parseImportFile(csv('email,groupes', 'a@x.fr,Finance | Direction | finance')).entries;
    expect(entry).toMatchObject({ firstName: MISSING_NAME, lastName: MISSING_NAME, hasNames: false, groupNames: ['Finance', 'Direction'] });
  });

  it('does not count blank lines', () => {
    expect(parseImportFile(csv('email', 'a@x.fr', '', '  ', 'b@x.fr')).totalRows).toBe(2);
  });
});

describe('splitGroupNames', () => {
  it('trims, collapses spaces and removes repeats without regard to case', () => {
    expect(splitGroupNames('  A  b | a B |  | C')).toEqual(['A b', 'C']);
    expect(splitGroupNames(undefined)).toEqual([]);
  });
});

describe('classifyImport', () => {
  const groups: ImportGroups = { manual: new Map([['finance', { id: 'g-fin', name: 'Finance' }]]), automaticNames: new Set(['ventes']) };

  it('separates new, restored, updated and skipped people', () => {
    const parsed = parseImportFile(csv('email,first_name,last_name,department',
      'new@x.fr,N,N,', 'back@x.fr,B,B,', 'same@x.fr,S,S,', 'dept@x.fr,D,D,Achats'));
    const plan = classifyImport(parsed, [
      person({ email: 'back@x.fr', deletedAt: new Date() }),
      person({ email: 'same@x.fr' }),
      person({ email: 'dept@x.fr', department: 'Finance' }),
    ], noGroups);
    expect(plan.creates.map((c) => c.email)).toEqual(['new@x.fr']);
    expect(plan.restores.map((r) => r.entry.email)).toEqual(['back@x.fr']);
    expect(plan.updates).toEqual([expect.objectContaining({ department: { from: 'Finance', to: 'Achats' } })]);
    expect(summarizePlan(plan)).toMatchObject({ create: 1, restore: 1, update: 1, skip: 1, invalid: 0, people: 2 });
    // The report is complete and in file order: nothing is dropped.
    expect(plan.rows.map((r) => [r.row, r.action])).toEqual([[2, 'create'], [3, 'restore'], [4, 'skip'], [5, 'update']]);
  });

  it('never moves the department of a directory-synced person, and says so', () => {
    const plan = classifyImport(parseImportFile(csv('email,department', 'e@x.fr,Achats')), [person({ email: 'e@x.fr', externalId: 'ext', department: 'Finance' })], noGroups);
    expect(plan.updates).toHaveLength(0);
    expect(plan.rows[0]).toMatchObject({ action: 'skip', warnings: [expect.stringContaining('annuaire connecté')] });
  });

  it('puts people in existing hand-managed groups only, warning about the others', () => {
    const plan = classifyImport(parseImportFile(csv('email,first_name,last_name,groupes', 'a@x.fr,A,B,finance|Ventes|Inconnu')), [], groups);
    expect(plan.creates[0].groupIds).toEqual(['g-fin']);
    expect(plan.rows[0].warnings).toEqual([expect.stringContaining('automatique'), expect.stringContaining('introuvable')]);
  });

  it('updates an existing person who only gains a group', () => {
    const plan = classifyImport(parseImportFile(csv('email,groupes', 'a@x.fr,Finance')), [person({ email: 'a@x.fr' })], groups);
    expect(plan.updates).toEqual([expect.objectContaining({ groupIds: ['g-fin'], department: null })]);
  });

  it('counts the new people whose name is missing as "to complete"', () => {
    const plan = classifyImport(parseImportFile(csv('email,first_name', 'a@x.fr,Anne', 'b@x.fr,')), [], noGroups);
    expect(plan.counts.toComplete).toBe(2);
    expect(plan.rows[0].warnings[0]).toContain('nom manquant');
    expect(plan.rows[1].warnings[0]).toContain('prénom et nom manquants');
  });

  it('reports invalid and duplicate lines together with the accepted ones, sorted by line', () => {
    const plan = classifyImport(parseImportFile(csv('email', 'bad', 'a@x.fr', 'a@x.fr')), [], noGroups);
    expect(plan.rows.map((r) => [r.row, r.action])).toEqual([[2, 'invalid'], [3, 'create'], [4, 'skip']]);
    expect(plan.counts).toMatchObject({ invalid: 1, create: 1, skip: 1 });
  });
});

describe('what the preview tells beyond the outcome', () => {
  it('says a missing address is missing, not « invalid : «  » »', () => {
    const parsed = parseImportFile(csv('email,first_name', ',Anne', '   ,Bob'));
    expect(parsed.issues.map((i) => [i.row, i.code, i.message])).toEqual([[2, 'EMAIL_MISSING', 'Adresse e-mail manquante'], [3, 'EMAIL_MISSING', 'Adresse e-mail manquante']]);
  });

  it('lists the columns it does not know and the separator it used', () => {
    const parsed = parseImportFile('email;first_name;Téléphone;service;\na@x.fr;A;0102;Finance;');
    expect(parsed.ignoredColumns).toEqual(['Téléphone']);
    expect(parsed.delimiter).toBe(';');
    expect(parseImportFile('email,nom\na@x.fr,B').delimiter).toBe(',');
  });

  it('keeps the address typed on a refused line and a reason code on every line', () => {
    const plan = classifyImport(parseImportFile(csv('email', 'bad', 'a@x.fr', 'a@x.fr')), [person({ email: 'z@x.fr' })], noGroups);
    expect(plan.rows.map((r) => [r.row, r.email, r.code])).toEqual([[2, 'bad', 'EMAIL_INVALID'], [3, 'a@x.fr', 'NEW'], [4, 'a@x.fr', 'DUPLICATE_IN_FILE']]);
  });

  it('structures the warnings and gives the table what the file says about each person', () => {
    const groups: ImportGroups = { manual: new Map([['équipe a', { id: 'g1', name: 'Équipe A' }]]), automaticNames: new Set(['finance']) };
    const plan = classifyImport(parseImportFile(csv('email,first_name,last_name,department,groups', 'a@x.fr,Anne,,Finance,Équipe A | Finance | Inconnu')), [], groups);
    const [row] = plan.rows;
    expect(row.code).toBe('NEW');
    expect(row.notes).toEqual([{ code: 'NAME_MISSING', fields: ['lastName'] }, { code: 'GROUP_AUTOMATIC', value: 'Finance' }, { code: 'GROUP_UNKNOWN', value: 'Inconnu' }]);
    expect(row.person).toEqual({ firstName: 'Anne', lastName: '', department: 'Finance', groups: ['Équipe A', 'Finance', 'Inconnu'] });
  });

  it('marks existing people and gives restored ones their codes', () => {
    const plan = classifyImport(parseImportFile(csv('email,department', 'here@x.fr,', 'gone@x.fr,Ventes', 'dept@x.fr,Finance')), [person({ email: 'here@x.fr' }), person({ email: 'gone@x.fr', deletedAt: new Date() }), person({ email: 'dept@x.fr', department: 'Ventes' })], noGroups);
    expect(plan.rows.map((r) => r.code)).toEqual(['ALREADY_PRESENT', 'RESTORED', 'UPDATED']);
  });

  // Audit of 2026-12-10 / decision of 2026-12-11: a member limited to some groups imports for their groups only.
  const oneGroup = { manual: [{ id: 'g-a', name: 'Équipe A' }], automatic: [] };
  const twoGroups = { manual: [{ id: 'g-a', name: 'Équipe A' }, { id: 'g-b', name: 'Équipe B' }], automatic: [] };
  const withGroups: ImportGroups = { manual: new Map([['équipe a', { id: 'g-a', name: 'Équipe A' }], ['équipe b', { id: 'g-b', name: 'Équipe B' }]]), automaticNames: new Set() };

  it('skips a line naming someone outside the scope, present or archived, and changes nothing for them', () => {
    const inside = person({ email: 'in@x.fr', department: 'Ventes' });
    const outside = person({ email: 'out@x.fr', department: 'Ventes' });
    const archivedOutside = person({ email: 'gone@x.fr', deletedAt: new Date() });
    const plan = classifyImport(parseImportFile(csv('email,department', 'in@x.fr,Finance', 'out@x.fr,Finance', 'gone@x.fr,', 'new@x.fr,')), [inside, outside, archivedOutside], noGroups, { employeeIds: [inside.id], placement: oneGroup });
    expect(plan.rows.map((r) => [r.email, r.code])).toEqual([['in@x.fr', 'UPDATED'], ['out@x.fr', 'OUT_OF_SCOPE'], ['gone@x.fr', 'OUT_OF_SCOPE'], ['new@x.fr', 'NEW']]);
    expect(plan.updates.map((u) => u.id)).toEqual([inside.id]);
    expect(plan.restores).toEqual([]);
    expect(plan.creates.map((c) => c.email)).toEqual(['new@x.fr']);
  });

  it('without a scope (null), everybody of the organisation can be updated or restored, and new people go where the file says', () => {
    const plan = classifyImport(parseImportFile(csv('email,department', 'out@x.fr,Finance', 'gone@x.fr,', 'new@x.fr,')), [person({ email: 'out@x.fr', department: 'Ventes' }), person({ email: 'gone@x.fr', deletedAt: new Date() })], noGroups, null);
    expect(plan.rows.map((r) => r.code)).toEqual(['UPDATED', 'RESTORED', 'NEW']);
    expect(plan.creates[0].groupIds).toEqual([]);
  });

  it('a new person of a member with one group is put in it, and the line says so', () => {
    const plan = classifyImport(parseImportFile(csv('email', 'new@x.fr')), [], noGroups, { employeeIds: [], placement: oneGroup });
    expect(plan.creates[0].groupIds).toEqual(['g-a']);
    expect(plan.rows[0].notes).toContainEqual({ code: 'GROUP_ADDED_FOR_SCOPE', value: 'Équipe A' });
  });

  it('a new person of a member with several groups needs one of them in the file, otherwise the line is refused', () => {
    const plan = classifyImport(parseImportFile(csv('email,groups', 'named@x.fr,Équipe B', 'bare@x.fr,')), [], withGroups, { employeeIds: [], placement: twoGroups });
    expect(plan.rows.map((r) => [r.email, r.action, r.code])).toEqual([['named@x.fr', 'create', 'NEW'], ['bare@x.fr', 'invalid', 'NO_GROUP_IN_SCOPE']]);
    expect(plan.rows[1].message).toMatch(/Équipe A, Équipe B/);
    expect(plan.creates.map((c) => c.email)).toEqual(['named@x.fr']);
  });

  it('an empty scope touches nobody already here and adds nobody', () => {
    const plan = classifyImport(parseImportFile(csv('email', 'out@x.fr', 'new@x.fr')), [person({ email: 'out@x.fr' })], noGroups, { employeeIds: [], placement: { manual: [], automatic: [] } });
    expect(plan.rows.map((r) => r.code)).toEqual(['OUT_OF_SCOPE', 'NO_GROUP_IN_SCOPE']);
  });
});
