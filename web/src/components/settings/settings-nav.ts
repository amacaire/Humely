import {
  Activity, AlertTriangle, Blocks, Building2, CreditCard, Database, DatabaseZap, GraduationCap, History, KeyRound, LayoutDashboard, Mail, MailPlus,
  Plug, Send, ShieldCheck, SlidersHorizontal, Sparkles, Trophy, UserRound, UsersRound, Palette, Globe, Users, type LucideIcon,
} from 'lucide-react';
import { tx } from '../../lib/i18n';
import type { SectionId } from '../../lib/settings-diagnostic';

export type SettingsNavItem = {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Hidden unless the current member holds this permission — mirrors the backend check on the
   * same resource; the backend is what actually enforces it (see docs/security/settings.md). */
  permission?: string;
  /** Other routes that belong to this entry (e.g. a page that redirects to it). */
  alsoActiveOn?: string[];
  /** One sentence: what this page is for. Shown under the section's tabs, in the search results and on the overview. */
  description?: string;
  /** The help-centre article that explains this page (/help/<slug>), shown beside the page's description. */
  help?: { slug: string; label: string };
  /** The label of the section the page belongs to (filled in from CONFIGURATION_SECTIONS). */
  section?: string;
};
export type SettingsNavGroup = { id: string; label: string; items: SettingsNavItem[] };

/**
 * One entry of the Configuration menu: a subject, with the pages ("tabs") that belong to it. The menu lists sections, never pages — there are nine,
 * so a setting is found by its subject — and the pages of a section are its tabs, under one heading. Every page keeps the address it always had.
 */
export type SettingsSection = {
  id: SectionId;
  label: string;
  icon: LucideIcon;
  /** One sentence for the whole section. */
  description: string;
  /** The block of the menu it sits in (blocks are separated, not titled). */
  block: 'organization' | 'activity' | 'data';
  pages: SettingsNavItem[];
};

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

export const OVERVIEW_HREF = '/settings/organization/overview';

/** The overview is the front door of Configuration: open to anyone who may open one of its pages (it only reports what its reader may see). */
export const OVERVIEW_ITEM: SettingsNavItem = {
  label: tx('Vue d’ensemble'),
  href: OVERVIEW_HREF,
  icon: LayoutDashboard,
  description: tx('Retrouvez l’état de votre configuration et les actions à réaliser pour tirer pleinement parti de Humely.'),
};

/**
 * The architecture of Configuration, by what an administrator is trying to do rather than by the component behind it:
 *  - who they are (Organisation), who may enter and with what rights (Membres & accès), what they pay (Abonnement);
 *  - what they run (Simulations, Formation) and what they connect (Intégrations);
 *  - what Humely measures and keeps, and their rights over it (Données & confidentialité), then the optional modules.
 * Settings that depend on each other sit in one section: the privacy threshold, the retention and the observation period are three tabs apart at most.
 */
