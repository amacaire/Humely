import { AlertTriangle, BarChart3, BookOpen, CreditCard, Database, GraduationCap, HelpCircle, LayoutDashboard, Lock, Mail, MessageSquare, MonitorSmartphone, Repeat, ShieldHalf, SlidersHorizontal, Zap, type LucideIcon } from 'lucide-react';
import { CONFIGURATION_ACCESS } from '../settings/settings-nav';
import { tx } from '../../lib/i18n';

export type NavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Hidden unless the current member holds this permission. */
  permission?: string;
  /** Hidden unless the current member holds at least one of these permissions. */
  anyPermission?: string[];
  /** Hidden unless the account is a Humely platform admin. */
  platformAdmin?: boolean;
  tone?: 'admin';
};

// Its page needs "Voir le dashboard": without it the entry is hidden and the member lands elsewhere (lib/home-path.ts).
const HOME: NavItem = { label: tx('Tableau de bord'), href: '/dashboard', icon: LayoutDashboard, permission: 'analytics.view' };

/**
 * Organisation level entries, pinned at the bottom. "Configuration" is the organization's settings (members and roles included) and only
 * appears for members who can act on at least one of them; the PERSONAL account settings live in the user menu (UserMenu.tsx).
 */
// The platform-administration console is no longer part of the SaaS: it is its own build and origin (lib/app-surface.ts).
export const FOOTER_ITEMS: NavItem[] = [
  { label: tx('Configuration'), href: '/settings/organization', icon: SlidersHorizontal, anyPermission: CONFIGURATION_ACCESS },
  { label: tx('Aide'), href: '/help', icon: HelpCircle },
];

/** The admin console's sidebar: its home and the very sections of its home page (app/(app)/admin/page.tsx), same labels and icons. */
export const ADMIN_NAV_ITEMS: NavItem[] = [
  { label: tx('Administration'), href: '/admin', icon: ShieldHalf, tone: 'admin' },
  { label: tx('Scénarios de simulation'), href: '/admin/scenarios', icon: Repeat, tone: 'admin' },
  { label: tx('Pages de simulation système'), href: '/admin/page-templates', icon: MonitorSmartphone, tone: 'admin' },
  { label: tx('Modèles d’e-mails système'), href: '/admin/email-templates', icon: Mail, tone: 'admin' },
  { label: tx('Formations Humely'), href: '/admin/formations', icon: GraduationCap, tone: 'admin' },
  { label: tx('Activités interactives'), href: '/admin/activites', icon: Zap, tone: 'admin' },
  { label: tx('Modules par organisation'), href: '/admin/organisations', icon: Lock, tone: 'admin' },
  { label: tx('Abonnements et droits'), href: '/admin/commerce', icon: CreditCard, tone: 'admin' },
  { label: tx('Base de connaissance'), href: '/admin/knowledge-base', icon: BookOpen, tone: 'admin' },
  { label: tx('Trafic & conversion'), href: '/admin/analytics', icon: BarChart3, tone: 'admin' },
  { label: tx('Messages de contact'), href: '/admin/contacts', icon: MessageSquare, tone: 'admin' },
  { label: tx('Sauvegardes'), href: '/admin/backups', icon: Database, tone: 'admin' },
  { label: tx('Suppressions d’organisation'), href: '/admin/deletion-requests', icon: AlertTriangle, tone: 'admin' },
];

export const HOME_ITEM = HOME;

/**
 * The entry that owns the current URL: the LONGEST matching href. Every organization settings page (`/settings/learning`,
 * `/settings/report-button`, `/settings/organization/users`…) belongs to "Configuration"; the personal ones (`/settings/account/*`) belong to none.
 */
export function activeHref(pathname: string | null, hrefs: string[]): string | null {
  if (!pathname) return null;
  if (pathname.startsWith('/settings/') && !pathname.startsWith('/settings/account')) pathname = '/settings/organization';
  const matches = hrefs.filter((h) => pathname === h || pathname.startsWith(`${h}/`));
  return matches.sort((a, b) => b.length - a.length)[0] ?? null;
}

export function visibleItems(items: NavItem[], can: (permission: string) => boolean, isPlatformAdmin: boolean): NavItem[] {
  return items.filter((item) => (!item.permission || can(item.permission)) && (!item.anyPermission || item.anyPermission.some(can)) && (!item.platformAdmin || isPlatformAdmin));
}
