/**
 * Granular permission catalog, replacing the old coarse OWNER/ADMIN/ANALYST-only gate. The role
 * still exists and still matters — it supplies a sensible *default* permission set — but access
 * control decisions are made against the effective permission set below, not the bare role name,
 * so an organization is never stuck with only three fixed access levels.
 *
 * Effective permissions for a user = (role defaults ∪ permissionGrants) \ permissionRevokes.
 * A revoke always wins over a grant for the same key — there is no scenario where a permission
 * explicitly taken away from a user is still active because it also happens to be a role default
 * or a grant. This one rule is implemented in exactly one place: `effectivePermissions` below.
 */

export type Role = 'OWNER' | 'ADMIN' | 'ANALYST';

export type PermissionCategory = {
  key: string;
  icon: string;
  label: string;
  permissions: Array<{ key: string; label: string }>;
};

export const PERMISSION_CATALOG: PermissionCategory[] = [
  {
    key: 'users', icon: '👤', label: 'Utilisateurs',
    permissions: [
      { key: 'users.view', label: 'Voir les utilisateurs' },
      { key: 'users.create', label: 'Créer des utilisateurs' },
      { key: 'users.edit', label: 'Modifier les utilisateurs' },
      { key: 'users.delete', label: 'Supprimer / désactiver les utilisateurs' },
    ],
  },
  {
    key: 'campaigns', icon: '🎯', label: 'Campagnes',
    permissions: [
      { key: 'campaigns.view', label: 'Voir les campagnes' },
      { key: 'campaigns.create', label: 'Créer une campagne' },
      { key: 'campaigns.edit', label: 'Modifier une campagne' },
      { key: 'campaigns.delete', label: 'Supprimer une campagne' },
      { key: 'campaigns.launch', label: 'Lancer une campagne' },
      { key: 'campaigns.results.view', label: 'Voir les résultats' },
    ],
  },
  {
    key: 'gamification', icon: '🏆', label: 'Cyber League',
    permissions: [
      { key: 'gamification.view', label: 'Voir la Cyber League (engagement, classements, badges)' },
      { key: 'gamification.manage', label: 'Gérer les défis de la Cyber League' },
    ],
  },
  {
    key: 'templates', icon: '🎨', label: 'Templates',
    permissions: [
      { key: 'templates.view', label: 'Voir les templates' },
      { key: 'templates.create', label: 'Créer des templates' },
      { key: 'templates.edit_own', label: 'Modifier ses templates' },
      { key: 'templates.edit_org', label: "Modifier les templates de l'organisation" },
      { key: 'templates.delete', label: 'Supprimer des templates' },
      { key: 'templates.use_library', label: 'Utiliser les templates Humely' },
    ],
  },
  {
    key: 'reports', icon: '📊', label: 'Rapports',
    permissions: [
      { key: 'reports.view', label: 'Voir les rapports' },
      { key: 'reports.export', label: 'Exporter les rapports' },
      { key: 'reports.individual.view', label: 'Voir les données individuelles' },
      { key: 'reports.triage', label: 'Qualifier les signalements d’e-mails réels' },
    ],
  },
  {
    key: 'programs', icon: '🔁', label: 'Programmes de sensibilisation',
    permissions: [
      { key: 'programs.view', label: 'Voir les programmes' },
      { key: 'programs.create', label: 'Créer un programme' },
      { key: 'programs.edit', label: 'Modifier un programme' },
      { key: 'programs.delete', label: 'Supprimer un programme' },
      { key: 'programs.activate', label: 'Activer / mettre en pause / lancer un programme' },
      { key: 'programs.automate', label: 'Activer la programmation 100% automatique' },
    ],
  },
  {
    key: 'analytics', icon: '📈', label: 'Analytics',
    permissions: [
      { key: 'analytics.view', label: 'Voir le dashboard' },
      { key: 'analytics.detailed.view', label: 'Voir les statistiques détaillées' },
    ],
  },
  {
    key: 'smtp', icon: '✉️', label: 'SMTP',
    permissions: [
      { key: 'smtp.view', label: 'Voir la configuration SMTP' },
      { key: 'smtp.edit', label: 'Modifier la configuration SMTP' },
      { key: 'smtp.test', label: 'Tester la connexion SMTP' },
      { key: 'smtp.send_test', label: 'Envoyer un e-mail de test' },
    ],
  },
  {
    key: 'organization', icon: '⚙️', label: 'Organisation',
    permissions: [{ key: 'organization.settings.manage', label: "Gérer les paramètres de l'organisation" }],
  },
  {
    key: 'employees', icon: '🧑‍💼', label: 'Employés',
    permissions: [
      { key: 'employees.view', label: 'Voir les employés' },
      { key: 'employees.create', label: 'Créer / importer des employés' },
      { key: 'employees.edit', label: 'Modifier des employés (y compris par lot)' },
      { key: 'employees.delete', label: 'Supprimer des employés (y compris le droit à l’effacement)' },
      { key: 'employees.export', label: 'Exporter les données employés (CSV, RGPD)' },
    ],
  },
  {
    key: 'groups', icon: '👥', label: 'Groupes',
    permissions: [
      { key: 'groups.view', label: 'Voir les groupes' },
      { key: 'groups.create', label: 'Créer des groupes' },
      { key: 'groups.edit', label: 'Renommer des groupes' },
      { key: 'groups.delete', label: 'Supprimer des groupes' },
    ],
  },
  {
    key: 'training', icon: '🎓', label: 'Formations',
    permissions: [
      { key: 'training.view', label: 'Voir les modules de formation' },
      { key: 'training.create', label: 'Créer des modules de formation' },
      { key: 'training.edit', label: 'Modifier, publier et assigner des modules de formation' },
      { key: 'training.delete', label: 'Supprimer des modules de formation' },
    ],
  },
  {
    key: 'knowledge_base', icon: '📚', label: 'Base de connaissance',
    permissions: [
      { key: 'knowledge_base.view', label: 'Voir les articles' },
      { key: 'knowledge_base.create', label: 'Créer des articles' },
      { key: 'knowledge_base.edit', label: 'Modifier des articles' },
      { key: 'knowledge_base.delete', label: 'Supprimer des articles' },
    ],
  },
  {
    key: 'risk', icon: '🛡️', label: 'Risque humain',
    permissions: [
      { key: 'risk.view', label: 'Voir le risque humain (organisation, groupes)' },
      { key: 'risk.individual.view', label: 'Voir les scores de risque individuels' },
      { key: 'risk.manage', label: 'Recalculer les scores et gérer les recommandations' },
    ],
  },
  {
    key: 'sentinel', icon: '🛰️', label: 'Humely Sentinel',
    permissions: [
      { key: 'sentinel.view', label: 'Voir la posture des identités (comptes, constats, recommandations)' },
      { key: 'sentinel.export', label: 'Exporter les constats Sentinel' },
      { key: 'sentinel.recommendations.manage', label: 'Changer le statut des recommandations Sentinel' },
      { key: 'sentinel.connections.manage', label: 'Connecter un environnement, lancer une collecte, enrôler ou révoquer un agent' },
      { key: 'sentinel.admin', label: 'Administrer Sentinel (réglages, corrélations, suppression des données collectées)' },
    ],
  },
  {
    key: 'administration', icon: '🔐', label: 'Administration',
    permissions: [
      { key: 'administration.permissions.manage', label: 'Gérer les permissions' },
      { key: 'administration.roles.manage', label: 'Gérer les rôles' },
      { key: 'administration.audit.view', label: 'Consulter l’historique des changements de droits' },
    ],
  },
];