export const CONFIGURATION_SECTIONS: SettingsSection[] = [
  {
    id: 'organization',
    label: tx('Organisation'),
    icon: Building2,
    block: 'organization',
    description: tx('Identité, heure locale et contacts de l’organisation, visibles par vos collaborateurs.'),
    pages: [
      { label: tx('Général'), href: '/settings/organization/general', icon: Building2, permission: MANAGE, description: tx('Identité, heure locale et contacts de l’organisation, visibles par vos collaborateurs.') },
    ],
  },
  {
    id: 'access',
    label: tx('Membres & accès'),
    icon: UsersRound,
    block: 'organization',
    description: tx('Qui peut entrer dans Humely, avec quels droits, et ce qui a été fait.'),
    pages: [
      { label: tx('Membres'), href: '/settings/organization/users', icon: Users, permission: 'users.view', help: { slug: 'roles-et-permissions', label: tx('Guide : rôles et permissions') }, description: tx('Qui a accès à Humely, avec quel rôle et sur quels collaborateurs.') },
      { label: tx('Rôles'), href: '/settings/organization/custom-roles', icon: UsersRound, permission: 'users.view', help: { slug: 'roles-et-permissions', label: tx('Guide : rôles et permissions') }, description: tx('Les rôles prédéfinis et les vôtres : ce que chacun permet, côte à côte.') },
      { label: tx('Authentification'), href: '/settings/organization/security', icon: ShieldCheck, permission: MANAGE, description: tx('La règle de double authentification (MFA) qui s’applique à tous les membres.') },
      { label: tx('Journal d’audit'), href: '/settings/organization/audit-log', icon: History, permission: 'administration.audit.view', description: tx('Qui a fait quoi et quand : réglages, rôles, exports et effacements, conservés un an.') },
    ],
  },
  {
    id: 'billing',
    label: tx('Abonnement'),
    icon: CreditCard,
    block: 'organization',
    description: tx('Votre offre, vos collaborateurs facturés, le moyen de paiement et les factures.'),
    pages: [
      { label: tx('Abonnement & facturation'), href: '/settings/organization/subscription', icon: CreditCard, permission: MANAGE, alsoActiveOn: ['/settings/organization/billing'], description: tx('Votre offre, vos collaborateurs facturés, le moyen de paiement et les factures.') },
    ],
  },
  {
    id: 'simulations',
    label: tx('Simulations'),
    icon: Send,
    block: 'activity',
    description: tx('Envoi des simulations, signalement par vos collaborateurs et parcours qu’ils vivent ensuite.'),
    pages: [
      // /settings/organization/email only redirects to the SMTP page: the tab stays lit there.
      { label: tx('Serveur d’envoi'), href: '/settings/smtp', icon: Mail, permission: 'smtp.view', alsoActiveOn: ['/settings/organization/email'], help: { slug: 'configurer-serveur-envoi', label: tx('Guide : configurer le serveur d’envoi') }, description: tx('Le serveur d’e-mail (SMTP) depuis lequel partent vos simulations.') },
      { label: tx('Domaine d’envoi'), href: '/settings/organization/domains', icon: Globe, permission: MANAGE, help: { slug: 'delivrabilite-simulations', label: tx('Guide : faire arriver vos simulations') }, description: tx('Le domaine dont vous prouvez être propriétaire pour envoyer vos simulations.') },
      { label: tx('Bouton « Signaler »'), href: '/settings/report-button', icon: AlertTriangle, permission: MANAGE, help: { slug: 'bouton-signaler', label: tx('Guide : installer le bouton « Signaler »') }, description: tx('Le bouton Outlook et Gmail qui permet de signaler un message suspect en un clic.') },
      // Named after what a collaborator lives, not after a settings page.
      { label: tx('Après une simulation'), href: '/settings/learning', icon: GraduationCap, permission: MANAGE, description: tx('Ce que voit un collaborateur une fois la simulation révélée.') },
    ],
  },
  {
    id: 'training',
    label: tx('Formation'),
    icon: GraduationCap,
    block: 'activity',
    description: tx('Règles de validation, rappels et e-mails de vos formations.'),
    pages: [
      { label: tx('Règles de formation'), href: '/settings/training', icon: SlidersHorizontal, permission: MANAGE, help: { slug: 'assigner-formation', label: tx('Guide : assigner une formation') }, description: tx('Note de réussite, délai de lecture, rappels et cours obligatoires à l’embauche.') },
      { label: tx('E-mails de formation'), href: '/settings/training/emails', icon: MailPlus, permission: MANAGE, description: tx('Les invitations et les rappels de cours envoyés à vos collaborateurs.') },
    ],
  },
  {
    id: 'integrations',
    label: tx('Intégrations'),
    icon: Plug,
    block: 'activity',
    description: tx('Annuaires, sécurité et messagerie : connectez Humely à vos outils.'),
    pages: [
      { label: tx('Intégrations'), href: '/settings/organization/integrations', icon: Plug, permission: MANAGE, description: tx('Connectez Humely à vos outils pour synchroniser vos collaborateurs, observer la sécurité de vos identités et faciliter le signalement des e-mails suspects.') },
    ],
  },
  {
    id: 'privacy',
    label: tx('Données & confidentialité'),
    icon: Database,
    block: 'data',
    description: tx('Ce que Humely mesure, conserve et protège — et vos droits sur ces données.'),
    pages: [
      { label: tx('Données & droits'), href: '/settings/organization/data', icon: Database, permission: MANAGE, help: { slug: 'donnees-et-rgpd', label: tx('Guide : export, effacement et suppression') }, description: tx('Export, effacement, suppression de l’organisation et droits des collaborateurs.') },
      { label: tx('Risque humain'), href: '/settings/organization/human-risk', icon: Activity, permission: MANAGE, description: tx('Période d’observation, seuil de confidentialité et conservation des résultats.') },
      { label: tx('Fuites de données'), href: '/settings/exposure', icon: DatabaseZap, permission: MANAGE, description: tx('Détection des adresses e-mail présentes dans des fuites de données publiques.') },
      { label: tx('Password Health'), href: '/settings/password-health', icon: KeyRound, permission: MANAGE, description: tx('Mesure de la robustesse des mots de passe saisis pendant les simulations.') },
    ],
  },
  {
    id: 'modules',
    label: tx('Modules'),
    icon: Blocks,
    block: 'data',
    description: tx('Fonctionnalités optionnelles : la Cyber League et l’Assistant IA.'),
    pages: [
      { label: tx('Cyber League'), href: '/settings/gamification', icon: Trophy, permission: MANAGE, help: { slug: 'activer-cyber-league', label: tx('Guide : activer la Cyber League') }, description: tx('Gamification : points, badges, classements et ce que chacun voit.') },
      { label: tx('Assistant IA'), href: '/settings/ai-assistant', icon: Sparkles, permission: MANAGE, description: tx('Assistant d’écriture : activation, consommation et traitement des données.') },
    ],
  },
];

