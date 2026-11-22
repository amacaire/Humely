// Pure helpers behind the access-rights screens (users, roles). No React, no fetch — unit-tested.
//
// The UI never edits "grants" and "revokes" directly: it edits the DESIRED effective permission set,
// and `toGrantsRevokes` derives the two arrays the API stores relative to the role's baseline. That
// is what lets the screens speak in levels per module (Aucun / Consulter / Gérer) instead of ~50
// checkboxes whose meaning (inherited? added? removed?) the person had to reconstruct themselves.

import { tx } from './i18n';

/**
 * The permission catalogue comes from the API (api/src/auth/permissions.ts) in French. Its labels are declared here, as French source keys, so that their
 * English texts are checked by the coverage test; the screens display them with `t(label)` (an unknown label simply stays as the API sent it).
 * Keep in step with that file.
 */
export const CATALOG_LABELS: readonly string[] = [
  tx('Utilisateurs'),
  tx('Voir les utilisateurs'),
  tx('Créer des utilisateurs'),
  tx('Modifier les utilisateurs'),
  tx('Supprimer / désactiver les utilisateurs'),
  tx('Campagnes'),
  tx('Voir les campagnes'),
  tx('Créer une campagne'),
  tx('Modifier une campagne'),
  tx('Supprimer une campagne'),
  tx('Lancer une campagne'),
  tx('Voir les résultats'),
  tx('Cyber League'),
  tx('Voir la Cyber League (engagement, classements, badges)'),
  tx('Gérer les défis de la Cyber League'),
  tx('Templates'),
  tx('Voir les templates'),
  tx('Créer des templates'),
  tx('Modifier ses templates'),
  tx("Modifier les templates de l'organisation"),
  tx('Supprimer des templates'),
  tx('Utiliser les templates Humely'),
  tx('Rapports'),
  tx('Voir les rapports'),
  tx('Exporter les rapports'),
  tx('Voir les données individuelles'),
  tx('Qualifier les signalements d’e-mails réels'),
  tx('Programmes de sensibilisation'),
  tx('Voir les programmes'),
  tx('Créer un programme'),
  tx('Modifier un programme'),
  tx('Supprimer un programme'),
  tx('Activer / mettre en pause / lancer un programme'),
  tx('Activer la programmation 100% automatique'),
  tx('Analytics'),
  tx('Voir le dashboard'),
  tx('Voir les statistiques détaillées'),
  tx('SMTP'),
  tx('Voir la configuration SMTP'),
  tx('Modifier la configuration SMTP'),
  tx('Tester la connexion SMTP'),
  tx('Envoyer un e-mail de test'),
  tx('Organisation'),
  tx("Gérer les paramètres de l'organisation"),
  tx('Employés'),
  tx('Voir les employés'),
  tx('Créer / importer des employés'),
  tx('Modifier des employés (y compris par lot)'),
  tx('Supprimer des employés (y compris le droit à l’effacement)'),
  tx('Exporter les données employés (CSV, RGPD)'),
  tx('Groupes'),
  tx('Voir les groupes'),
  tx('Créer des groupes'),
  tx('Renommer des groupes'),
  tx('Supprimer des groupes'),
  tx('Formations'),
  tx('Voir les modules de formation'),
  tx('Créer des modules de formation'),
  tx('Modifier, publier et assigner des modules de formation'),
  tx('Supprimer des modules de formation'),
  tx('Base de connaissance'),
  tx('Voir les articles'),
  tx('Créer des articles'),
  tx('Modifier des articles'),
  tx('Supprimer des articles'),
  tx('Risque humain'),
  tx('Voir le risque humain (organisation, groupes)'),
  tx('Voir les scores de risque individuels'),
  tx('Recalculer les scores et gérer les recommandations'),
  tx('Humely Sentinel'),
  tx('Voir la posture des identités (comptes, constats, recommandations)'),
  tx('Exporter les constats Sentinel'),
  tx('Changer le statut des recommandations Sentinel'),
  tx('Connecter un environnement, lancer une collecte, enrôler ou révoquer un agent'),
  tx('Administrer Sentinel (réglages, corrélations, suppression des données collectées)'),
  tx('Administration'),
  tx('Gérer les permissions'),
  tx('Gérer les rôles'),
  tx('Consulter l’historique des changements de droits'),
];

