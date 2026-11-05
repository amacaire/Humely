import type { Role } from './roles';

/** What a change newly hands out that deserves an explicit confirmation — only what is NEW
 * relative to `before` (null for a brand-new account), never what the person already had. */
export function sensitiveConsequences(before: { role: Role; effective: Set<string> } | null, after: { role: Role; effective: Set<string> }): string[] {
  const details: string[] = [];
  if (after.role !== before?.role && (after.role === 'OWNER' || after.role === 'ADMIN')) {
    details.push(after.role === 'OWNER' ? 'Accès total à l’organisation : facturation, suppression, et tous les droits.' : 'Accès large à l’organisation (gestion opérationnelle quasi complète).');
  }
  const gains = (key: string) => after.effective.has(key) && !before?.effective.has(key) && after.role !== 'OWNER';
  if (gains('administration.roles.manage')) details.push('Pourra elle-même attribuer les rôles Propriétaire et Administrateur.');
  if (gains('administration.permissions.manage')) details.push('Pourra elle-même modifier les droits des autres (dans la limite des siens).');
  return details;
}
