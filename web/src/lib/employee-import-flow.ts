// The pure rules of the « Importer des employés » journey: is this file worth sending, how the preview's lines are sorted, searched and paged, what a
// line means in plain words (and how to fix it), and what the preview / result say as a whole. Everything that decides is the API's (import-plan.ts):
// this only words it and arranges it. No chiffre is made up here: every count comes from the API's counts or from its own lines.

import { ACTION_LABELS, type ImportCounts, type ImportRow } from './employee-import-report';
import { inFrench, type Translator } from './employee-i18n';

export const MAX_ROWS = 2000;
/** The API accepts up to 1 MB of JSON for this route. */
export const MAX_BYTES = 900_000;

export type FileProblemKind = 'empty' | 'no-rows' | 'excel' | 'not-csv' | 'binary' | 'too-big' | 'too-many-rows' | 'unreadable' | 'no-email-column' | 'server';
export type FileProblem = { kind: FileProblemKind; title: string; text: string };

/** First look at a chosen file, before reading it: Excel files, other formats and empty files are named, with what to do. Returns null when it may be read. */
export function checkFileBeforeReading(file: { name: string; size: number }, t: Translator = inFrench): FileProblem | null {
  const extension = file.name.includes('.') ? file.name.split('.').pop()!.toLowerCase() : '';
  if (['xlsx', 'xls', 'xlsm', 'ods', 'numbers'].includes(extension)) {
    return { kind: 'excel', title: t('C’est un classeur, pas un fichier CSV'), text: t('Dans Excel ou Google Sheets, choisissez Enregistrer sous (ou Télécharger) puis « CSV », et importez ce fichier-là.') };
  }
  if (extension !== 'csv' && extension !== 'txt') {
    return { kind: 'not-csv', title: t('Ce fichier n’est pas un CSV'), text: t('Choisissez un fichier .csv. Le modèle à télécharger est déjà au bon format.') };
  }
  if (file.size === 0) return { kind: 'empty', title: t('Ce fichier est vide'), text: t('Ajoutez-y vos collaborateurs sous la ligne des noms de colonnes, puis choisissez-le à nouveau.') };
  if (file.size > MAX_BYTES) {
    return { kind: 'too-big', title: t('Ce fichier est trop volumineux'), text: t('Il pèse {size} : le maximum est de 0,9 Mo. Découpez-le en plusieurs fichiers.', { size: formatBytes(file.size) }) };
  }
  return null;
}

/** Second look, on the decoded text: binary content under a .csv name, then the line cap (the API counts again and decides). */
export function checkFileText(text: string, rows: number, t: Translator = inFrench): FileProblem | null {
  if (text.includes('\u0000')) return { kind: 'binary', title: t('Ce fichier n’est pas un fichier texte'), text: t('Il ressemble à un classeur renommé en .csv. Rouvrez-le dans votre tableur et enregistrez-le au format CSV.') };
  if (rows === 0) return { kind: 'no-rows', title: t('Ce fichier ne contient aucun collaborateur'), text: t('Il n’a que la ligne des noms de colonnes, ou rien du tout. Ajoutez une ligne par personne, puis choisissez-le à nouveau.') };
  if (rows > MAX_ROWS) {
    return { kind: 'too-many-rows', title: t('Ce fichier contient trop de lignes'), text: t('Il en compte environ {rows} : le maximum est de {max} par import. Découpez-le en plusieurs fichiers.', { rows, max: MAX_ROWS }) };
  }
  return null;
}

export function unreadableFile(t: Translator = inFrench): FileProblem {
  return { kind: 'unreadable', title: t('Ce fichier n’a pas pu être lu'), text: t('Il a peut-être été déplacé ou est ouvert dans un autre programme. Fermez-le, puis choisissez-le à nouveau.') };
}

/** An analysis the API refused (api: IMPORT_* codes): said as a problem with the file, with its own sentence, which is already in plain French. */
export function serverFileProblem(code: string | undefined, message: string, t: Translator = inFrench): FileProblem {
  if (code === 'IMPORT_NO_EMAIL_COLUMN') return { kind: 'no-email-column', title: t('La colonne « email » est introuvable'), text: t('Elle est obligatoire et doit figurer sur la première ligne du fichier, avec les autres noms de colonnes. Le plus simple : partez du modèle à télécharger.') };
  if (code === 'IMPORT_EMPTY') return { kind: 'empty', title: t('Ce fichier est vide'), text: message };
  if (code === 'IMPORT_TOO_MANY_ROWS') return { kind: 'too-many-rows', title: t('Ce fichier contient trop de lignes'), text: message };
  return { kind: 'server', title: t('Le fichier n’a pas pu être analysé'), text: message };
}

