export type NavEntry = {
  href: string; label: string;
  /** Looks at a scope of clients: its link carries the scope. The others are about the cabinet or the account, not about "which clients". */
  scoped?: boolean;
  /** Only meaningful to a reseller account: left out of the bar for the others (the route itself stays, and says so if it is opened). */
  reseller?: boolean;
  /** Only once a partner offer is PUBLISHED by the platform: before that the page has nothing to show but "not defined yet", so it is not in the bar. */
  needsOffer?: boolean;
};
export type NavSection = { id: 'portfolio' | 'cabinet'; label: string; entries: NavEntry[] };

/**
 * The console, in the order of what a cabinet does with it:
 *  - the portfolio: following the clients, every day (they share the scope) — who needs a person, who has access, what to push, what to report;
 *  - the cabinet: what the person sets up for themselves, once in a while (alerts, brand, API, offer).
 * Subscriptions, the analysis assistant, the journal of one's own actions and the distributor link are not pages any more: the clients list filters by subscription
 * and sorts by priority, each client keeps its own audit log, and the others had nothing to show yet.
 */
export const NAV_SECTIONS: NavSection[] = [
  { id: 'portfolio', label: 'Portefeuille', entries: [
    { href: '/organizations', label: 'Clients', scoped: true },
    { href: '/organizations/team', label: 'Équipe', scoped: true },
    { href: '/organizations/library', label: 'Bibliothèque', scoped: true },
    { href: '/organizations/report', label: 'Rapport', scoped: true },
  ] },
  { id: 'cabinet', label: 'Cabinet', entries: [
    { href: '/organizations/alerts', label: 'Alertes' },
    { href: '/organizations/brand', label: 'Marque' },
    { href: '/organizations/integrations', label: 'Intégrations', reseller: true },
    { href: '/organizations/offer', label: 'Offre et facturation', needsOffer: true },
  ] },
];

/** `/organizations` is the Clients page only when it is exact: every other page of the console lives under it. */
export const isHere = (pathname: string, href: string) => (href === '/organizations' ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));

/** The section a path belongs to (the portfolio for anything else under /organizations, a client's file included). */
export function sectionOf(pathname: string): NavSection {
  return NAV_SECTIONS.find((s) => s.entries.some((e) => isHere(pathname, e.href))) ?? NAV_SECTIONS[0];
}

/** What the bar shows of a section for this account: a reseller-only page, and the offer before it exists, are left out unless it is the one being read. */
export function visibleEntries(section: NavSection, pathname: string, isReseller: boolean, offerPublished = true): NavEntry[] {
  return section.entries.filter((e) => ((!e.reseller || isReseller) && (!e.needsOffer || offerPublished)) || isHere(pathname, e.href));
}

/**
 * Whether the console has anything for this account: a cabinet (the reseller status) or a person who belongs to at least two organisations. An account with a
 * single organisation has no portfolio — the list would show that one organisation and every other page would compare it with nothing.
 */
export const hasPortfolio = (canCreateOrganizations: boolean | undefined, organizationCount: number | undefined): boolean => Boolean(canCreateOrganizations) || (organizationCount ?? 0) >= 2;
