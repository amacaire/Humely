/**
 * Pure rules of the employee CSV import (no Nest, no database — Jest loads it directly). The same two functions serve the
 * preview ("what would happen") and the real import, so what a person is shown is exactly what is then done:
 *   parseImportFile()  — the text → clean entries + the lines refused on their own merits (invalid address, too long, duplicate in the file);
 *   classifyImport()   — those entries against the people already in the organisation → create / restore / update / skip.
 */
import { detectDelimiter, parseCsv } from '../common/csv';
import { placeInScope, placementRefusal, type PlacementScope } from './scope-placement';
import { normalizeDepartment } from '../groups/department-rules';

export const MAX_IMPORT_ROWS = 2000;
export const MAX_EMAIL_LENGTH = 255;
export const MAX_NAME_LENGTH = 120;
/** What stands in for a name the file does not give. The "À compléter" segment looks for it; invitations greet without it. */
export const MISSING_NAME = '—';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const COLUMN_ALIASES = {
  email: ['email', 'e-mail', 'mail', 'adresse e-mail', 'adresse email'],
  firstName: ['first_name', 'firstname', 'prenom', 'prénom'],
  lastName: ['last_name', 'lastname', 'nom'],
  department: ['department', 'departement', 'département', 'service'],
  groups: ['groups', 'group', 'groupes', 'groupe'],
} as const;
type Column = keyof typeof COLUMN_ALIASES;

export type ImportEntry = {
  /** Line of the file (the header is line 1). */
  row: number;
  email: string;
  firstName: string;
  lastName: string;
  /** At least one of the two names was given. */
  hasNames: boolean;
  department: string | null;
  /** Names of the hand-managed groups to put the person in (matched later against the organisation's groups). */
  groupNames: string[];
};

export type ImportIssueKind = 'invalid' | 'skipped';
/** Stable reason of a refused or skipped line, so the screen can explain it and say how to fix it without parsing a sentence. */
export type ImportIssueCode = 'EMAIL_MISSING' | 'EMAIL_INVALID' | 'EMAIL_TOO_LONG' | 'NAME_TOO_LONG' | 'DUPLICATE_IN_FILE';
export type ImportIssue = {
  row: number;
  kind: ImportIssueKind;
  code: ImportIssueCode;
  message: string;
  /** The address cell as typed (trimmed, capped), to recognise the line; empty when the cell is. */
  email: string;
  /** DUPLICATE_IN_FILE: the line holding the first occurrence, the one that is kept. */
  ref?: number;
};

export type ParsedImport = {
  entries: ImportEntry[];
  issues: ImportIssue[];
  /** Data lines read (blank lines excluded) — what "N lignes" means everywhere. */
  totalRows: number;
  columns: Record<Column, boolean>;
  /** Header cells the import does not know (e.g. « telephone »): left unread, said to the person so a misspelt column is noticed. */
  ignoredColumns: string[];
  /** What the first line was split on. */
  delimiter: ',' | ';';
};

export class ImportFileError extends Error {
  constructor(readonly code: 'EMPTY' | 'NO_EMAIL_COLUMN' | 'TOO_MANY_ROWS', message: string, readonly details?: Record<string, unknown>) {
    super(message);
  }
}

function findColumn(header: string[], column: Column): number {
  return header.findIndex((h) => (COLUMN_ALIASES[column] as readonly string[]).includes(h));
}

/** "Finance | Direction" → ['Finance', 'Direction'] (a pipe, never the CSV delimiter). Blank parts and repeats are dropped. */
export function splitGroupNames(cell: string | undefined): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const part of (cell ?? '').split('|')) {
    const name = part.trim().replace(/\s+/g, ' ');
    if (name && !seen.has(name.toLowerCase())) { seen.add(name.toLowerCase()); names.push(name); }
  }
  return names;
}

