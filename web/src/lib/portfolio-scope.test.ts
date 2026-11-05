import { describe, expect, it } from 'vitest';
import { ALL, MAX_SCOPE_CLIENTS, apiScopeBody, apiScopeParams, isAll, scopeFromParams, scopeLabel, scopeToParams, withScope } from './portfolio-scope';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const params = (q: string) => new URLSearchParams(q);

describe('reading a scope from the URL', () => {
  it('is everything by default, and ignores what is malformed (never an error, never wider)', () => {
    expect(scopeFromParams(params(''))).toEqual(ALL);
    expect(isAll(scopeFromParams(params('clients=nope,1%27%20or%20%271%27=%271')))).toBe(true);
  });
  it('reads a tag, trimmed and capped', () => {
    expect(scopeFromParams(params('tag=%20Sant%C3%A9%20'))).toEqual({ tag: 'Santé', ids: [] });
    expect(scopeFromParams(params(`tag=${'x'.repeat(60)}`)).tag).toHaveLength(30);
  });
  it('reads a list of clients: well-formed, distinct, capped; the list wins over a tag', () => {
    expect(scopeFromParams(params(`clients=${id(1)},${id(2).toUpperCase()},${id(1)}&tag=Santé`))).toEqual({ tag: null, ids: [id(1), id(2)] });
    const many = Array.from({ length: MAX_SCOPE_CLIENTS + 5 }, (_, i) => id(i + 1)).join(',');
    expect(scopeFromParams(params(`clients=${many}`)).ids).toHaveLength(MAX_SCOPE_CLIENTS);
  });
});

describe('writing a scope', () => {
  it('replaces the scope and keeps every other parameter', () => {
    expect(scopeToParams({ tag: 'Santé', ids: [] }, params('page=2&tag=Old&clients=x')).toString()).toBe('page=2&tag=Sant%C3%A9');
    expect(scopeToParams({ tag: null, ids: [id(1)] }, params('tag=Old')).get('clients')).toBe(id(1));
    expect(scopeToParams(ALL, params('tag=Old&sort=name')).toString()).toBe('sort=name');
  });
  it('carries the scope from one page to the next', () => {
    expect(withScope('/organizations/report', { tag: 'Santé', ids: [] })).toBe('/organizations/report?tag=Sant%C3%A9');
    expect(withScope('/organizations/team', ALL)).toBe('/organizations/team');
  });
  it('speaks the API\'s own names, for a GET and for a POST body', () => {
    expect(apiScopeParams({ tag: null, ids: [id(1), id(2)] })).toEqual({ ids: `${id(1)},${id(2)}` });
    expect(apiScopeParams({ tag: 'Santé', ids: [] })).toEqual({ tag: 'Santé' });
    expect(apiScopeParams(ALL)).toEqual({});
    expect(apiScopeBody({ tag: null, ids: [id(1)] })).toEqual({ ids: [id(1)] });
    expect(apiScopeBody(ALL)).toEqual({});
  });
});

describe('saying the scope in words', () => {
  it('names what the page looks at', () => {
    expect(scopeLabel(ALL, 12)).toBe('Tous vos clients (12)');
    expect(scopeLabel(ALL, null)).toBe('Tous vos clients');
    expect(scopeLabel({ tag: 'Santé', ids: [] }, 12)).toBe('Clients étiquetés « Santé »');
    expect(scopeLabel({ tag: null, ids: [id(1)] }, 12)).toBe('1 client choisi');
    expect(scopeLabel({ tag: null, ids: [id(1), id(2)] }, 12)).toBe('2 clients choisis');
  });
});
