import {
  Activity, AlertTriangle, Building2, CreditCard, Database, DatabaseZap, GraduationCap, History, KeyRound, Mail, MailPlus, Palette, Plug,
  ShieldCheck, SlidersHorizontal, Sparkles, Trophy, UserRound, Users, type LucideIcon,
} from 'lucide-react';
import { tx } from '../../lib/i18n';

export type SettingsNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Hidden unless the current member holds this permission — mirrors the backend check on the
   * same resource; the backend is what actually enforces it (see docs/security/settings.md). */
  permission?: string;
  /** Other routes that belong to this entry (e.g. a second tab of the same page). */
  alsoActiveOn?: string[];
};
export type SettingsNavGroup = { id: string; label: string; items: SettingsNavItem[] };

/**
 * Two separate areas, never mixed in one menu (see docs/architecture/settings.md):
 *  - "Mon compte": opened from the user menu at the bottom of the sidebar. Never depends on the current organization or on any
 *    permission — every signed-in person manages their own account.
 *  - "Configuration": the organization's settings, reached from the sidebar and shown only to members who can act on at least one of them.
 * Hiding entries is a convenience only: the backend re-checks every one of these permissions on every request.
 */
export const ACCOUNT_NAV: SettingsNavItem[] = [
  { label: tx('Profil'), href: '/settings/account/profile', icon: UserRound },
  { label: tx('Préférences'), href: '/settings/account/preferences', icon: Palette },
  { label: tx('Notifications'), href: '/settings/account/notifications', icon: AlertTriangle },
  { label: tx('Sécurité'), href: '/settings/account/security', icon: KeyRound },
];

const MANAGE = 'organization.settings.manage';

export const CONFIGURATION_GROUPS: SettingsNavGroup[] = [
  {
    id: 'organization',
    label: tx('Organisation'),
    items: [
      { label: tx('Général'), href: '/settings/organization/general', icon: Building2, permission: MANAGE },
      { label: tx('Données & confidentialité'), href: '/settings/organization/data', icon: Database, permission: MANAGE },
      { label: tx('Membres & rôles'), href: '/settings/organization/users', icon: Users, permission: 'users.view', alsoActiveOn: ['/settings/organization/custom-roles'] },
      { label: tx('Abonnement & facturation'), href: '/settings/organization/subscription', icon: CreditCard, permission: MANAGE, alsoActiveOn: ['/settings/organization/billing'] },
    ],
  },
  {
    id: 'security',
    label: tx('Sécurité & accès'),
    items: [
      { label: tx('Sécurité'), href: '/settings/organization/security', icon: ShieldCheck, permission: MANAGE },
      { label: tx('Domaines'), href: '/settings/organization/domains', icon: Mail, permission: MANAGE },
      { label: tx('Intégrations'), href: '/settings/organization/integrations', icon: Plug, permission: MANAGE },
      { label: tx('Journal d’audit'), href: '/settings/organization/audit-log', icon: History, permission: 'administration.audit.view' },
    ],
  },
  {
    id: 'simulations',
    label: tx('Simulations & formation'),
    items: [
      // /settings/organization/email only redirects to the SMTP page: the entry stays lit there.
      { label: tx('E-mail (SMTP)'), href: '/settings/organization/email', icon: Mail, permission: 'smtp.view', alsoActiveOn: ['/settings/smtp'] },
      { label: tx('Bouton « Signaler »'), href: '/settings/report-button', icon: AlertTriangle, permission: MANAGE },
      // Named after the page it opens (« Apprentissage après simulation »), not "Formation", which three entries would share.
      { label: tx('Après une simulation'), href: '/settings/learning', icon: GraduationCap, permission: MANAGE },
      { label: tx('Paramètres de formation'), href: '/settings/training', icon: SlidersHorizontal, permission: MANAGE },
      { label: tx('E-mails de formation'), href: '/settings/training/emails', icon: MailPlus, permission: MANAGE },
    ],
  },
  {
    id: 'modules',
    label: tx('Modules'),
    items: [
      { label: tx('Human Risk'), href: '/settings/organization/human-risk', icon: Activity, permission: MANAGE },
      { label: tx('Fuites de données'), href: '/settings/exposure', icon: DatabaseZap, permission: MANAGE },
      { label: tx('Password Health'), href: '/settings/password-health', icon: KeyRound, permission: MANAGE },
      { label: tx('Cyber League'), href: '/settings/gamification', icon: Trophy, permission: MANAGE },
      { label: tx('Assistant IA'), href: '/settings/ai-assistant', icon: Sparkles, permission: MANAGE },
    ],
  },
];

/** Holding any one of the permissions that gate a Configuration entry is what makes "Configuration" appear at all. */
export const CONFIGURATION_ACCESS: string[] = [...new Set(CONFIGURATION_GROUPS.flatMap((g) => g.items.map((i) => i.permission!)))];

export type Scope = 'account' | 'configuration';
export const scopeOf = (pathname: string | null): Scope => (pathname === '/settings/account' || pathname?.startsWith('/settings/account/') ? 'account' : 'configuration');

export const visibleConfigurationGroups = (can: (permission: string) => boolean): SettingsNavGroup[] =>
  CONFIGURATION_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || can(i.permission)) })).filter((g) => g.items.length > 0);

export const canAccessConfiguration = (can: (permission: string) => boolean) => CONFIGURATION_ACCESS.some(can);

/** The Configuration entry that owns a URL, so a person who deep-links to a section they may not open sees an explanation, not the form. */
export function configurationItemFor(pathname: string | null): SettingsNavItem | undefined {
  return CONFIGURATION_GROUPS.flatMap((g) => g.items).find((i) => pathname === i.href || pathname?.startsWith(`${i.href}/`));
}

const matches = (pathname: string | null, item: SettingsNavItem) =>
  [item.href, ...(item.alsoActiveOn ?? [])].some((href) => pathname === href || pathname?.startsWith(`${href}/`));

/** The menu entry a URL belongs to (its active entry), for either area — e.g. to name the current section on the mobile menu button. */
export function activeSettingsItem(pathname: string | null): SettingsNavItem | undefined {
  // The most specific entry wins: /settings/training/emails is "E-mails de formation", not "Paramètres de formation".
  return [...ACCOUNT_NAV, ...CONFIGURATION_GROUPS.flatMap((g) => g.items)]
    .filter((item) => matches(pathname, item))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Where "Configuration" opens: the first section this member may open — not always "Général", which needs
 * organization.settings.manage (a member who may only see members, or SMTP, would otherwise land on "Accès réservé"). */
export function firstConfigurationHref(can: (permission: string) => boolean): string | null {
  return visibleConfigurationGroups(can)[0]?.items[0]?.href ?? null;
}