export function parseImportFile(csvText: string, maxRows = MAX_IMPORT_ROWS): ParsedImport {
  const delimiter = detectDelimiter(csvText);
  const rows = parseCsv(csvText, delimiter);
  if (rows.length === 0) throw new ImportFileError('EMPTY', 'Le fichier CSV est vide.');

  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const index = { email: findColumn(header, 'email'), firstName: findColumn(header, 'firstName'), lastName: findColumn(header, 'lastName'), department: findColumn(header, 'department'), groups: findColumn(header, 'groups') };
  if (index.email === -1) throw new ImportFileError('NO_EMAIL_COLUMN', 'La colonne « email » est introuvable. Utilisez le modèle : la première ligne doit contenir les noms de colonnes.');

  const recognised = new Set<string>(Object.values(COLUMN_ALIASES).flat());
  const ignoredColumns = rows[0].map((cell) => cell.trim()).filter((cell, i) => cell !== '' && !recognised.has(header[i]));
  const dataRows = rows.slice(1);
  // Never cut silently: a file over the cap is refused as a whole, with the numbers, so nobody believes the missing people were imported.
  if (dataRows.length > maxRows) {
    throw new ImportFileError('TOO_MANY_ROWS', `Le fichier contient ${dataRows.length} lignes ; le maximum est de ${maxRows} par import. Découpez-le en plusieurs fichiers.`, { rows: dataRows.length, max: maxRows });
  }

  const issues: ImportIssue[] = [];
  const entries: ImportEntry[] = [];
  const firstRowOf = new Map<string, number>();

  dataRows.forEach((cells, i) => {
    const row = i + 2;
    const rawEmail = cells[index.email] ?? '';
    const email = rawEmail.trim().toLowerCase();
    const firstName = (index.firstName === -1 ? '' : cells[index.firstName] ?? '').trim();
    const lastName = (index.lastName === -1 ? '' : cells[index.lastName] ?? '').trim();

    const typed = rawEmail.trim().slice(0, MAX_EMAIL_LENGTH);
    if (!email) { issues.push({ row, kind: 'invalid', code: 'EMAIL_MISSING', message: 'Adresse e-mail manquante', email: '' }); return; }
    if (!EMAIL_RE.test(email)) { issues.push({ row, kind: 'invalid', code: 'EMAIL_INVALID', message: `Adresse e-mail invalide : « ${rawEmail.trim()} »`, email: typed }); return; }
    if (email.length > MAX_EMAIL_LENGTH) { issues.push({ row, kind: 'invalid', code: 'EMAIL_TOO_LONG', message: `Adresse e-mail trop longue (${MAX_EMAIL_LENGTH} caractères maximum) : ${email.slice(0, 40)}…`, email: typed }); return; }
    if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) { issues.push({ row, kind: 'invalid', code: 'NAME_TOO_LONG', message: `Prénom ou nom trop long (${MAX_NAME_LENGTH} caractères maximum) : ${email}`, email }); return; }
    const first = firstRowOf.get(email);
    if (first !== undefined) { issues.push({ row, kind: 'skipped', code: 'DUPLICATE_IN_FILE', message: `Doublon dans le fichier (même adresse qu'à la ligne ${first}) : ${email}`, email, ref: first }); return; }
    firstRowOf.set(email, row);

    entries.push({
      row, email,
      firstName: firstName || MISSING_NAME, lastName: lastName || MISSING_NAME,
      hasNames: Boolean(firstName || lastName),
      department: index.department === -1 ? null : normalizeDepartment(cells[index.department]),
      groupNames: index.groups === -1 ? [] : splitGroupNames(cells[index.groups]),
    });
  });

  return {
    entries, issues, totalRows: dataRows.length, ignoredColumns, delimiter,
    columns: { email: true, firstName: index.firstName !== -1, lastName: index.lastName !== -1, department: index.department !== -1, groups: index.groups !== -1 },
  };
}

/** Someone already in the organisation, as the import needs to know them. */
export type ExistingPerson = { id: string; email: string; deletedAt: Date | null; externalId: string | null; department: string | null };
/** The organisation's hand-managed groups by lower-cased name; automatic (department) groups are listed apart because a file cannot fill them. */
export type ImportGroups = { manual: Map<string, { id: string; name: string }>; automaticNames: Set<string> };