export type PermissionCategory = { key: string; icon: string; label: string; permissions: Array<{ key: string; label: string }> };
export type Catalog = { catalog: PermissionCategory[]; roleDefaults: Record<string, string[]> };
export type Level = 'none' | 'view' | 'manage' | 'custom';

/** Read-only keys that make up the "Consulter" level of a module. Person-level data
 * (`*.individual.view`, `*.detailed.view`) is deliberately NOT part of it: seeing named individual
 * results is a more sensitive decision than seeing the module, so it comes with "Gérer" (or a
 * fine-grained adjustment), never silently with "Consulter". */
export function isConsultKey(key: string): boolean {
  if (key.includes('.individual.') || key.includes('.detailed.')) return false;
  return key.endsWith('.view') || key === 'templates.use_library';
}

export function consultKeys(category: PermissionCategory): string[] {
  return category.permissions.map((p) => p.key).filter(isConsultKey);
}

export function levelOf(category: PermissionCategory, effective: Set<string>): Level {
  const keys = category.permissions.map((p) => p.key);
  const held = keys.filter((k) => effective.has(k));
  if (held.length === 0) return 'none';
  if (held.length === keys.length) return 'manage';
  const consult = consultKeys(category);
  if (consult.length > 0 && held.length === consult.length && consult.every((k) => effective.has(k))) return 'view';
  return 'custom';
}

/** Levels actually offered for a module: "Consulter" only when the module has read-only keys AND
 * "Consulter" differs from "Gérer" (a module with a single settings key is just on/off). */
export function levelsFor(category: PermissionCategory): Level[] {
  const consult = consultKeys(category);
  return consult.length > 0 && consult.length < category.permissions.length ? ['none', 'view', 'manage'] : ['none', 'manage'];
}

/** Applies a level to one module. `editable` = keys the acting person may touch (they can only
 * hand out or take away what they hold themselves); every other key keeps its current state. */
export function applyLevel(category: PermissionCategory, level: Exclude<Level, 'custom'>, effective: Set<string>, editable?: Set<string>): Set<string> {
  const next = new Set(effective);
  const target = new Set(level === 'none' ? [] : level === 'view' ? consultKeys(category) : category.permissions.map((p) => p.key));
  for (const { key } of category.permissions) {
    if (editable && !editable.has(key)) continue;
    if (target.has(key)) next.add(key);
    else next.delete(key);
  }
  return next;
}

/** What the API stores for a person: additions to and removals from the role's own baseline. */
export function toGrantsRevokes(baseline: string[], desired: Set<string>): { grants: string[]; revokes: string[] } {
  const base = new Set(baseline);
  return {
    grants: [...desired].filter((k) => !base.has(k)).sort(),
    revokes: [...base].filter((k) => !desired.has(k)).sort(),
  };
}

export function effectiveFrom(baseline: string[], grants: string[], revokes: string[]): Set<string> {
  const set = new Set(baseline);
  for (const k of grants) set.add(k);
  for (const k of revokes) set.delete(k);
  return set;
}

/** Plain-language one-liner of what a permission set allows, module by module. */
export function summarize(catalog: PermissionCategory[], effective: Set<string>): { manage: string[]; view: string[]; partial: string[] } {
  const out = { manage: [] as string[], view: [] as string[], partial: [] as string[] };
  for (const category of catalog) {
    const level = levelOf(category, effective);
    if (level === 'manage') out.manage.push(category.label);
    else if (level === 'view') out.view.push(category.label);
    else if (level === 'custom') out.partial.push(category.label);
  }
  return out;
}

export function sameSet(a: Iterable<string>, b: Iterable<string>): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every((k) => right.has(k));
}