export function formatBytes(bytes: number, locale = 'fr-FR'): string {
  const number = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(n);
  if (bytes < 1000) return `${bytes} ${locale.startsWith('fr') ? 'o' : 'B'}`;
  if (bytes < 1_000_000) return `${number(bytes / 1000)} ${locale.startsWith('fr') ? 'Ko' : 'KB'}`;
  return `${number(bytes / 1_000_000)} ${locale.startsWith('fr') ? 'Mo' : 'MB'}`;
}

// ───────────────────────────── The preview's lines

export type RowFilter = 'all' | 'new' | 'existing' | 'warnings' | 'errors';

/** A duplicate line of the file: skipped, but it is an anomaly of the file, not a person already in Humely. */
export const isDuplicate = (row: ImportRow) => row.code === 'DUPLICATE_IN_FILE' || (row.code === undefined && row.action === 'skip' && row.message.startsWith('Doublon'));
const adds = (row: ImportRow) => row.action === 'create' || row.action === 'restore';

/**
 * The five views of the preview. They are not exclusive on purpose: a new person with a group not found is in « Nouveaux » (she will be added) and in
 * « À vérifier » (something to look at). « Déjà présents » is everyone already in Humely, changed or not.
 */
export function rowMatches(row: ImportRow, filter: RowFilter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'new': return adds(row);
    case 'existing': return row.action === 'update' || (row.action === 'skip' && !isDuplicate(row));
    case 'warnings': return isDuplicate(row) || (row.action !== 'invalid' && row.action !== 'skip' && row.warnings.length > 0);
    case 'errors': return row.action === 'invalid';
  }
}

export function countRows(rows: ImportRow[]): Record<RowFilter, number> {
  const counts: Record<RowFilter, number> = { all: rows.length, new: 0, existing: 0, warnings: 0, errors: 0 };
  for (const row of rows) for (const filter of ['new', 'existing', 'warnings', 'errors'] as const) if (rowMatches(row, filter)) counts[filter] += 1;
  return counts;
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** A search over what the table shows: address, names, department, groups and the line number. Accent- and case-blind. */
export function searchRows(rows: ImportRow[], query: string): ImportRow[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows;
  return rows.filter((row) => {
    const haystack = fold([row.row, row.email, row.person?.firstName, row.person?.lastName, row.person?.department, ...(row.person?.groups ?? [])].filter((v) => v !== undefined && v !== null).join(' '));
    return words.every((word) => haystack.includes(word));
  });
}

export type Page<T> = { items: T[]; page: number; pages: number; from: number; to: number; total: number };
export function paginate<T>(items: T[], page: number, size: number): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * size;
  return { items: items.slice(start, start + size), page: current, pages, from: items.length === 0 ? 0 : start + 1, to: Math.min(items.length, start + size), total: items.length };
}

// ───────────────────────────── What a line means, in words

export type RowTone = 'ok' | 'info' | 'muted' | 'warn' | 'error';
export type RowStatus = { tone: RowTone; label: string };
export type RowStory = { tone: RowTone; text: string; fix?: string };

/** The state of a line, in one word. */
export function rowStatus(row: ImportRow, t: Translator = inFrench): RowStatus {
  if (row.action === 'invalid') return { tone: 'error', label: t('Erreur') };
  if (isDuplicate(row)) return { tone: 'muted', label: t('Ignoré') };
  if (row.code === 'OUT_OF_SCOPE') return { tone: 'muted', label: t('Hors de vos groupes') };
  if (row.action === 'skip') return { tone: 'muted', label: t('Déjà présent') };
  if (row.action === 'update') return { tone: 'info', label: t('Mis à jour') };
  if (row.action === 'restore') return { tone: 'info', label: t('Restauré') };
  return { tone: 'ok', label: t(ACTION_LABELS.create) };
}

function missingNames(fields: Array<'firstName' | 'lastName'>, t: Translator): string {
  if (fields.length > 1) return t('Le prénom et le nom manquent');
  return fields[0] === 'firstName' ? t('Le prénom manque') : t('Le nom manque');
}

/**
 * What to tell the person about a line, in the order they need it: what happens to it, why, and what to correct. A refused line says it will not be
 * imported; a line that is imported but carries a point to check says what the point is. Falls back on the API's own sentences for an older API.
 */