export const ALL_PERMISSION_KEYS: string[] = PERMISSION_CATALOG.flatMap((c) => c.permissions.map((p) => p.key));
const PERMISSION_KEY_SET = new Set(ALL_PERMISSION_KEYS);

export function isValidPermissionKey(key: string): boolean {
  return PERMISSION_KEY_SET.has(key);
}

/** Role defaults. ANALYST is read-mostly; ADMIN gets full day-to-day operational control but not
 * the keys that control the permission system itself; OWNER gets everything. Keeping
 * `administration.*` out of ADMIN's defaults means an admin can be granted it explicitly per user
 * (via a custom grant) without every admin implicitly being able to reshape everyone's access.
 * `programs.automate` gets the same treatment for the same reason: switching a recurring program
 * to fully unattended sending is a materially bigger decision than creating or pausing one, so it
 * stays OWNER-only by default — an ADMIN can still be granted it explicitly per user. `sentinel.admin`
 * too: erasing what was collected or overriding a correlation changes what the security posture says. ANALYST gets
 * nothing from Sentinel by default: who holds which privilege, unprotected, is sensitive and must be granted on purpose. */
export const ROLE_DEFAULT_PERMISSIONS: Record<Role, string[]> = {
  ANALYST: [
    'campaigns.view',
    'campaigns.results.view',
    'templates.view',
    'templates.use_library',
    'reports.view',
    'analytics.view',
    'programs.view',
    'groups.view',
    'training.view',
    'knowledge_base.view',
    'risk.view',
    'employees.view',
    'gamification.view',
  ],
  ADMIN: ALL_PERMISSION_KEYS.filter((k) => !k.startsWith('administration.') && k !== 'programs.automate' && k !== 'sentinel.admin'),
  OWNER: ALL_PERMISSION_KEYS,
};

/**
 * `customRolePermissions`, when given, REPLACES the role's own default set as the baseline — not an
 * addition on top of it. A named custom role (docs/audits/permissions-audit.md §J action #16) is
 * meant to be its own precise, possibly-narrower-than-ANALYST baseline (e.g. a "Support RH" role
 * that sees employees and training but never campaigns) — if it only ever added to ANALYST's
 * defaults, it could never narrow anything, which defeats the point of a *named, reusable* profile.
 * Grants/revokes still layer on top exactly as for a fixed role, and a revoke still always wins.
 */
export function effectivePermissions(role: Role, grants: string[] = [], revokes: string[] = [], customRolePermissions?: string[]): string[] {
  const base = customRolePermissions ?? ROLE_DEFAULT_PERMISSIONS[role] ?? [];
  const effective = new Set(base);
  for (const key of grants) if (isValidPermissionKey(key)) effective.add(key);
  for (const key of revokes) effective.delete(key);
  return [...effective];
}

export function hasPermission(effective: string[], required: string): boolean {
  return effective.includes(required);
}
