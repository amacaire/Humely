/**
 * Pure rules of the employee CSV import (no Nest, no database — Jest loads it directly). The same two functions serve the
 * preview ("what would happen") and the real import, so what a person is shown is exactly what is then done:
 *   parseImportFile()  — the text → clean entries + the lines refused on their own merits (invalid address, too long, duplicate in the file);
 *   classifyImport()   — those entries against the people already in the organisation → create / restore / update / skip.
 */
import { detectDelimiter, parseCsv } from '../common/csv';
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
export type ImportIssue = { row: number; kind: ImportIssueKind; message: string };

export type ParsedImport = {
  entries: ImportEntry[];
  issues: ImportIssue[];
  /** Data lines read (blank lines excluded) — what "N lignes" means everywhere. */
  totalRows: number;
  columns: Record<Column, boolean>;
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
  const rows = parseCsv(csvText, detectDelimiter(csvText));
  if (rows.length === 0) throw new ImportFileError('EMPTY', 'Le fichier CSV est vide.');

  const header = rows[0].map((cell) => cell.trim().toLowerCase());
  const index = { email: findColumn(header, 'email'), firstName: findColumn(header, 'firstName'), lastName: findColumn(header, 'lastName'), department: findColumn(header, 'department'), groups: findColumn(header, 'groups') };
  if (index.email === -1) throw new ImportFileError('NO_EMAIL_COLUMN', 'La colonne « email » est introuvable. Utilisez le modèle : la première ligne doit contenir les noms de colonnes.');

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

    if (!email || !EMAIL_RE.test(email)) { issues.push({ row, kind: 'invalid', message: `Adresse e-mail invalide : « ${rawEmail.trim()} »` }); return; }
    if (email.length > MAX_EMAIL_LENGTH) { issues.push({ row, kind: 'invalid', message: `Adresse e-mail trop longue (${MAX_EMAIL_LENGTH} caractères maximum) : ${email.slice(0, 40)}…` }); return; }
    if (firstName.length > MAX_NAME_LENGTH || lastName.length > MAX_NAME_LENGTH) { issues.push({ row, kind: 'invalid', message: `Prénom ou nom trop long (${MAX_NAME_LENGTH} caractères maximum) : ${email}` }); return; }
    const first = firstRowOf.get(email);
    if (first !== undefined) { issues.push({ row, kind: 'skipped', message: `Doublon dans le fichier (même adresse qu'à la ligne ${first}) : ${email}` }); return; }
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
    entries, issues, totalRows: dataRows.length,
    columns: { email: true, firstName: index.firstName !== -1, lastName: index.lastName !== -1, department: index.department !== -1, groups: index.groups !== -1 },
  };
}

/** Someone already in the organisation, as the import needs to know them. */
export type ExistingPerson = { id: string; email: string; deletedAt: Date | null; externalId: string | null; department: string | null };
/** The organisation's hand-managed groups by lower-cased name; automatic (department) groups are listed apart because a file cannot fill them. */
export type ImportGroups = { manual: Map<string, { id: string; name: string }>; automaticNames: Set<string> };

export type ImportAction = 'create' | 'restore' | 'update' | 'skip' | 'invalid';
export type ImportRowReport = {
  row: number;
  email: string;
  action: ImportAction;
  /** Plain-language reason for a skip / invalid line, or the notable point of an accepted one. */
  message: string;
  /** Anything worth knowing on a line that is still imported (a name left to complete, a group not found). */
  warnings: string[];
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

export function classifyImport(parsed: ParsedImport, existing: ExistingPerson[], groups: ImportGroups): ImportPlan {
  const present = new Map(existing.filter((e) => e.deletedAt === null).map((e) => [e.email, e]));
  const archived = new Map(existing.filter((e) => e.deletedAt !== null).map((e) => [e.email, e]));
  const plan: ImportPlan = { creates: [], restores: [], updates: [], rows: [], counts: { create: 0, restore: 0, update: 0, skip: 0, invalid: 0, toComplete: 0 } };

  const reports: ImportRowReport[] = parsed.issues.map((i) => ({ row: i.row, email: '', action: i.kind === 'invalid' ? 'invalid' : 'skip', message: i.message, warnings: [] }));

  for (const entry of parsed.entries) {
    const warnings: string[] = [];
    const groupIds: string[] = [];
    for (const name of entry.groupNames) {
      const key = name.toLowerCase();
      const found = groups.manual.get(key);
      if (found) groupIds.push(found.id);
      else if (groups.automaticNames.has(key)) warnings.push(`Groupe « ${name} » ignoré : c'est un groupe automatique, il suit le département.`);
      else warnings.push(`Groupe « ${name} » introuvable : créez-le d'abord dans Groupes.`);
    }
    const resolved: ResolvedEntry = { ...entry, groupIds };
    const missing = [entry.firstName === MISSING_NAME ? 'prénom' : null, entry.lastName === MISSING_NAME ? 'nom' : null].filter((x): x is string => x !== null);
    const nameNote = missing.length > 0 ? `${missing.join(' et ')} manquant${missing.length > 1 ? 's' : ''} : la fiche sera à compléter` : null;

    const here = present.get(entry.email);
    if (here) {
      const changesDepartment = entry.department !== null && entry.department !== here.department;
      if (changesDepartment && here.externalId) {
        warnings.push("Département ignoré : il est géré par Microsoft Entra.");
      }
      const department = changesDepartment && !here.externalId ? { from: here.department, to: entry.department! } : null;
      if (department || groupIds.length > 0) {
        plan.updates.push({ id: here.id, entry: resolved, department, groupIds });
        reports.push({ row: entry.row, email: entry.email, action: 'update', message: [department ? 'département mis à jour' : null, groupIds.length > 0 ? 'ajouté aux groupes du fichier' : null].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase()), warnings });
      } else {
        reports.push({ row: entry.row, email: entry.email, action: 'skip', message: 'Déjà présent, rien à mettre à jour', warnings });
      }
      continue;
    }

    const back = archived.get(entry.email);
    if (back) {
      // A restored person keeps the names they had for any name the file leaves empty (see EmployeesService.importCsv).
      plan.restores.push({ id: back.id, entry: resolved });
      reports.push({ row: entry.row, email: entry.email, action: 'restore', message: 'Ancien employé restauré avec son historique', warnings });
      continue;
    }

    plan.creates.push(resolved);
    if (nameNote) { warnings.unshift(nameNote); plan.counts.toComplete += 1; }
    reports.push({ row: entry.row, email: entry.email, action: 'create', message: 'Nouvel employé', warnings });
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
