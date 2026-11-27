import { distinctNames, isOrganisationHint, portalEntryPath } from './portal-link';

describe('the organisation hint of the entry page', () => {
  it('accepts a slug and nothing that could be anything else', () => {
    for (const ok of ['humely-demo', 'widip-99e29d', 'a', 'x1']) expect(isOrganisationHint(ok)).toBe(true);
    for (const bad of ['', 'Humely Demo', '-abc', 'a/b', 'a?b=1', 'a b', '<script>', 'A', 'a'.repeat(121), null, undefined, 42, '00000000-0000-0000-0000-000000000001; drop']) expect(isOrganisationHint(bad)).toBe(false);
  });
  it('builds the entry path with the hint only when it is valid', () => {
    expect(portalEntryPath('humely-demo')).toBe('/mon-espace?o=humely-demo');
    expect(portalEntryPath(null)).toBe('/mon-espace');
    expect(portalEntryPath('Bad Slug')).toBe('/mon-espace');
  });
  it('tells apart two organisations that share a name', () => {
    expect(distinctNames(['Humely Demo', 'WIDIP', 'WIDIP', 'WIDIP'])).toEqual(['Humely Demo', 'WIDIP', 'WIDIP (2)', 'WIDIP (3)']);
  });
});