for (const section of CONFIGURATION_SECTIONS) for (const page of section.pages) page.section = section.label;

/** The menu blocks, in order. Separated by a rule, not titled: nine entries do not need headings. */
export const SECTION_BLOCKS: Array<SettingsSection['block']> = ['organization', 'activity', 'data'];

/** Every page of Configuration (the overview first), flat and in menu order: what the route rules and the topbar search enumerate. */
export const CONFIGURATION_PAGES: SettingsNavItem[] = [OVERVIEW_ITEM, ...CONFIGURATION_SECTIONS.flatMap((s) => s.pages)];

/** The pages grouped by block, kept for what lists pages rather than sections (route access, the topbar search). */
export const CONFIGURATION_GROUPS: SettingsNavGroup[] = [
  { id: 'overview', label: tx('Configuration'), items: [OVERVIEW_ITEM] },
  ...SECTION_BLOCKS.map((block) => ({
    id: block,
    label: block === 'organization' ? tx('Organisation') : block === 'activity' ? tx('Activité') : tx('Données & modules'),
    items: CONFIGURATION_SECTIONS.filter((s) => s.block === block).flatMap((s) => s.pages),
  })),
];

/** Holding any one of the permissions that gate a Configuration page is what makes "Configuration" appear at all. */
export const CONFIGURATION_ACCESS: string[] = [...new Set(CONFIGURATION_PAGES.map((i) => i.permission).filter((p): p is string => Boolean(p)))];

export type Scope = 'account' | 'configuration';
export const scopeOf = (pathname: string | null): Scope => (pathname === '/settings/account' || pathname?.startsWith('/settings/account/') ? 'account' : 'configuration');

type Can = (permission: string) => boolean;

export const visiblePages = (section: SettingsSection, can: Can): SettingsNavItem[] => section.pages.filter((p) => !p.permission || can(p.permission));

/** The sections this member may open at least one page of, each with only the pages they may open. */
export const visibleSections = (can: Can): SettingsSection[] =>
  CONFIGURATION_SECTIONS.map((s) => ({ ...s, pages: visiblePages(s, can) })).filter((s) => s.pages.length > 0);

/** The pages grouped by block, for what lists pages (the topbar search): only those this member may open. */
export const visibleConfigurationGroups = (can: Can): SettingsNavGroup[] =>
  CONFIGURATION_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || can(i.permission)) })).filter((g) => g.items.length > 0);

export const canAccessConfiguration = (can: Can) => CONFIGURATION_ACCESS.some(can);

const matches = (pathname: string | null, item: SettingsNavItem) =>
  [item.href, ...(item.alsoActiveOn ?? [])].some((href) => pathname === href || pathname?.startsWith(`${href}/`));

/** The Configuration page that owns a URL, so a person who deep-links to one they may not open sees an explanation, not the form. */
export function configurationItemFor(pathname: string | null): SettingsNavItem | undefined {
  return CONFIGURATION_PAGES.filter((i) => matches(pathname, i)).sort((a, b) => b.href.length - a.href.length)[0];
}

/** The section a URL belongs to (the overview belongs to none). */
export function sectionFor(pathname: string | null): SettingsSection | undefined {
  return CONFIGURATION_SECTIONS.find((s) => s.pages.some((p) => matches(pathname, p)));
}

/** The menu entry a URL belongs to (its active page), for either area — e.g. to name the current section on the mobile menu button. */
export function activeSettingsItem(pathname: string | null): SettingsNavItem | undefined {
  // The most specific entry wins: /settings/training/emails is "E-mails de formation", not "Règles de formation".
  return [...ACCOUNT_NAV, ...CONFIGURATION_PAGES]
    .filter((item) => matches(pathname, item))
    .sort((a, b) => b.href.length - a.href.length)[0];
}

/** Where a section's menu entry leads: its first page this member may open. */
export const sectionHref = (section: SettingsSection): string => section.pages[0].href;

/** Where "Configuration" opens: the overview, for anyone who may open at least one page (the layout explains a refusal when there is none). */
export function firstConfigurationHref(can: Can): string | null {
  return canAccessConfiguration(can) ? OVERVIEW_HREF : null;
}
