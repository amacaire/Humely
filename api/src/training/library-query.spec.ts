import { isEditableBy, isVisibleTo, likePattern, normalizePaging, paginationMeta } from './library-query';

const ORG_A = 'org-a';
const ORG_B = 'org-b';

describe('normalizePaging', () => {
  it('defaults, clamps and floors', () => {
    expect(normalizePaging()).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(normalizePaging(3, 10)).toEqual({ page: 3, limit: 10, offset: 20 });
    expect(normalizePaging(0, 0)).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(normalizePaging(-4, -1)).toEqual({ page: 1, limit: 20, offset: 0 });
    expect(normalizePaging(2.9, 10.7)).toEqual({ page: 2, limit: 10, offset: 10 });
    expect(normalizePaging(1, 100000).limit).toBe(50);
    expect(normalizePaging(Number.NaN, Number.NaN)).toEqual({ page: 1, limit: 20, offset: 0 });
  });
});

describe('paginationMeta', () => {
  it('always reports at least one page', () => {
    expect(paginationMeta(1, 20, 0)).toEqual({ page: 1, limit: 20, total: 0, totalPages: 1 });
    expect(paginationMeta(1, 20, 42)).toEqual({ page: 1, limit: 20, total: 42, totalPages: 3 });
  });
});

describe('likePattern', () => {
  it('escapes wildcards so a search is literal', () => {
    expect(likePattern('100%')).toBe('%100\\%%');
    expect(likePattern('a_b')).toBe('%a\\_b%');
    expect(likePattern('  phishing ')).toBe('%phishing%');
  });
});

describe('visibility (what an organization may READ)', () => {
  it('shows PUBLISHED Humely courses to everyone, never a draft or archived one', () => {
    expect(isVisibleTo(ORG_A, { scope: 'PLATFORM', status: 'PUBLISHED', organizationId: null })).toBe(true);
    expect(isVisibleTo(ORG_A, { scope: 'PLATFORM', status: 'DRAFT', organizationId: null })).toBe(false);
    expect(isVisibleTo(ORG_A, { scope: 'PLATFORM', status: 'ARCHIVED', organizationId: null })).toBe(false);
  });
  it('shows an organization course to its own organization only, whatever its status', () => {
    for (const status of ['DRAFT', 'PUBLISHED', 'ARCHIVED'] as const) {
      expect(isVisibleTo(ORG_A, { scope: 'ORGANIZATION', status, organizationId: ORG_A })).toBe(true);
      expect(isVisibleTo(ORG_B, { scope: 'ORGANIZATION', status, organizationId: ORG_A })).toBe(false);
    }
  });
});

describe('editability (what an organization may CHANGE)', () => {
  it('is only ever its own organization course — never a Humely one, never another tenant’s', () => {
    expect(isEditableBy(ORG_A, { scope: 'ORGANIZATION', organizationId: ORG_A })).toBe(true);
    expect(isEditableBy(ORG_B, { scope: 'ORGANIZATION', organizationId: ORG_A })).toBe(false);
    expect(isEditableBy(ORG_A, { scope: 'PLATFORM', organizationId: null })).toBe(false);
  });
});
