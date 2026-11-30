// What a change of access means, in words and figures, before it is saved — pure functions over the permission catalogue the API serves. The screens speak in
// modules and levels (Aucun / Consulter / Gérer); this says, module by module, what moves, so that nobody saves rights they did not understand.

import { tr } from './i18n';
import { levelOf, type Level, type PermissionCategory } from './access';

const LEVEL_WORD: Record<Level, string> = { none: 'Aucun', view: 'Consulter', manage: 'Gérer', custom: 'Sur mesure' };
export const levelWord = (level: Level) => tr(LEVEL_WORD[level]);

export type ModuleChange = { key: string; label: string; from: Level; to: Level; added: number; removed: number };

/** Per module of the catalogue: its level before and after, and how many permissions it gained and lost — only the modules that actually changed. */
export function moduleChanges(catalog: PermissionCategory[], before: Set<string>, after: Set<string>): ModuleChange[] {
  const out: ModuleChange[] = [];
  for (const category of catalog) {
    const keys = category.permissions.map((p) => p.key);
    const added = keys.filter((k) => after.has(k) && !before.has(k)).length;
    const removed = keys.filter((k) => before.has(k) && !after.has(k)).length;
    if (added === 0 && removed === 0) continue;
    out.push({ key: category.key, label: category.label, from: levelOf(category, before), to: levelOf(category, after), added, removed });
  }
  return out;
}

/** « Campagnes : Consulter → Gérer », or, inside one level, « Rapports : 2 droits ajoutés ». */
export function moduleChangeLine(change: ModuleChange): string {
  if (change.from !== change.to) return tr('{module} : {from} → {to}', { module: tr(change.label), from: levelWord(change.from), to: levelWord(change.to) });
  const parts = [
    change.added ? tr('{count, plural, one {# droit ajouté} other {# droits ajoutés}}', { count: change.added }) : '',
    change.removed ? tr('{count, plural, one {# droit retiré} other {# droits retirés}}', { count: change.removed }) : '',
  ].filter(Boolean);
  return `${tr(change.label)} : ${parts.join(', ')}`;
}

export type ScopeValue = string[] | null;
/** « Tous les employés », « 2 groupes », or « Aucun employé » — the reach of a person. */
export function scopeWord(scope: ScopeValue, groupName?: (id: string) => string | undefined): string {
  if (scope === null) return tr('Tous les employés');
  if (scope.length === 0) return tr('Aucun employé');
  const names = groupName ? (scope.map(groupName).filter(Boolean) as string[]) : [];
  return names.length === scope.length && names.length <= 2 ? names.join(', ') : tr('{count, plural, one {# groupe} other {# groupes}}', { count: scope.length });
}

export type AccessSnapshot = { roleLabel: string; permissions: Set<string>; scope: ScopeValue };

/** Every line of what a save would change: the role, the reach, then each module that moves. Empty when nothing changes. */
export function describeAccessChange(before: AccessSnapshot, after: AccessSnapshot, catalog: PermissionCategory[], groupName?: (id: string) => string | undefined): string[] {
  const lines: string[] = [];
  if (before.roleLabel !== after.roleLabel) lines.push(tr('Rôle : {from} → {to}', { from: before.roleLabel, to: after.roleLabel }));
  const sameScope = (before.scope === null) === (after.scope === null) && (before.scope === null || (after.scope !== null && before.scope.length === after.scope.length && before.scope.every((id) => after.scope!.includes(id))));
  if (!sameScope) lines.push(tr('Employés accessibles : {from} → {to}', { from: scopeWord(before.scope, groupName), to: scopeWord(after.scope, groupName) }));
  for (const change of moduleChanges(catalog, before.permissions, after.permissions)) lines.push(moduleChangeLine(change));
  return lines;
}

/**
 * What a set of rights newly hands out that deserves a plain warning — only what is NEW relative to `before`, from the meaning of the keys themselves
 * (managing members, managing roles or rights, reading named individual data). Used for roles; the person-level rules stay in components/access/sensitive.ts.
 */
export function newlySensitive(before: Set<string>, after: Set<string>): string[] {
  const gains = (test: (key: string) => boolean) => [...after].some((key) => test(key) && !before.has(key));
  const out: string[] = [];
  if (gains((k) => k === 'administration.roles.manage')) out.push(tr('Les membres de ce rôle pourront attribuer les rôles Propriétaire et Administrateur.'));
  if (gains((k) => k === 'administration.permissions.manage')) out.push(tr('Les membres de ce rôle pourront modifier les droits des autres, dans la limite des leurs.'));
  if (gains((k) => k === 'users.create' || k === 'users.edit' || k === 'users.delete')) out.push(tr('Les membres de ce rôle pourront inviter, modifier ou retirer des membres.'));
  if (gains((k) => k.includes('.individual.') || k.includes('.detailed.'))) out.push(tr('Les membres de ce rôle verront des données nominatives (résultats individuels).'));
  if (gains((k) => k === 'administration.audit.view')) out.push(tr('Les membres de ce rôle pourront consulter le journal d’audit.'));
  return out;
}

export type CompareColumn = { id: string; label: string; permissions: Set<string> };
/** The comparison grid of the Roles page: one row per module, one level per role. */
export function compareRoles(catalog: PermissionCategory[], columns: CompareColumn[]): Array<{ key: string; label: string; levels: Level[] }> {
  return catalog.map((category) => ({ key: category.key, label: category.label, levels: columns.map((column) => levelOf(category, column.permissions)) }));
}