export function explainRow(row: ImportRow, t: Translator = inFrench): RowStory[] {
  const stories: RowStory[] = [];
  const typed = row.email;
  switch (row.code) {
    case 'EMAIL_MISSING':
      stories.push({ tone: 'error', text: t('L’adresse e-mail est vide : sans elle, Humely ne peut pas identifier la personne. Cette ligne ne sera pas importée.'), fix: t('Renseignez la colonne email de cette ligne dans votre fichier, ou supprimez la ligne.') });
      break;
    case 'EMAIL_INVALID':
      stories.push({ tone: 'error', text: t('« {email} » n’a pas la forme d’une adresse e-mail (nom@entreprise.fr). Cette ligne ne sera pas importée.', { email: typed }), fix: t('Corrigez l’adresse dans votre fichier : une faute de frappe, un espace ou un @ manquant, par exemple.') });
      break;
    case 'EMAIL_TOO_LONG':
      stories.push({ tone: 'error', text: t('Cette adresse e-mail dépasse 255 caractères. Cette ligne ne sera pas importée.'), fix: t('Vérifiez qu’elle ne contient pas de texte collé par erreur.') });
      break;
    case 'NAME_TOO_LONG':
      stories.push({ tone: 'error', text: t('Le prénom ou le nom dépasse 120 caractères. Cette ligne ne sera pas importée.'), fix: t('Vérifiez que ces colonnes ne contiennent pas de texte collé par erreur.') });
      break;
    case 'DUPLICATE_IN_FILE':
      stories.push({ tone: 'warn', text: t('Cette adresse figure déjà à la ligne {ref} du fichier : c’est cette première ligne qui est gardée. Celle-ci est ignorée.', { ref: row.ref ?? 0 }), fix: t('Supprimez le doublon de votre fichier.') });
      break;
    case 'ALREADY_PRESENT':
      stories.push({ tone: 'muted', text: t('Déjà dans Humely : elle n’est pas recréée, et rien ne change pour elle.') });
      break;
    case 'UPDATED':
      stories.push({ tone: 'info', text: t('Déjà dans Humely : elle n’est pas recréée. {change}. Ses autres informations ne changent pas.', { change: row.message }) });
      break;
    case 'RESTORED':
      stories.push({ tone: 'info', text: t('Ancien employé : il est réactivé avec son historique (formations, résultats).') });
      break;
    case 'NO_GROUP_IN_SCOPE':
      stories.push({ tone: 'error', text: row.message, fix: t('Indiquez l’un de vos groupes dans la colonne groups de cette ligne.') });
      break;
    case 'OUT_OF_SCOPE':
      stories.push({ tone: 'muted', text: t('Cette personne est dans Humely, en dehors des groupes que vous gérez : la ligne est ignorée, rien ne change pour elle.'), fix: t('Demandez à un administrateur de l’organisation de l’importer s’il faut la modifier.') });
      break;
    case 'NEW':
      break;
    default:
      if (row.action === 'invalid' || row.action === 'skip') stories.push({ tone: row.action === 'invalid' ? 'error' : 'muted', text: row.message });
  }

  if (row.notes && row.notes.length > 0) {
    for (const note of row.notes) {
      if (note.code === 'NAME_MISSING') stories.push({ tone: 'warn', text: t('{what} : la fiche est créée « à compléter » (« — » en attendant).', { what: missingNames(note.fields, t) }), fix: t('Complétez-la ensuite dans Employés, ou renseignez la colonne dans le fichier.') });
      else if (note.code === 'GROUP_UNKNOWN') stories.push({ tone: 'warn', text: t('Le groupe « {group} » n’existe pas : la personne est importée sans ce groupe.', { group: note.value }), fix: t('Créez-le dans Groupes, puis réimportez le fichier : la personne y sera ajoutée.') });
      else if (note.code === 'GROUP_AUTOMATIC') stories.push({ tone: 'warn', text: t('« {group} » est un groupe automatique : il suit le département, il est ignoré ici.', { group: note.value }), fix: t('Renseignez la colonne department à la place.') });
      else if (note.code === 'GROUP_ADDED_FOR_SCOPE') stories.push({ tone: 'info', text: t('Votre accès est limité à certains groupes : la personne est ajoutée à votre groupe « {group} ».', { group: note.value }) });
      else if (note.code === 'DEPARTMENT_MANAGED') stories.push({ tone: 'warn', text: t('Son département est géré par l’annuaire connecté (Microsoft 365 ou Google Workspace) : celui du fichier est ignoré.') });
    }
  } else {
    for (const warning of row.warnings) stories.push({ tone: 'warn', text: warning });
  }
  return stories;
}