export type ImportAction = 'create' | 'restore' | 'update' | 'skip' | 'invalid';
/** Why a line has its outcome: the reasons of a refused / skipped line (ImportIssueCode) or the plain outcome of an accepted one. */
export type ImportRowCode = ImportIssueCode | 'NEW' | 'RESTORED' | 'UPDATED' | 'ALREADY_PRESENT' | 'OUT_OF_SCOPE' | 'NO_GROUP_IN_SCOPE';
/** The same warnings as `warnings`, structured: the screen words them and says what to do. */
export type ImportNote =
  | { code: 'NAME_MISSING'; fields: Array<'firstName' | 'lastName'> }
  | { code: 'GROUP_UNKNOWN'; value: string }
  | { code: 'GROUP_AUTOMATIC'; value: string }
  | { code: 'DEPARTMENT_MANAGED' }
  /** A member limited to some groups: the new person is put in their only group (scope-placement.ts). */
  | { code: 'GROUP_ADDED_FOR_SCOPE'; value: string };
export type ImportRowReport = {
  row: number;
  email: string;
  action: ImportAction;
  code: ImportRowCode;
  /** Plain-language reason for a skip / invalid line, or the notable point of an accepted one. */
  message: string;
  /** Anything worth knowing on a line that is still imported (a name left to complete, a group not found). */
  warnings: string[];
  notes: ImportNote[];
  /** What the file says about this person (a name the file leaves empty is ''): shown in the preview table, never stored. Absent for a refused line. */
  person?: { firstName: string; lastName: string; department: string | null; groups: string[] };
  /** DUPLICATE_IN_FILE: the line kept. */
  ref?: number;
};
export type ResolvedEntry = ImportEntry & { groupIds: string[] };
export type ImportPlan = {
  creates: ResolvedEntry[];
  restores: Array<{ id: string; entry: ResolvedEntry }>;
  /** People already here: only the department and group memberships of the file are applied. */
  updates: Array<{ id: string; entry: ResolvedEntry; department: { from: string | null; to: string } | null; groupIds: string[] }>;
  rows: ImportRowReport[];
  counts: { create: number; restore: number; update: number; skip: number; invalid: number; toComplete: number };
};

/** What a member limited to some groups may do in an import: act on these people, and add new ones into these groups. */
export type ImportScope = { employeeIds: string[]; placement: PlacementScope };

/**
 * `scope` (null = a member with access to the whole organisation):
 *  - a line naming someone already here — present or archived — but outside the scope is skipped (OUT_OF_SCOPE): neither updated nor restored
 *    (audit of 2026-12-10; it used to change their department and groups, or bring them back);
 *  - a new person must land in one of the member's groups (decision of 2026-12-11, scope-placement.ts): put in their only group, or the line is
 *    refused (NO_GROUP_IN_SCOPE) when the file names none of their groups and they have several.
 */
