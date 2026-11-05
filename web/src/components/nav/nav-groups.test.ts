import { describe, expect, it } from 'vitest';
import { activeHref, FOOTER_ITEMS, visibleItems } from './nav-config';
import { NAV_GROUPS, activeLeaf, visibleGroups } from './nav-groups';

const can = (...granted: string[]) => (p: string) => granted.includes(p);
const everything = () => true;
const labels = (c: (p: string) => boolean) => visibleGroups(c).map((g) => [g.group.label, g.leaves.map((l) => l.label)]);

describe('the two product areas', () => {
  it('splits phishing simulation from training, each with its own pages', () => {
    expect(labels(everything)).toEqual([
      ['Simulateur', ['Campagnes', 'Automatisation', 'Modèles de campagnes', 'Pages de simulation', 'Modèles d’e-mails', 'Signalements']],
      ['Académie', ['Bibliothèque de cours', 'Mes cours', 'Rapport de formation', 'Programmes de formation']],
      ['Risque humain', ['Vue d’ensemble', 'Actions prioritaires', 'Personnes à suivre', 'Groupes', 'Fuites de données']],
      ['Sentinel', ['Vue d’ensemble', 'Constats', 'Recommandations', 'Comptes', 'Comptes privilégiés', 'Corrélations', 'Connexions']],
      ['Employés', ['Employés', 'Groupes']],
      ['Rapports', ['Résultats de simulation', 'Archives des rapports']],
      ['Cyber League', ['Cyber League']],
    ]);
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
    expect(bare.find(([g]) => g === 'Simulateur')![1]).not.toContain('Modèles de campagnes');
    expect(bare.find(([g]) => g === 'Académie')).toBeUndefined();
    expect(bare.find(([g]) => g === 'Rapports')![1]).toEqual(['Résultats de simulation', 'Archives des rapports']);
    expect(bare.find(([g]) => g === 'Risque humain')).toBeUndefined();
  });
  it('gives the Cyber League an area of its own, independent from the Académie', () => {
    expect(labels(can('gamification.view')).find(([g]) => g === 'Cyber League')![1]).toEqual(['Cyber League']);
    expect(labels(can('gamification.view')).find(([g]) => g === 'Académie')).toBeUndefined();
    expect(labels(can('training.view')).find(([g]) => g === 'Cyber League')).toBeUndefined();
  });
  it('shows the risk pages the member may open: the list of people needs the individual-scores permission', () => {
    const risk = (c: (p: string) => boolean) => labels(c).find(([g]) => g === 'Risque humain')![1];
    expect(risk(can('risk.view'))).toEqual(['Vue d’ensemble', 'Actions prioritaires', 'Groupes', 'Fuites de données']);
    expect(risk(can('risk.view', 'risk.individual.view'))).toContain('Personnes à suivre');
  });
  it('shows the Académie as soon as one of its pages is allowed', () => {
    expect(labels(can('programs.view')).find(([g]) => g === 'Académie')![1]).toEqual(['Programmes de formation']);
    expect(labels(can('training.view')).find(([g]) => g === 'Académie')![1]).toEqual(['Bibliothèque de cours', 'Mes cours', 'Rapport de formation']);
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
    expect(at('/formations/create')).toBe('Académie › Mes cours');
    expect(at('/formations/abc/edit')).toBe('Académie › Mes cours');
    expect(at('/formations/abc/edit/')).toBe('Académie › Mes cours');
    expect(at('/training/abc')).toBe('Académie › Bibliothèque de cours');
    expect(at('/achievements')).toBe('Cyber League › Cyber League');
    expect(at('/employees/import')).toBe('Employés › Employés');
    expect(at('/risk/groups/abc')).toBe('Risque humain › Groupes');
    expect(at('/risk/employees/abc')).toBe('Risque humain › Personnes à suivre');
    expect(at('/risk/actions')).toBe('Risque humain › Actions prioritaires');
    expect(at('/risk/exposure')).toBe('Risque humain › Fuites de données');
    expect(at('/risk')).toBe('Risque humain › Vue d’ensemble');
  });
  it('gives the most specific page to its own row (longest match wins)', () => {
    expect(at('/campaigns/library')).toBe('Simulateur › Modèles de campagnes');
    expect(at('/formations/reports')).toBe('Académie › Rapport de formation');
    expect(at('/formations/mes-cours')).toBe('Académie › Mes cours');
    expect(at('/formations')).toBe('Académie › Bibliothèque de cours');
    // A course's detail page is either a Humely course or one of the organization's: the URL cannot say, so by default it is the library
    // and the page itself declares "Mes cours" for an own course (nav-hint.ts).
    expect(at('/formations/3f2c1a9e-0000-4000-8000-000000000000')).toBe('Académie › Bibliothèque de cours');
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
    expect(leafByHref('/formations/mes-cours')?.leaf.label).toBe('Mes cours');
    expect(leafByHref('/formations')?.leaf.label).toBe('Bibliothèque de cours');
    expect(leafByHref('/nope')).toBeNull();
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
