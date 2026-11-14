import { createHash } from 'node:crypto';
import { CourseContentError, validateCourseDocument, type CourseItem } from './course-content';

// Pure module (Jest-testable): the interactive activities Humely designs and the organisations use. An activity template is one content (an email to analyse, a mailbox to
// investigate, a branching scenario, an association game, the password simulator) whose few customisable values are named. Using it makes an INDEPENDENT copy with those
// values filled in: nothing links the copy to the template, so changing or retiring the template never touches a course that already uses it.
//
// A parameter is defined by the literal text it stands for IN the content ("Alexandre Petit"): using the template replaces that text, everywhere, with what the author
// typed. A parameter may also name derived forms that must follow ("a.petit" for "Alexandre Petit"), as a pattern over the typed value — so the copy stays coherent.

export const ADVANCED_ACTIVITY_TYPES = ['EMAIL_HOTSPOT', 'INBOX_INVESTIGATION', 'SCENARIO', 'MATCHING_GAME', 'PASSWORD_SIMULATOR'] as const;
export type AdvancedActivityType = (typeof ADVANCED_ACTIVITY_TYPES)[number];
export const isAdvancedActivity = (item: { type: string }): boolean => (ADVANCED_ACTIVITY_TYPES as readonly string[]).includes(item.type);

export const MAX_PARAMETERS = 5;
export const MAX_ALIASES = 4;
export const DEFAULT_PARAMETER_LENGTH = 60;
export const PARAMETER_KINDS = ['text', 'person'] as const;

export class ActivityTemplateError extends Error {}

export type ParameterAlias = { literal: string; pattern: string };
export type ActivityParameter = { key: string; label: string; hint: string; kind: (typeof PARAMETER_KINDS)[number]; defaultValue: string; maxLength: number; aliases: ParameterAlias[] };

// Strings under these keys are structure, not text: never rewritten.
const STRUCTURAL_KEYS = new Set(['id', 'type', 'kind', 'mode', 'field', 'tone', 'assetId', 'embedUrl', 'captionsAssetId']);
const isStructural = (key: string | undefined): boolean => key !== undefined && (STRUCTURAL_KEYS.has(key) || /(Id|Ids)$/.test(key));

function mapStrings(value: unknown, fn: (text: string) => string, key?: string): unknown {
  if (typeof value === 'string') return isStructural(key) ? value : fn(value);
  if (Array.isArray(value)) return value.map((entry) => mapStrings(entry, fn, key));
  if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, mapStrings(v, fn, k)]));
  return value;
}

function containsText(value: unknown, literal: string, key?: string): boolean {
  if (typeof value === 'string') return !isStructural(key) && value.includes(literal);
  if (Array.isArray(value)) return value.some((entry) => containsText(entry, literal, key));
  if (value !== null && typeof value === 'object') return Object.entries(value as Record<string, unknown>).some(([k, v]) => containsText(v, literal, k));
  return false;
}

// --- derived forms -------------------------------------------------------------------------------------------------------------

const ascii = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9._-]/g, '');

/** The parts of a typed value a pattern can use: the whole value, and — for a person — the first name, the last name and the initial. */
function partsOf(value: string): Record<string, string> {
  const words = value.trim().split(/\s+/);
  const first = words[0] ?? '';
  const last = words.length > 1 ? words.slice(1).join(' ') : first;
  return { value: value.trim(), first, last, initial: first.charAt(0) };
}

/** `{value}`, `{first}`, `{last}`, `{initial}`, each with optional `:lower`, `:upper`, `:ascii` — "{initial:lower}.{last:ascii:lower}" turns "Marc Durand" into "m.durand". */
export function expandPattern(pattern: string, value: string): string {
  const parts = partsOf(value);
  return pattern.replace(/\{(value|first|last|initial)((?::(?:lower|upper|ascii))*)\}/g, (_match, name: string, modifiers: string) => {
    let text = parts[name];
    for (const modifier of modifiers.split(':').filter(Boolean)) text = modifier === 'lower' ? text.toLowerCase() : modifier === 'upper' ? text.toUpperCase() : ascii(text);
    return text;
  });
}

