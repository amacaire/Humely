import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS, hasPortfolio, isHere, sectionOf, visibleEntries } from './portfolio-nav';

const section = (id: string) => NAV_SECTIONS.find((s) => s.id === id)!;

describe('console navigation', () => {
  it('places every page of the console in exactly one section', () => {
    const hrefs = NAV_SECTIONS.flatMap((s) => s.entries.map((e) => e.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).toHaveLength(8);
  });

  it('keeps each section short enough that nothing needs a menu', () => {
    for (const s of NAV_SECTIONS) expect(s.entries.length).toBeLessThanOrEqual(4);
  });

  it('only the pages that look at clients carry the scope', () => {
    const scoped = NAV_SECTIONS.flatMap((s) => s.entries).filter((e) => e.scoped).map((e) => e.label);
    expect(scoped).toEqual(['Clients', 'Équipe', 'Bibliothèque', 'Rapport']);
  });

  it('matches /organizations to the Clients page only when it is exact', () => {
    expect(isHere('/organizations', '/organizations')).toBe(true);
    expect(isHere('/organizations/team', '/organizations')).toBe(false);
    expect(isHere('/organizations/team', '/organizations/team')).toBe(true);
    expect(isHere('/organizations/teamwork', '/organizations/team')).toBe(false);
  });

  it('finds the section of a path, the portfolio by default (a client file included)', () => {
    expect(sectionOf('/organizations/brand').id).toBe('cabinet');
    expect(sectionOf('/organizations/offer').id).toBe('cabinet');
    expect(sectionOf('/organizations/3f2a9c1e-0000-4000-8000-000000000000').id).toBe('portfolio');
    expect(sectionOf('/organizations').id).toBe('portfolio');
  });

  it('has no page of its own for what the clients list does (subscriptions), nor for what is not ready or not needed', () => {
    const hrefs = NAV_SECTIONS.flatMap((s) => s.entries).map((e) => e.href);
    for (const gone of ['/organizations/billing', '/organizations/subscriptions', '/organizations/insights', '/organizations/activity', '/organizations/distribution']) expect(hrefs).not.toContain(gone);
  });

  it('leaves the reseller-only page out of the bar of the other accounts', () => {
    const labels = (isReseller: boolean, offer = true, path = '/organizations/alerts') => visibleEntries(section('cabinet'), path, isReseller, offer).map((e) => e.label);
    expect(labels(true)).toEqual(['Alertes', 'Marque', 'Intégrations', 'Offre et facturation']);
    expect(labels(false)).toEqual(['Alertes', 'Marque', 'Offre et facturation']);
  });

  it('shows the offer page only once an offer is published (or while it is the page being read)', () => {
    expect(visibleEntries(section('cabinet'), '/organizations/alerts', true, false).map((e) => e.label)).toEqual(['Alertes', 'Marque', 'Intégrations']);
    expect(visibleEntries(section('cabinet'), '/organizations/offer', true, false).map((e) => e.label)).toContain('Offre et facturation');
  });

  it('still shows a reseller-only page when it is the one being read', () => {
    expect(visibleEntries(section('cabinet'), '/organizations/integrations', false).map((e) => e.label)).toContain('Intégrations');
  });

  it('has a console only for a cabinet or for someone in two organisations or more', () => {
    expect(hasPortfolio(false, 1)).toBe(false);
    expect(hasPortfolio(undefined, undefined)).toBe(false);
    expect(hasPortfolio(false, 2)).toBe(true);
    expect(hasPortfolio(true, 1)).toBe(true);
  });
});
