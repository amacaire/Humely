import { FileChartColumn, FishingHook, Gauge, GraduationCap, ShieldCheck, Trophy, Users, type LucideIcon } from 'lucide-react';
import { tx } from '../../lib/i18n';

export type NavLeaf = {
  label: string;
  href: string;
  /** Hidden unless the current member holds this permission (the backend enforces it independently). */
  permission?: string;
  /** URL prefixes that belong to this page without being it (a page only reached from inside it). */
  alsoActiveFor?: string[];
  /** Same, for URLs a prefix cannot describe (the middle segment is an id). Always more specific than any prefix. */
  alsoActivePatterns?: RegExp[];
  /** A paid feature (catalogue key) this page belongs to: an organisation whose offer lacks it still sees the page in the menu, marked, with the explanation behind it. */
  feature?: string;
};

/** The products Humely sells separately; a group belongs to one of them (see GROUP_MODULE). */
export type ProductModule = 'SIMULATOR' | 'TRAINING' | 'RISK' | 'SENTINEL';

/** The two zones of the sidebar under the dashboard: the four products Humely sells ("Modules"), then what cuts across them (people, reports, the league). */
export type NavZone = 'modules' | 'workspace';

export type NavGroup = {
  id: 'simulator' | 'academy' | 'league' | 'risk' | 'sentinel' | 'people' | 'insights';
  label: string;
  icon: LucideIcon;
  zone: NavZone;
  leaves: NavLeaf[];
};

/**
 * The product's map, in the same spirit as usecure's (uPhish / uLearn): the sidebar is split by WHAT YOU ARE DOING — running phishing
 * simulations, or training people — and each area opens to its own pages. Named for Humely, in French: "Simulateur" (the phishing
 * exercises; hameçon = the fishing hook of its icon) and "Académie" (courses and their follow-up). The Cyber League — the gamification of both — is an area of its own.
 * A group with a single page the member can open collapses to a plain link; one with none disappears.
 * Every page is listed once and only once here: there is no second navigation (no tab bar) repeating it above the page.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'simulator',
    zone: 'modules',
    label: tx('Simulateur'),
    icon: FishingHook,
    leaves: [
      { label: tx('Campagnes'), href: '/campaigns', permission: 'campaigns.view' },
      { label: tx('Automatisation'), href: '/automatisation', permission: 'programs.view' },
      { label: tx('Modèles de campagnes'), href: '/campaigns/library', permission: 'templates.view' },
      { label: tx('Pages de simulation'), href: '/page-templates', permission: 'templates.view' },
      { label: tx('Modèles d’e-mails'), href: '/email-templates', permission: 'templates.view' },
      { label: tx('Signalements'), href: '/phishing-reports', permission: 'reports.view' },
      { label: tx('Résultats de simulation'), href: '/simulation/reports', permission: 'reports.view' },
    ],
  },
  {
    id: 'academy',
    zone: 'modules',
    label: tx('Académie'),
    icon: GraduationCap,
    leaves: [
      // Two catalogues, because they are two different things: what Humely provides (consumed) and what the organization authors.
      // /training/:id is the earlier content viewer, still reached from a Humely course's own page.
      { label: tx('Formations Humely'), href: '/formations', permission: 'training.view', alsoActiveFor: ['/training'] },
      // Creating a course and the studio only ever concern the organization's own courses. A course's detail page (/formations/:id) can be
      // either kind — it says which through a navigation hint (nav-hint.ts).
      { label: tx('Mes formations'), href: '/formations/mes-cours', permission: 'training.view', feature: 'course.studio', alsoActiveFor: ['/formations/create'], alsoActivePatterns: [/^\/formations\/[^/]+\/edit\/?$/] },
      { label: tx('Rapport de formation'), href: '/formations/reports', permission: 'training.view' },
      // Course programs (automatic assignment on a cadence), kept apart from the simulation programs under Simulateur.
      { label: tx('Programmes de formation'), href: '/programs', permission: 'programs.view' },
    ],
  },
  {
    // Where the risk is, why, and what to do about it — an area of its own (it reads simulations AND training, and belongs to neither).
    // Split by question so that no page carries everything: the state (overview), what to do (actions), who (people, groups), and what
    // comes from outside (breaches). The employee and group profiles live under their list's URL and are owned by it.
    id: 'risk',
    zone: 'modules',
    label: tx('Risque humain'),
    icon: Gauge,
    leaves: [
      { label: tx('Vue d’ensemble'), href: '/risk', permission: 'risk.view' },
      { label: tx('Actions prioritaires'), href: '/risk/actions', permission: 'risk.view', feature: 'risk.detail' },
      { label: tx('Accompagnement'), href: '/risk/employees', permission: 'risk.individual.view', feature: 'risk.detail' },
      { label: tx('Groupes'), href: '/risk/groups', permission: 'risk.view', feature: 'risk.detail' },
      { label: tx('Fuites de données'), href: '/risk/exposure', permission: 'risk.view', feature: 'risk.detail' },
    ],
  },
  {
    // The identity security posture: accounts of the directories themselves (Microsoft 365, Active Directory), read-only. Distinct from the human risk above, which is about behaviours.
    id: 'sentinel',
    zone: 'modules',
    label: tx('Sentinel'),
    icon: ShieldCheck,
    leaves: [
      { label: tx('Vue d’ensemble'), href: '/sentinel', permission: 'sentinel.view' },
      { label: tx('Constats'), href: '/sentinel/findings', permission: 'sentinel.view' },
      { label: tx('Recommandations'), href: '/sentinel/recommendations', permission: 'sentinel.view' },
      { label: tx('Comptes'), href: '/sentinel/identities', permission: 'sentinel.view' },
      { label: tx('Comptes privilégiés'), href: '/sentinel/privileged', permission: 'sentinel.view' },
      { label: tx('Corrélations'), href: '/sentinel/correlations', permission: 'sentinel.view' },
      { label: tx('Connexions'), href: '/sentinel/connections', permission: 'sentinel.view' },
    ],
  },
  {
    id: 'people',
    zone: 'workspace',
    label: tx('Employés'),
    icon: Users,
    leaves: [
      { label: tx('Employés'), href: '/employees', permission: 'employees.view' },
      { label: tx('Groupes'), href: '/employees/groups', permission: 'groups.view' },
    ],
  },
  {
    id: 'insights',
    zone: 'workspace',
    label: tx('Rapports'),
    icon: FileChartColumn,
    leaves: [
      { label: tx('Posture globale'), href: '/reports', permission: 'reports.view' },
    ],
  },
  {
    // The competition and progression hub — its own area, independent from the Académie (which it feeds and is fed by). One page:
    // it collapses to a plain link. The badges catalogue is reached from the league itself, so it is not a page of its own.
    id: 'league',
    zone: 'workspace',
    label: tx('Cyber League'),
    icon: Trophy,
    leaves: [{ label: tx('Cyber League'), href: '/gamification', permission: 'gamification.view', alsoActiveFor: ['/achievements'] }],
  },
];

type Can = (permission: string) => boolean;

/** `locked`: staff switched the product off for the organisation (not openable). `planLocked`: the organisation's OFFER does not include it (still openable: the page explains what it is and which offer has it). */
export type VisibleLeaf = NavLeaf & { locked: boolean; planLocked: boolean };
export type VisibleGroup = { group: NavGroup; leaves: VisibleLeaf[] };