export function classifyImport(parsed: ParsedImport, existing: ExistingPerson[], groups: ImportGroups, scope: ImportScope | null = null): ImportPlan {
  const allowed = scope === null ? null : new Set(scope.employeeIds);
  const present = new Map(existing.filter((e) => e.deletedAt === null).map((e) => [e.email, e]));
  const archived = new Map(existing.filter((e) => e.deletedAt !== null).map((e) => [e.email, e]));
  const plan: ImportPlan = { creates: [], restores: [], updates: [], rows: [], counts: { create: 0, restore: 0, update: 0, skip: 0, invalid: 0, toComplete: 0 } };

  const reports: ImportRowReport[] = parsed.issues.map((i) => ({ row: i.row, email: i.email, action: i.kind === 'invalid' ? 'invalid' : 'skip', code: i.code, message: i.message, warnings: [], notes: [], ...(i.ref !== undefined ? { ref: i.ref } : {}) }));

  for (const entry of parsed.entries) {
    const warnings: string[] = [];
    const notes: ImportNote[] = [];
    const groupIds: string[] = [];
    for (const name of entry.groupNames) {
      const key = name.toLowerCase();
      const found = groups.manual.get(key);
      if (found) groupIds.push(found.id);
      else if (groups.automaticNames.has(key)) { warnings.push(`Groupe « ${name} » ignoré : c'est un groupe automatique, il suit le département.`); notes.push({ code: 'GROUP_AUTOMATIC', value: name }); }
      else { warnings.push(`Groupe « ${name} » introuvable : créez-le d'abord dans Groupes.`); notes.push({ code: 'GROUP_UNKNOWN', value: name }); }
    }
    const resolved: ResolvedEntry = { ...entry, groupIds };
    const missing = [entry.firstName === MISSING_NAME ? 'prénom' : null, entry.lastName === MISSING_NAME ? 'nom' : null].filter((x): x is string => x !== null);
    const missingFields = [entry.firstName === MISSING_NAME ? ('firstName' as const) : null, entry.lastName === MISSING_NAME ? ('lastName' as const) : null].filter((x): x is 'firstName' | 'lastName' => x !== null);
    const person = { firstName: entry.firstName === MISSING_NAME ? '' : entry.firstName, lastName: entry.lastName === MISSING_NAME ? '' : entry.lastName, department: entry.department, groups: entry.groupNames };
    const nameNote = missing.length > 0 ? `${missing.join(' et ')} manquant${missing.length > 1 ? 's' : ''} : la fiche sera à compléter` : null;

    const known = present.get(entry.email) ?? archived.get(entry.email);
    if (known && allowed && !allowed.has(known.id)) {
      reports.push({ row: entry.row, email: entry.email, action: 'skip', code: 'OUT_OF_SCOPE', message: 'Personne en dehors de vos groupes : ligne ignorée, rien ne change pour elle', warnings: [], notes: [], person });
      continue;
    }

    const here = present.get(entry.email);
    if (here) {
      const changesDepartment = entry.department !== null && entry.department !== here.department;
      if (changesDepartment && here.externalId) {
        warnings.push("Département ignoré : il est géré par l'annuaire connecté (Microsoft 365 ou Google Workspace).");
        notes.push({ code: 'DEPARTMENT_MANAGED' });
      }
      const department = changesDepartment && !here.externalId ? { from: here.department, to: entry.department! } : null;
      if (department || groupIds.length > 0) {
        plan.updates.push({ id: here.id, entry: resolved, department, groupIds });
        reports.push({ row: entry.row, email: entry.email, action: 'update', code: 'UPDATED', message: [department ? 'département mis à jour' : null, groupIds.length > 0 ? 'ajouté aux groupes du fichier' : null].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()), warnings, notes, person });
      } else {
        reports.push({ row: entry.row, email: entry.email, action: 'skip', code: 'ALREADY_PRESENT', message: 'Déjà présent, rien à mettre à jour', warnings, notes, person });
      }
      continue;
    }

    const back = archived.get(entry.email);
    if (back) {
      // A restored person keeps the names they had for any name the file leaves empty (see EmployeesService.importCsv).
      plan.restores.push({ id: back.id, entry: resolved });
      reports.push({ row: entry.row, email: entry.email, action: 'restore', code: 'RESTORED', message: 'Ancien employé restauré avec son historique', warnings, notes, person });
      continue;
    }

    if (scope) {
      const placement = placeInScope({ groupIds: resolved.groupIds, department: entry.department }, scope.placement);
      if (!placement.ok) {
        reports.push({ row: entry.row, email: entry.email, action: 'invalid', code: 'NO_GROUP_IN_SCOPE', message: placementRefusal(placement.choices), warnings: [], notes: [], person });
        continue;
      }
      resolved.groupIds = placement.groupIds;
      if (placement.added) { warnings.push(`Ajoutée à votre groupe « ${placement.added.name} ».`); notes.push({ code: 'GROUP_ADDED_FOR_SCOPE', value: placement.added.name }); }
    }
    plan.creates.push(resolved);
    if (nameNote) { warnings.unshift(nameNote); notes.unshift({ code: 'NAME_MISSING', fields: missingFields }); plan.counts.toComplete += 1; }
    reports.push({ row: entry.row, email: entry.email, action: 'create', code: 'NEW', message: 'Nouvel employé', warnings, notes, person });
  }

  plan.rows = reports.sort((a, b) => a.row - b.row);
  for (const r of plan.rows) plan.counts[r.action] += 1;
  return plan;
}

/** Counts shown to the person, in the order they read them. */
export function summarizePlan(plan: ImportPlan) {
  return { ...plan.counts, people: plan.counts.create + plan.counts.restore };
}

/** Lines the report lists apart from the "Nouvel employé" ones: refused, skipped or carrying a warning. */
export function notableRows(rows: ImportRowReport[]): ImportRowReport[] {
  return rows.filter((r) => r.action === 'invalid' || r.action === 'skip' || r.warnings.length > 0 || r.action === 'restore' || r.action === 'update');
}
