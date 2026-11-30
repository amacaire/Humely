// The pure rules of the « Ajouter un employé » form: what an address looks like, which departments exist (those in use plus those an automatic group
// follows), what a typed department means (a known one, one with an automatic group, a new one), and how a list of groups is searched. The API decides
// everything that is written (employees.service create, department-rules.ts): this only tells the person, before the click, what will happen.

import { inFrench, type Translator } from './employee-i18n';

/** The same address check as the profile's form and the API's first filter: what `type="email"` would refuse, said in words before the click. */
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** What people paste into the address field: « Marie Dupont <marie@x.fr> », a `mailto:` link, spaces around. The address itself is never altered. */
export function extractEmail(raw: string): string {
  const text = raw.trim();
  const angle = text.match(/<\s*([^<>\s]+@[^<>\s]+)\s*>/);
  return (angle ? angle[1] : text.replace(/^mailto:/i, '')).trim();
}

export type EmailState = 'empty' | 'valid' | 'invalid';
export const emailState = (raw: string): EmailState => (raw.trim() === '' ? 'empty' : EMAIL.test(extractEmail(raw)) ? 'valid' : 'invalid');

export type RequiredField = 'firstName' | 'lastName' | 'email';

export function missingFields(input: { firstName: string; lastName: string; email: string }): RequiredField[] {
  const missing: RequiredField[] = [];
  if (!input.firstName.trim()) missing.push('firstName');
  if (!input.lastName.trim()) missing.push('lastName');
  if (emailState(input.email) !== 'valid') missing.push('email');
  return missing;
}

/** « Il manque le prénom et l’e-mail » — why the button is not ready, in words. */
export function missingSentence(missing: RequiredField[], t: Translator = inFrench): string {
  const names: Record<RequiredField, string> = { firstName: t('le prénom'), lastName: t('le nom'), email: t('une adresse e-mail valide') };
  const list = missing.map((field) => names[field]);
  const joined = list.length <= 1 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} ${t('et')} ${list[list.length - 1]}`;
  return t('Pour ajouter la personne, indiquez : {fields}.', { fields: joined });
}

// ───────────────────────────── Departments

/** Same normalisation as the API (department-rules.ts): trimmed, inner spaces collapsed. */
export const normalizeDepartment = (value: string) => value.trim().replace(/\s+/g, ' ');
/** Departments are the same without regard to case: « Finance » and « FINANCE ». */
export const departmentKey = (value: string) => normalizeDepartment(value).toLocaleLowerCase('fr-FR');

export type KnownDepartment = {
  name: string;
  /** People in it (0 when only an automatic group follows it). */
  count: number;
  /** The automatic group that follows this department, if there is one. */
  group: string | null;
};

/**
 * The departments that really exist: those people are in (the API's list) and those an automatic group follows, merged without regard to case. The
 * spelling in use wins over the group's rule. Most people first, then alphabetical.
 */
export function knownDepartments(inUse: Array<{ department: string; count: number }>, groups: Array<{ name: string; departmentRule?: string | null }>): KnownDepartment[] {
  const byKey = new Map<string, KnownDepartment>();
  for (const { department, count } of inUse) {
    const key = departmentKey(department);
    if (key) byKey.set(key, { name: normalizeDepartment(department), count, group: null });
  }
  for (const group of groups) {
    if (!group.departmentRule) continue;
    const key = departmentKey(group.departmentRule);
    if (!key) continue;
    const known = byKey.get(key);
    if (known) known.group = known.group ?? group.name;
    else byKey.set(key, { name: normalizeDepartment(group.departmentRule), count: 0, group: group.name });
  }
  return [...byKey.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'));
}

export type DepartmentMatch =
  | { kind: 'empty' }
  /** A department that exists and has an automatic group: the person joins it. `canonical` is the spelling to store. */
  | { kind: 'with-group'; canonical: string; group: string }
  | { kind: 'existing'; canonical: string }
  | { kind: 'new'; canonical: string };

/** What the typed department means, for the sentence under the field. */
export function matchDepartment(typed: string, known: KnownDepartment[]): DepartmentMatch {
  const key = departmentKey(typed);
  if (!key) return { kind: 'empty' };
  const found = known.find((department) => departmentKey(department.name) === key);
  if (!found) return { kind: 'new', canonical: normalizeDepartment(typed) };
  return found.group ? { kind: 'with-group', canonical: found.name, group: found.group } : { kind: 'existing', canonical: found.name };
}

const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLocaleLowerCase('fr-FR');

/** The names that contain what was typed (accent- and case-blind), the ones that start with it first. */
export function searchByName<T extends { name: string }>(items: T[], query: string): T[] {
  const q = fold(query.trim());
  if (!q) return items;
  const starts: T[] = [];
  const contains: T[] = [];
  for (const item of items) {
    const name = fold(item.name);
    if (name.startsWith(q)) starts.push(item);
    else if (name.includes(q)) contains.push(item);
  }
  return [...starts, ...contains];
}

/** Beyond this many groups the list gets a search box and a height limit: a hundred groups are found by typing, not by scrolling. */
export const GROUP_SEARCH_FROM = 7;
