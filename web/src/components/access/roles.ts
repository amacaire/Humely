import type { Catalog } from '../../lib/access';
import { tx, type TFunction } from '../../lib/i18n';

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';
export type CustomRole = { id: string; name: string; permissions: string[]; memberCount?: number };

export const ROLE_LABEL: Record<Role, string> = { OWNER: tx('Propriétaire'), ADMIN: tx('Administrateur'), ANALYST: tx('Analyste') };
export const ROLE_DESCRIPTION: Record<Role, string> = {
  OWNER: tx('Accès total, y compris la facturation, la suppression de l’organisation et la gestion des droits.'),
  ADMIN: tx('Pilote tout le quotidien (campagnes, employés, formations, réglages) sans gérer les droits des autres.'),
  ANALYST: tx('Consulte les modules et les résultats, sans rien modifier.'),
};

/** One value for "which role" — a fixed role, or a custom one (stored as ANALYST + customRoleId). */
export type RoleChoice = Role | `custom:${string}`;

export function toChoice(role: Role, customRoleId: string | null): RoleChoice {
  return customRoleId ? `custom:${customRoleId}` : role;
}

export function fromChoice(choice: RoleChoice): { role: Role; customRoleId: string | null } {
  return choice.startsWith('custom:') ? { role: 'ANALYST', customRoleId: choice.slice(7) } : { role: choice as Role, customRoleId: null };
}

/** The rights a role gives before any per-person adjustment. */
export function baselineOf(choice: RoleChoice, catalog: Catalog, customRoles: CustomRole[]): string[] {
  if (choice.startsWith('custom:')) return customRoles.find((r) => r.id === choice.slice(7))?.permissions ?? [];
  return catalog.roleDefaults[choice] ?? [];
}

export function choiceLabel(choice: RoleChoice, customRoles: CustomRole[], t: TFunction): string {
  if (choice.startsWith('custom:')) return customRoles.find((r) => r.id === choice.slice(7))?.name ?? t('Rôle personnalisé');
  return t(ROLE_LABEL[choice as Role]);
}