const GROUP_MODULE: Partial<Record<NavGroup['id'], ProductModule>> = { simulator: 'SIMULATOR', academy: 'TRAINING', risk: 'RISK', sentinel: 'SENTINEL' };

/** Groups with nothing the member may open disappear entirely. */
/** A product the organization has not bought stays in the menu, marked locked, so its value stays visible. */
export function visibleGroups(can: Can, locked: ReadonlySet<ProductModule> = new Set(), planLocked: ReadonlySet<ProductModule> = new Set(), lockedFeatures: ReadonlySet<string> = new Set()): VisibleGroup[] {
  return NAV_GROUPS
    .map((group) => {
      const productModule = GROUP_MODULE[group.id];
      const isLocked = productModule !== undefined && locked.has(productModule);
      // A product switched off by staff takes precedence: nothing to explain, nothing to open.
      const isPlanLocked = !isLocked && productModule !== undefined && planLocked.has(productModule);
      return { group, leaves: group.leaves.filter((l) => !l.permission || can(l.permission)).map((l) => ({ ...l, locked: isLocked, planLocked: isPlanLocked || (!isLocked && l.feature !== undefined && lockedFeatures.has(l.feature)) })) };
    })
    .filter((g) => g.leaves.length > 0);
}

const PATTERN_WEIGHT = 10_000;
const owns = (pathname: string, prefix: string) => pathname === prefix || pathname.startsWith(`${prefix}/`);

/** The page (and group) that owns a URL — the LONGEST matching href, so `/campaigns/library` is "Modèles de campagnes", not "Campagnes". */
export function activeLeaf(pathname: string | null): { group: NavGroup; leaf: NavLeaf } | null {
  if (!pathname) return null;
  let best: { group: NavGroup; leaf: NavLeaf; length: number } | null = null;
  for (const group of NAV_GROUPS) {
    for (const leaf of group.leaves) {
      for (const prefix of [leaf.href, ...(leaf.alsoActiveFor ?? [])]) if (owns(pathname, prefix) && (!best || prefix.length > best.length)) best = { group, leaf, length: prefix.length };
      if (leaf.alsoActivePatterns?.some((re) => re.test(pathname)) && (!best || best.length < PATTERN_WEIGHT)) best = { group, leaf, length: PATTERN_WEIGHT };
    }
  }
  return best ? { group: best.group, leaf: best.leaf } : null;
}

/** The visible leaf with this href, wherever it sits (used to honour a navigation hint). */
export function leafByHref(href: string): { group: NavGroup; leaf: NavLeaf } | null {
  for (const group of NAV_GROUPS) { const leaf = group.leaves.find((l) => l.href === href); if (leaf) return { group, leaf }; }
  return null;
}
