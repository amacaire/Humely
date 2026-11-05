// Pure module (Vitest-testable): where a member lands — after signing in, switching organisation, or on the logo.

/**
 * The first page this member can actually open, in the order of the product's map. The dashboard needs "Voir le dashboard"
 * (analytics.view): a member without it — a custom "Support RH" role that sees employees and training only — used to land on
 * a 403 ("Impossible de charger le tableau de bord", with a retry that could never succeed). Each entry names the permission
 * its page's API requires, not merely the one its menu entry shows.
 */
export const LANDINGS: Array<{ href: string; permission: string }> = [
  { href: '/dashboard', permission: 'analytics.view' },
  { href: '/campaigns', permission: 'campaigns.view' },
  { href: '/reports', permission: 'reports.view' },
  { href: '/formations', permission: 'training.view' },
  { href: '/employees', permission: 'employees.view' },
  { href: '/risk', permission: 'risk.view' },
  { href: '/gamification', permission: 'gamification.view' },
];

/** Every member has their own account settings, whatever their role. */
export const FALLBACK_HOME = '/settings/account/profile';

export function homePath(permissions: readonly string[] | null | undefined): string {
  const held = new Set(permissions ?? []);
  return LANDINGS.find((l) => held.has(l.permission))?.href ?? FALLBACK_HOME;
}