// ───────────────────────────── The whole, in a sentence

export type Verdict = { tone: 'ready' | 'attention' | 'empty' | 'blocked'; title: string; text: string };

export type PreviewFacts = {
  counts: ImportCounts;
  seats: { fits: boolean };
  warnings: number;
};

/** The first thing to say about a checked file: can it go, with or without a point to look at. Built from the API's own counts. */
export function previewVerdict({ counts, seats, warnings }: PreviewFacts, t: Translator = inFrench): Verdict {
  const importable = counts.create + counts.restore + counts.update;
  if (!seats.fits) return { tone: 'blocked', title: t('Import impossible pour le moment'), text: t('Le plafond de collaborateurs de votre abonnement serait dépassé. Le détail et la marche à suivre sont ci-dessous.') };
  if (importable === 0) {
    if (counts.invalid > 0 && counts.skip === 0) return { tone: 'empty', title: t('Aucune ligne ne peut être importée'), text: t('Chaque ligne du fichier a un problème. Corrigez-les dans votre fichier d’origine, puis importez-le à nouveau.') };
    if (counts.invalid > 0) return { tone: 'empty', title: t('Rien de nouveau à importer'), text: t('Les personnes valides de ce fichier sont déjà dans Humely. Les lignes refusées doivent être corrigées dans votre fichier pour pouvoir être importées.') };
    return counts.skip > 0
      ? { tone: 'empty', title: t('Rien à importer'), text: t('Toutes les personnes de ce fichier sont déjà dans Humely, sans rien à mettre à jour.') }
      : { tone: 'empty', title: t('Rien à importer'), text: t('Ce fichier ne contient aucune personne à ajouter.') };
  }
  if (counts.invalid > 0) return { tone: 'attention', title: t('Votre fichier est lisible, mais {count, plural, one {# ligne est refusée} other {# lignes sont refusées}}', { count: counts.invalid }), text: t('Les autres lignes peuvent être importées. Les lignes refusées ne le seront pas : corrigez-les dans votre fichier puis réimportez-le (les personnes déjà ajoutées ne sont pas recréées), ou continuez sans elles.') };
  if (warnings > 0) return { tone: 'attention', title: t('Votre fichier est prêt, avec {count, plural, one {# point à vérifier} other {# points à vérifier}}', { count: warnings }), text: t('Rien ne bloque l’import. Ces lignes seront importées, certaines informations du fichier ne pourront simplement pas être appliquées.') };
  return { tone: 'ready', title: t('Votre fichier est prêt à être importé'), text: t('Chaque ligne a été vérifiée. Relisez le récapitulatif, puis confirmez.') };
}

export type ResultVerdict = { tone: 'success' | 'attention' | 'partial' | 'failed'; title: string; text: string };

/** What the import really did, from the job the API returned: complete, complete with points to check, partial, or nothing imported. */
export function resultVerdict(input: { status: string; counts: ImportCounts; toComplete: number; warnings: number }, t: Translator = inFrench): ResultVerdict {
  const { counts } = input;
  const done = counts.create + counts.restore + counts.update;
  if (input.status === 'FAILED' || (done === 0 && counts.invalid > 0)) return { tone: 'failed', title: t('Aucune ligne n’a pu être importée'), text: t('Aucune personne n’a été ajoutée. Corrigez les lignes ci-dessous dans votre fichier d’origine, puis importez-le à nouveau.') };
  if (counts.invalid > 0) return { tone: 'partial', title: t('Import partiel : {count, plural, one {# ligne n’a pas pu être importée} other {# lignes n’ont pas pu être importées}}', { count: counts.invalid }), text: t('Les autres lignes sont bien dans Humely. Corrigez celles ci-dessous dans votre fichier puis importez-le à nouveau : les personnes déjà ajoutées ne seront pas recréées.') };
  if (done === 0) return { tone: 'success', title: t('Import terminé : rien à ajouter'), text: t('Toutes les personnes de ce fichier étaient déjà dans Humely.') };
  if (input.toComplete > 0 || input.warnings > 0) return { tone: 'attention', title: t('Import terminé, avec des points à vérifier'), text: t('Tout le monde est dans Humely. Quelques informations du fichier n’ont pas pu être appliquées : le détail est ci-dessous.') };
  return { tone: 'success', title: t('Import terminé'), text: t('Tout le monde est dans Humely.') };
}
