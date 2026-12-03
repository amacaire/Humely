import { describe, expect, it } from 'vitest';
import { activeHref, FOOTER_ITEMS, visibleItems } from './nav-config';
import { NAV_GROUPS, activeLeaf, visibleGroups } from './nav-groups';

const can = (...granted: string[]) => (p: string) => granted.includes(p);
const everything = () => true;
const labels = (c: (p: string) => boolean) => visibleGroups(c).map((g) => [g.group.label, g.leaves.map((l) => l.label)]);

describe('the two product areas', () => {
  it('splits phishing simulation from training, each with its own pages', () => {
    expect(labels(everything)).toEqual([
      ['Simulateur', ['Campagnes', 'Automatisation', 'Modèles de campagnes', 'Pages de simulation', 'Modèles d’e-mails', 'Signalements', 'Résultats de simulation']],
      ['Académie', ['Formations Humely', 'Mes formations', 'Rapport de formation', 'Programmes de formation']],
      ['Risque humain', ['Vue d’ensemble', 'Actions prioritaires', 'Accompagnement', 'Groupes', 'Fuites de données']],
      ['Sentinel', ['Vue d’ensemble', 'Constats', 'Recommandations', 'Comptes', 'Comptes privilégiés', 'Corrélations', 'Connexions']],
      ['Employés', ['Employés', 'Groupes']],
      ['Rapports', ['Posture globale']],
      ['Cyber League', ['Cyber League']],
    ]);
  });
  it('puts the four products first, in their own zone, and what cuts across them after', () => {
    const zones = visibleGroups(everything).map((g) => [g.group.id, g.group.zone]);
    expect(zones).toEqual([['simulator', 'modules'], ['academy', 'modules'], ['risk', 'modules'], ['sentinel', 'modules'], ['people', 'workspace'], ['insights', 'workspace'], ['league', 'workspace']]);
    // the order of the zones is the order of the list: a zone never comes back after the next one started
    const order = zones.map(([, zone]) => zone);
    expect(order.join(',')).toBe([...order].sort((a, b) => (a === 'modules' ? -1 : 1) - (b === 'modules' ? -1 : 1)).join(','));
  });
  it('gives every area a distinct icon (two look-alikes in one list are how people click the wrong one)', () => {
    const icons = NAV_GROUPS.map((g) => g.icon);
    expect(new Set(icons).size).toBe(icons.length);
  });
  it('puts the Cyber League last, after every other area', () => {
    expect(visibleGroups(everything).map((g) => g.group.id).at(-1)).toBe('league');
  });
  it('keeps every leaf label short enough for the 250px sidebar (no wrapping onto two lines)', () => {
    for (const leaf of NAV_GROUPS.flatMap((g) => g.leaves)) expect(leaf.label.length).toBeLessThanOrEqual(24);
  });
  it('lists every page exactly once — nothing reachable twice, nothing lost', () => {
    const hrefs = NAV_GROUPS.flatMap((g) => g.leaves.map((l) => l.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    for (const wanted of ['/campaigns', '/automatisation', '/programs', '/campaigns/library', '/page-templates', '/email-templates', '/phishing-reports', '/formations', '/formations/mes-cours', '/formations/reports', '/gamification', '/employees', '/employees/groups', '/reports', '/risk', '/risk/actions', '/risk/employees', '/risk/groups', '/risk/exposure']) expect(hrefs).toContain(wanted);
  });
});

describe('permissions', () => {
  it('hides a page the member may not open, and a group with nothing left disappears', () => {
    const bare = labels(can());
    expect(bare.find(([g]) => g === 'Simulateur')).toBeUndefined();
    expect(labels(can('campaigns.view')).find(([g]) => g === 'Simulateur')![1]).not.toContain('Modèles de campagnes');
    expect(bare.find(([g]) => g === 'Académie')).toBeUndefined();
    expect(bare.find(([g]) => g === 'Rapports')).toBeUndefined();
    expect(bare.find(([g]) => g === 'Risque humain')).toBeUndefined();
  });
  it('shows a member with no permission at all nothing of the product — least privilege, not a default menu', () => {
    expect(labels(can())).toEqual([]);
  });
  it('declares a permission on EVERY page of the menu: an entry with none would be shown to every role', () => {
    const open = NAV_GROUPS.flatMap((g) => g.leaves).filter((l) => !l.permission).map((l) => l.href);
    expect(open).toEqual([]);
  });
  it('a "Formation Only" member (training.view alone) sees the Académie and nothing else', () => {
    expect(labels(can('training.view'))).toEqual([['Académie', ['Formations Humely', 'Mes formations', 'Rapport de formation']]]);
  });
  it('a member of several modules sees exactly those modules', () => {
    const groups = labels(can('training.view', 'employees.view', 'campaigns.view'));
    expect(groups.map(([g]) => g)).toEqual(['Simulateur', 'Académie', 'Employés']);
    expect(groups.find(([g]) => g === 'Simulateur')![1]).toEqual(['Campagnes']);
    expect(groups.find(([g]) => g === 'Employés')![1]).toEqual(['Employés']);
  });
  it('hides the groups page from someone who may list people but not groups', () => {
    expect(labels(can('employees.view')).find(([g]) => g === 'Employés')![1]).toEqual(['Employés']);
    expect(labels(can('employees.view', 'groups.view')).find(([g]) => g === 'Employés')![1]).toEqual(['Employés', 'Groupes']);
  });
  it('gives the Cyber League an area of its own, independent from the Académie', () => {
    expect(labels(can('gamification.view')).find(([g]) => g === 'Cyber League')![1]).toEqual(['Cyber League']);
    expect(labels(can('gamification.view')).find(([g]) => g === 'Académie')).toBeUndefined();
    expect(labels(can('training.view')).find(([g]) => g === 'Cyber League')).toBeUndefined();
  });
  it('shows the risk pages the member may open: the list of people needs the individual-scores permission', () => {
    const risk = (c: (p: string) => boolean) => labels(c).find(([g]) => g === 'Risque humain')![1];
    expect(risk(can('risk.view'))).toEqual(['Vue d’ensemble', 'Actions prioritaires', 'Groupes', 'Fuites de données']);
    expect(risk(can('risk.view', 'risk.individual.view'))).toContain('Accompagnement');
  });
  it('shows the Académie as soon as one of its pages is allowed', () => {
    expect(labels(can('programs.view')).find(([g]) => g === 'Académie')![1]).toEqual(['Programmes de formation']);
    expect(labels(can('training.view')).find(([g]) => g === 'Académie')![1]).toEqual(['Formations Humely', 'Mes formations', 'Rapport de formation']);
  });
  it('keeps the footer to Configuration and Help — never the admin console, which is its own app now, even for platform admins', () => {
    expect(visibleItems(FOOTER_ITEMS, everything, false).map((i) => i.label)).toEqual(['Configuration', 'Aide']);
    expect(visibleItems(FOOTER_ITEMS, everything, true).map((i) => i.label)).toEqual(['Configuration', 'Aide']);
    expect(FOOTER_ITEMS.some((i) => i.href.startsWith('/admin'))).toBe(false);
    expect(visibleItems(FOOTER_ITEMS, can(), false).map((i) => i.label)).toEqual(['Aide']);
  });
});

describe('which page is highlighted', () => {
  const at = (path: string | null) => { const a = activeLeaf(path); return a ? `${a.group.label} › ${a.leaf.label}` : null; };
  it('follows the person into detail, creation and editing pages', () => {
    expect(at('/campaigns/123/report')).toBe('Simulateur › Campagnes');
    expect(at('/campaigns/new')).toBe('Simulateur › Campagnes');
    expect(at('/page-templates/xyz')).toBe('Simulateur › Pages de simulation');
    expect(at('/formations/create')).toBe('Académie › Mes formations');
    expect(at('/formations/abc/edit')).toBe('Académie › Mes formations');
    expect(at('/formations/abc/edit/')).toBe('Académie › Mes formations');
    expect(at('/training/abc')).toBe('Académie › Formations Humely');
    expect(at('/achievements')).toBe('Cyber League › Cyber League');
    expect(at('/employees/import')).toBe('Employés › Employés');
    expect(at('/risk/groups/abc')).toBe('Risque humain › Groupes');
    expect(at('/risk/employees/abc')).toBe('Risque humain › Accompagnement');
    expect(at('/risk/actions')).toBe('Risque humain › Actions prioritaires');
    expect(at('/risk/exposure')).toBe('Risque humain › Fuites de données');
    expect(at('/risk')).toBe('Risque humain › Vue d’ensemble');
  });
  it('gives the most specific page to its own row (longest match wins)', () => {
    expect(at('/campaigns/library')).toBe('Simulateur › Modèles de campagnes');
    expect(at('/formations/reports')).toBe('Académie › Rapport de formation');
    expect(at('/formations/mes-cours')).toBe('Académie › Mes formations');
    expect(at('/formations')).toBe('Académie › Formations Humely');
    // A course's detail page is either a Humely course or one of the organization's: the URL cannot say, so by default it is the library
    // and the page itself declares "Mes formations" for an own course (nav-hint.ts).
    expect(at('/formations/3f2c1a9e-0000-4000-8000-000000000000')).toBe('Académie › Formations Humely');
    expect(at('/formations/reports/users/abc')).toBe('Académie › Rapport de formation');
    expect(at('/employees/groups')).toBe('Employés › Groupes');
  });
  it('owns nothing outside the map', () => {
    expect(at('/dashboard')).toBeNull();
    expect(at('/settings/organization/general')).toBeNull();
    expect(at(null)).toBeNull();
  });
  it('highlights Configuration for the members page and the organization settings, but never for personal settings', () => {
    const hrefs = visibleItems(FOOTER_ITEMS, everything, false).map((i) => i.href);
    expect(activeHref('/settings/organization/users', hrefs)).toBe('/settings/organization');
    expect(activeHref('/settings/learning', hrefs)).toBe('/settings/organization');
    expect(activeHref('/settings/account/profile', hrefs)).toBeNull();
  });
});

describe('navigation hint', () => {
  it('lets a page that cannot be told apart by its URL declare its entry', async () => {
    const { leafByHref } = await import('./nav-groups');
    expect(leafByHref('/formations/mes-cours')?.leaf.label).toBe('Mes formations');
    expect(leafByHref('/formations')?.leaf.label).toBe('Formations Humely');
    expect(leafByHref('/nope')).toBeNull();
  });
});

describe('products the offer does not include', () => {
  const all = () => true;
  it('keeps them visible and marks them planLocked, still openable', () => {
    const risk = visibleGroups(all, new Set(), new Set(['RISK'])).find((g) => g.group.id === 'risk')!;
    expect(risk.leaves.length).toBeGreaterThan(0);
    expect(risk.leaves.every((l) => l.planLocked && !l.locked)).toBe(true);
    const simulator = visibleGroups(all, new Set(), new Set(['RISK'])).find((g) => g.group.id === 'simulator')!;
    expect(simulator.leaves.some((l) => l.planLocked)).toBe(false);
  });
  it('a product switched off by staff is "locked", never also "planLocked"', () => {
    const risk = visibleGroups(all, new Set(['RISK']), new Set(['RISK'])).find((g) => g.group.id === 'risk')!;
    expect(risk.leaves.every((l) => l.locked && !l.planLocked)).toBe(true);
  });
  it('by default nothing is plan-locked', () => {
    expect(visibleGroups(all).every((g) => g.leaves.every((l) => !l.planLocked))).toBe(true);
  });
});

describe('locked product modules', () => {
  it('keeps a locked product visible but marks every page of it as locked', () => {
    const groups = visibleGroups(() => true, new Set(['TRAINING']));
    const academy = groups.find((g) => g.group.id === 'academy')!;
    expect(academy.leaves.length).toBeGreaterThan(0);
    expect(academy.leaves.every((l) => l.locked)).toBe(true);
    const simulator = groups.find((g) => g.group.id === 'simulator')!;
    expect(simulator.leaves.some((l) => l.locked)).toBe(false);
  });
});

describe('features an offer only includes in part', () => {
  it('marks the risk detail pages, not the overview, when the offer lacks `risk.detail` (Essentiel: the score only)', () => {
    const risk = visibleGroups(everything, new Set(), new Set(), new Set(['risk.detail'])).find((g) => g.group.id === 'risk')!;
    expect(risk.leaves.find((l) => l.label === 'Vue d’ensemble')!.planLocked).toBe(false);
    for (const label of ['Actions prioritaires', 'Accompagnement', 'Groupes', 'Fuites de données']) expect(risk.leaves.find((l) => l.label === label)!.planLocked).toBe(true);
  });
  it('marks Mes formations when the offer lacks Course Studio (the periodic reports are a section of /reports, not a menu entry)', () => {
    const groups = visibleGroups(everything, new Set(), new Set(), new Set(['course.studio', 'reports.archive']));
    expect(groups.find((g) => g.group.id === 'academy')!.leaves.find((l) => l.label === 'Mes formations')!.planLocked).toBe(true);
    expect(groups.find((g) => g.group.id === 'insights')!.leaves.map((l) => l.label)).toEqual(['Posture globale']);
    expect(groups.find((g) => g.group.id === 'academy')!.leaves.find((l) => l.label === 'Formations Humely')!.planLocked).toBe(false);
  });
  it('marks nothing when no feature is missing, and never marks a page staff switched off as plan-locked', () => {
    expect(visibleGroups(everything).flatMap((g) => g.leaves).some((l) => l.planLocked)).toBe(false);
    const off = visibleGroups(everything, new Set(['RISK']), new Set(), new Set(['risk.detail'])).find((g) => g.group.id === 'risk')!;
    expect(off.leaves.every((l) => l.locked && !l.planLocked)).toBe(true);
  });
});