// --- the values an author types ------------------------------------------------------------------------------------------------

/** A typed value, made safe: plain text only (no control characters, no markup, no placeholder braces), trimmed, within the parameter's length. */
export function cleanValue(raw: unknown, parameter: ActivityParameter): string {
  if (typeof raw !== 'string') throw new ActivityTemplateError(`« ${parameter.label} » : une valeur est attendue.`);
  const text = raw.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[<>{}]/g, '').replace(/\s+/g, ' ').trim();
  if (text === '') throw new ActivityTemplateError(`« ${parameter.label} » : une valeur est attendue.`);
  if (text.length > parameter.maxLength) throw new ActivityTemplateError(`« ${parameter.label} » : ${parameter.maxLength} caractères au plus.`);
  if (parameter.kind === 'person' && text.split(' ').length < 2) throw new ActivityTemplateError(`« ${parameter.label} » : indiquez le prénom et le nom.`);
  return text;
}

/** An independent copy of the activity with the values filled in, under a new id. The values are the parameters' defaults unless given. */
export function instantiateActivity(content: CourseItem, parameters: readonly ActivityParameter[], values: Record<string, unknown>, newId: string): CourseItem {
  const replacements = new Map<string, string>();
  for (const parameter of parameters) {
    const value = values[parameter.key] === undefined ? parameter.defaultValue : cleanValue(values[parameter.key], parameter);
    replacements.set(parameter.defaultValue, value);
    for (const alias of parameter.aliases) replacements.set(alias.literal, expandPattern(alias.pattern, value));
  }
  const changing = [...replacements].filter(([literal, replacement]) => literal !== replacement);
  let copy: unknown = JSON.parse(JSON.stringify(content));
  if (changing.length > 0) {
    // One pass over the text, the longest literal first, so a replacement is never rewritten by a shorter literal.
    const lookup = new Map(changing);
    const pattern = new RegExp(changing.map(([literal]) => literal).sort((a, b) => b.length - a.length).map((l) => l.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');
    copy = mapStrings(copy, (text) => text.replace(pattern, (match) => lookup.get(match) ?? match));
  }
  const item = { ...(copy as CourseItem), id: newId } as CourseItem;
  return checkedItem(item);
}

/** The item as the studio would store it (validated); throws ActivityTemplateError when it is not a valid content. */
export function checkedItem(item: CourseItem): CourseItem {
  try {
    return validateCourseDocument({ version: 1, objectives: [], sections: [{ id: 'activity', title: '', items: [item] }] }).sections[0].items[0];
  } catch (error) {
    if (error instanceof CourseContentError) throw new ActivityTemplateError(`Activité invalide : ${error.message}`);
    throw error;
  }
}

// --- what a template declares ----------------------------------------------------------------------------------------------------

function text(value: unknown, field: string, max: number, { allowEmpty = false }: { allowEmpty?: boolean } = {}): string {
  if (value === undefined || value === null) { if (allowEmpty) return ''; throw new ActivityTemplateError(`${field} : valeur manquante.`); }
  if (typeof value !== 'string') throw new ActivityTemplateError(`${field} : texte attendu.`);
  const trimmed = value.trim();
  if (!allowEmpty && trimmed === '') throw new ActivityTemplateError(`${field} : valeur manquante.`);
  if (trimmed.length > max) throw new ActivityTemplateError(`${field} : ${max} caractères au plus.`);
  return trimmed;
}

/** The parameters an admin declares, checked against the content they customise: at most five, unique keys, a default that really is in the content, derived forms that
 * really follow from that default. Returns them in their stored shape. */
export function validateParameters(raw: unknown, content: CourseItem): ActivityParameter[] {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) throw new ActivityTemplateError('Paramètres : liste attendue.');
  if (raw.length > MAX_PARAMETERS) throw new ActivityTemplateError(`Au plus ${MAX_PARAMETERS} paramètres par activité.`);
  const keys = new Set<string>();
  return raw.map((entry, index): ActivityParameter => {
    const where = `Paramètre ${index + 1}`;
    if (typeof entry !== 'object' || entry === null || Array.isArray(entry)) throw new ActivityTemplateError(`${where} : format invalide.`);
    const e = entry as Record<string, unknown>;
    const key = text(e.key, `${where} (clé)`, 30);
    if (!/^[a-z][a-z0-9_]*$/.test(key)) throw new ActivityTemplateError(`${where} : la clé ne peut contenir que des minuscules, chiffres et _ (et commencer par une lettre).`);
    if (keys.has(key)) throw new ActivityTemplateError(`${where} : la clé « ${key} » est déjà utilisée.`);
    keys.add(key);
    const kind = e.kind === undefined ? 'text' : e.kind;
    if (!(PARAMETER_KINDS as readonly unknown[]).includes(kind)) throw new ActivityTemplateError(`${where} : type inconnu.`);
    const maxLength = e.maxLength === undefined ? DEFAULT_PARAMETER_LENGTH : e.maxLength;
    if (typeof maxLength !== 'number' || !Number.isInteger(maxLength) || maxLength < 2 || maxLength > 120) throw new ActivityTemplateError(`${where} : la longueur maximale doit être entre 2 et 120.`);
    const defaultValue = text(e.defaultValue, `${where} (valeur par défaut)`, maxLength);
    if (defaultValue.length < 2) throw new ActivityTemplateError(`${where} : la valeur par défaut doit faire au moins 2 caractères.`);
    if (!containsText(content, defaultValue)) throw new ActivityTemplateError(`${where} : « ${defaultValue} » n’apparaît pas dans l’activité : la valeur par défaut doit être le texte que le paramètre remplace.`);
    const rawAliases = e.aliases === undefined || e.aliases === null ? [] : e.aliases;
    if (!Array.isArray(rawAliases) || rawAliases.length > MAX_ALIASES) throw new ActivityTemplateError(`${where} : au plus ${MAX_ALIASES} formes dérivées.`);
    const aliases = rawAliases.map((alias, i): ParameterAlias => {
      const a = (alias ?? {}) as Record<string, unknown>;
      const literal = text(a.literal, `${where}, forme ${i + 1} (texte)`, 80);
      const pattern = text(a.pattern, `${where}, forme ${i + 1} (modèle)`, 120);
      if (!containsText(content, literal)) throw new ActivityTemplateError(`${where} : « ${literal} » n’apparaît pas dans l’activité.`);
      if (expandPattern(pattern, defaultValue) !== literal) throw new ActivityTemplateError(`${where} : le modèle « ${pattern} » donne « ${expandPattern(pattern, defaultValue)} » avec la valeur par défaut, pas « ${literal} ».`);
      return { literal, pattern };
    });
    return { key, label: text(e.label, `${where} (libellé)`, 60), hint: text(e.hint, `${where} (aide)`, 200, { allowEmpty: true }), kind: kind as ActivityParameter['kind'], defaultValue, maxLength, aliases };
  });
}

// --- the empreinte that lets the server recognise an activity it authorised --------------------------------------------------------

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value as Record<string, unknown>).sort().map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(value);
}

/** A hash of the activity's whole content EXCEPT its own id (a duplicated activity gets a new id and keeps its fingerprint). Two activities with the same fingerprint are the
 * same activity: this is how an organisation's course is checked to hold only activities that came from the library (or were already in it). */
export function itemFingerprint(item: CourseItem): string {
  const { id: _id, ...rest } = item as CourseItem & { id: string };
  void _id;
  return createHash('sha256').update(canonical(rest)).digest('hex');
}

/** The fingerprints of the interactive activities of a list of contents. */
export function activityFingerprints(items: readonly CourseItem[]): string[] {
  return items.filter(isAdvancedActivity).map(itemFingerprint);
}
