import { describe, expect, it } from 'vitest';
import { countBy, filterItems, inScope, isFiltering, isGenericCategory, metaOf, neighboursOf, NO_FILTERS, pageOf, PAGE_SIZE, type Filters, type ItemLike } from './gallery-model';

const page = (over: Partial<ItemLike> & { id: string }): ItemLike => ({ name: over.id, description: '', category: 'Général', language: 'fr', isActive: true, organizationId: null, createdAt: '2026-01-01T00:00:00Z', ...over });
const pages = [
  page({ id: 'a', name: 'Connexion Microsoft 365', category: 'Microsoft 365', organizationId: 'org', createdAt: '2026-03-01T00:00:00Z', description: 'Réplique pédagogique de la page de connexion' }),
  page({ id: 'b', name: 'Bitwarden', category: 'Bitwarden', organizationId: 'org', isActive: false, createdAt: '2026-02-01T00:00:00Z' }),
  page({ id: 'c', name: 'Apple', organizationId: null, createdAt: '2026-01-15T00:00:00Z' }),
  page({ id: 'd', name: 'Portal', category: 'RH', language: 'en', organizationId: null, createdAt: '2026-01-10T00:00:00Z' }),
];
const f = (patch: Partial<Filters>): Filters => ({ ...NO_FILTERS, ...patch });
const ids = (list: ItemLike[]) => list.map((p) => p.id);
const none = new Set<string>();

describe('scope and filters', () => {
  it('splits own pages from the Humely library', () => {
    expect(ids(inScope(pages, 'mine'))).toEqual(['a', 'b']);
    expect(ids(inScope(pages, 'library'))).toEqual(['c', 'd']);
  });
  it('filters own pages by status — drafts and active — but never the library', () => {
    const mine = inScope(pages, 'mine');
    expect(ids(filterItems(mine, f({ status: 'Actifs' }), none))).toEqual(['a']);
    expect(ids(filterItems(mine, f({ status: 'Brouillons' }), none))).toEqual(['b']);
    expect(ids(filterItems(inScope(pages, 'library'), f({ scope: 'library', status: 'Brouillons' }), none))).toEqual(['c', 'd']);
  });
  it('filters by category and by language, together', () => {
    const lib = inScope(pages, 'library');
    expect(ids(filterItems(lib, f({ scope: 'library', category: 'RH' }), none))).toEqual(['d']);
    expect(ids(filterItems(lib, f({ scope: 'library', language: 'en' }), none))).toEqual(['d']);
    expect(ids(filterItems(lib, f({ scope: 'library', category: 'RH', language: 'fr' }), none))).toEqual([]);
  });
  it('searches the name, the description and the category', () => {
    const mine = inScope(pages, 'mine');
    expect(ids(filterItems(mine, f({ search: 'bitwarden' }), none))).toEqual(['b']);
    expect(ids(filterItems(mine, f({ search: 'pédagogique' }), none))).toEqual(['a']);
    expect(ids(filterItems(mine, f({ search: 'MICROSOFT' }), none))).toEqual(['a']);
    expect(ids(filterItems(mine, f({ search: '   ' }), none))).toEqual(['a', 'b']);
  });
  it('keeps only favourites when asked', () => {
    const mine = inScope(pages, 'mine');
    expect(ids(filterItems(mine, f({ favoritesOnly: true }), new Set(['b'])))).toEqual(['b']);
    expect(ids(filterItems(mine, f({ favoritesOnly: true }), none))).toEqual([]);
  });
  it('sorts', () => {
    expect(ids(filterItems(inScope(pages, 'mine'), f({ sort: 'name' }), none))).toEqual(['b', 'a']);
    expect(ids(filterItems(inScope(pages, 'mine'), f({ sort: 'oldest' }), none))).toEqual(['b', 'a']);
  });
  it('says whether the list is narrowed (scope and sort do not narrow it)', () => {
    expect(isFiltering(NO_FILTERS)).toBe(false);
    expect(isFiltering(f({ scope: 'library', sort: 'name' }))).toBe(false);
    expect(isFiltering(f({ status: 'Actifs' }))).toBe(true);
    expect(isFiltering(f({ favoritesOnly: true }))).toBe(true);
    expect(isFiltering(f({ category: 'RH' }))).toBe(true);
  });
});

describe('helpers', () => {
  it('counts distinct values, most frequent first', () => expect(countBy(pages, (p) => p.category)[0]).toEqual({ value: 'Bitwarden', count: 1 }));
  it('counts with ties by name', () => expect(countBy([page({ id: '1', category: 'B' }), page({ id: '2', category: 'A' }), page({ id: '3', category: 'B' })], (p) => p.category)).toEqual([{ value: 'B', count: 2 }, { value: 'A', count: 1 }]));
  it('recognises the catch-all category', () => { expect(isGenericCategory('Général')).toBe(true); expect(isGenericCategory(' general ')).toBe(true); expect(isGenericCategory('Finance')).toBe(false); });
  it('shows the category unless generic, and the language only when several exist', () => {
    const label = (c: string) => (c === 'fr' ? 'Français' : 'English');
    expect(metaOf({ category: 'Général', language: 'fr' }, label, false)).toEqual([]);
    expect(metaOf({ category: 'RH', language: 'fr' }, label, false)).toEqual(['RH']);
    expect(metaOf({ category: 'RH', language: 'en' }, label, true)).toEqual(['RH', 'English']);
  });
  it('pages by PAGE_SIZE', () => {
    const many = Array.from({ length: PAGE_SIZE + 5 }, (_, i) => i);
    expect(pageOf(many, 1)).toMatchObject({ rest: 5 });
    expect(pageOf(many, 2).rest).toBe(0);
  });
  it('finds neighbours', () => {
    expect(neighboursOf(pages, 'b')).toMatchObject({ index: 1, total: 4, previous: pages[0], next: pages[2] });
    expect(neighboursOf(pages, 'zz').index).toBe(-1);
  });
});
