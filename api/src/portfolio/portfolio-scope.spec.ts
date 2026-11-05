import { ALL_CLIENTS, MAX_SCOPE_IDS, applyScope, inScope, isAllClients, parseScope } from './portfolio-scope';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

describe('parsing a scope', () => {
  it('is everything by default', () => { expect(parseScope({})).toEqual(ALL_CLIENTS); expect(isAllClients(parseScope({ ids: '', tag: '  ' }))).toBe(true); });
  it('reads ids from a comma list or an array: well-formed, lower-cased, once each', () => {
    expect(parseScope({ ids: `${id(1)},${id(2).toUpperCase()}, ${id(1)} ,nope,1' or '1'='1` }).ids).toEqual([id(1), id(2)]);
    expect(parseScope({ ids: [id(3), 4, null, id(3)] }).ids).toEqual([id(3)]);
    expect(parseScope({ ids: 'only-garbage' }).ids).toBeNull();
  });
  it('caps the list so a scope fits in a URL', () => {
    const many = Array.from({ length: MAX_SCOPE_IDS + 10 }, (_, i) => id(i + 1)).join(',');
    expect(parseScope({ ids: many }).ids).toHaveLength(MAX_SCOPE_IDS);
  });
  it('reads a tag, trimmed and capped; the explicit list wins over a tag', () => {
    expect(parseScope({ tag: `  ${'x'.repeat(50)} ` }).tag).toHaveLength(30);
    expect(parseScope({ tag: 'Santé', ids: id(1) })).toEqual({ ids: [id(1)], tag: null });
    expect(parseScope({ tag: 42 }).tag).toBeNull();
  });
});

describe('applying a scope', () => {
  const items = [{ id: id(1), tags: ['Santé'] }, { id: id(2), tags: ['mairie'] }, { id: id(3) }];
  it('can only NARROW the caller\'s own list: an id outside it matches nothing and adds nothing', () => {
    expect(applyScope(items, { ids: [id(2), id(99)], tag: null }).map((i) => i.id)).toEqual([id(2)]);
    expect(applyScope(items, { ids: [id(99)], tag: null })).toEqual([]);
  });
  it('filters by tag, accents and case aside, and by nothing for "all"', () => {
    expect(applyScope(items, { ids: null, tag: 'sante' }).map((i) => i.id)).toEqual([id(1)]);
    expect(applyScope(items, { ids: null, tag: 'MAIRIE' }).map((i) => i.id)).toEqual([id(2)]);
    expect(applyScope(items, ALL_CLIENTS)).toHaveLength(3);
    expect(inScope(items[2], { ids: null, tag: 'Santé' })).toBe(false);
  });
});
