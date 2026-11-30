// The pure rules of the « Nouveau groupe » form and of the member picker: how people are named and told apart, how a selection grows and shrinks (a set
// of ids: nobody is ever twice in it, and a search or a filter never touches it), what the list on screen is « of », and what a typed department means for
// an automatic group. What is written is the API's (groups.service create): this tells the person, before the click, what they are about to create.

import { inFrench, type Translator } from './employee-i18n';
import { departmentKey, normalizeDepartment } from './employee-add';

/** The API creates a group with at most this many first members (CreateGroupDto: ArrayMaxSize). */
export const MAX_NEW_GROUP_MEMBERS = 5000;
export const GROUP_NAME_MAX = 120;

export type PickerPerson = { id: string; firstName: string; lastName: string; email: string; status: 'ACTIVE' | 'INACTIVE'; groups: { id: string; name: string }[] };

export const initialsOf = (person: Pick<PickerPerson, 'firstName' | 'lastName'>) => `${person.firstName[0] ?? ''}${person.lastName[0] ?? ''}`.toUpperCase() || '·';
export const fullNameOf = (person: Pick<PickerPerson, 'firstName' | 'lastName'>) => `${person.firstName} ${person.lastName}`.trim();

/** Last name, then first name, accent-blind: how people are listed in a review. */
export function sortPeople<T extends Pick<PickerPerson, 'firstName' | 'lastName'>>(people: T[]): T[] {
  return [...people].sort((a, b) => a.lastName.localeCompare(b.lastName, 'fr') || a.firstName.localeCompare(b.firstName, 'fr'));
}

// ───────────────────────────── The selection

/** Adds ids to a selection. Nobody is added twice; people who are already members of the group being filled are never added. Reports how many were really new. */
export function addToSelection(selected: Set<string>, ids: string[], exclude: ReadonlySet<string> = new Set()): { next: Set<string>; added: number } {
  const next = new Set(selected);
  let added = 0;
  for (const id of ids) if (!exclude.has(id) && !next.has(id)) { next.add(id); added += 1; }
  return { next, added };
}

export function removeFromSelection(selected: Set<string>, ids: string[]): { next: Set<string>; removed: number } {
  const next = new Set(selected);
  let removed = 0;
  for (const id of ids) if (next.delete(id)) removed += 1;
  return { next, removed };
}

export function toggleInSelection(selected: Set<string>, id: string): Set<string> {
  const next = new Set(selected);
  if (!next.delete(id)) next.add(id);
  return next;
}

// ───────────────────────────── What the list is « of »

export type PickerScope = { search: string; unassigned: boolean; department: string };
export const isScoped = (scope: PickerScope) => scope.search.trim() !== '' || scope.unassigned || scope.department !== '';

/**
 * The sentence above the list: how many people it holds and what narrows it. The « add » action beneath it applies to exactly this, never to more:
 * « 24 personnes · recherche « ma » · sans groupe · département Finance ».
 */
export function scopeSentence(total: number, scope: PickerScope, t: Translator = inFrench): string {
  const parts = [t('{count, plural, one {# personne} other {# personnes}}', { count: total })];
  if (scope.search.trim()) parts.push(t('recherche « {term} »', { term: scope.search.trim() }));
  if (scope.unassigned) parts.push(t('sans groupe'));
  if (scope.department) parts.push(t('département {department}', { department: scope.department }));
  return parts.join(' · ');
}

// ───────────────────────────── Automatic groups: the department

export type GroupDepartment = { department: string; count: number; group: { id: string; name: string } | null };

export type DepartmentChoice =
  | { kind: 'empty' }
  /** A department that has people and no automatic group yet. */
  | { kind: 'free'; department: string; count: number }
  /** Already followed by a group: a second one is refused by the API. */
  | { kind: 'taken'; department: string; groupName: string }
  /** Nobody has it yet: the group is created empty and fills when a person gets it. */
  | { kind: 'new'; department: string };

export function chooseDepartment(typed: string, known: GroupDepartment[]): DepartmentChoice {
  const key = departmentKey(typed);
  if (!key) return { kind: 'empty' };
  const found = known.find((d) => departmentKey(d.department) === key);
  if (!found) return { kind: 'new', department: normalizeDepartment(typed) };
  return found.group ? { kind: 'taken', department: found.department, groupName: found.group.name } : { kind: 'free', department: found.department, count: found.count };
}

// ───────────────────────────── Validation and wording

export type GroupFormState = { name: string; mode: 'manual' | 'department'; department: string; members: number };

export function formProblems(state: GroupFormState, known: GroupDepartment[]): { name: boolean; department: 'empty' | 'taken' | null; tooMany: boolean } {
  const choice = chooseDepartment(state.department, known);
  return {
    name: state.name.trim() === '',
    department: state.mode === 'department' ? (choice.kind === 'empty' ? 'empty' : choice.kind === 'taken' ? 'taken' : null) : null,
    tooMany: state.mode === 'manual' && state.members > MAX_NEW_GROUP_MEMBERS,
  };
}

/** The footer's recap: « Finance · Sélection manuelle · 12 personnes ». */
export function recapSentence(state: GroupFormState, known: GroupDepartment[], t: Translator = inFrench): string {
  const parts: string[] = [state.name.trim() || t('Sans nom')];
  if (state.mode === 'manual') {
    parts.push(t('Sélection manuelle'));
    parts.push(t('{count, plural, =0 {aucun membre pour l’instant} one {# membre} other {# membres}}', { count: state.members }));
  } else {
    const choice = chooseDepartment(state.department, known);
    parts.push(t('Suit le département {department}', { department: choice.kind === 'empty' ? '…' : choice.department }));
    if (choice.kind === 'free') parts.push(t('{count, plural, one {# personne aujourd’hui} other {# personnes aujourd’hui}}', { count: choice.count }));
  }
  return parts.join(' · ');
}
