import { describe, expect, it } from 'vitest';
import { DEFAULT_VIEW, effectiveQuery, hasFilters, lastPage, pageWindow, parseView, viewQuery, type NotificationsView } from './notifications-view';

const params = (q: string) => new URLSearchParams(q);

describe('parseView', () => {
  it('is the plain view for a plain address', () => {
    expect(parseView(params(''))).toEqual(DEFAULT_VIEW);
  });
  it('reads status, type, search, page and size', () => {
    expect(parseView(params('statut=non-lues&type=CAMPAIGN_REPORT_READY&q=Dropbox&page=3&par=50'))).toEqual({ status: 'unread', type: 'CAMPAIGN_REPORT_READY', q: 'Dropbox', page: 3, size: 50 });
    expect(parseView(params('statut=traitees')).status).toBe('archived');
  });
  it('falls back to the default for anything unknown, never an error', () => {
    expect(parseView(params('statut=x&type=NOPE&page=0&par=7'))).toEqual(DEFAULT_VIEW);
    expect(parseView(params('page=abc')).page).toBe(1);
    expect(parseView(params('page=1.5')).page).toBe(1);
    expect(parseView(params('page=-2')).page).toBe(1);
  });
  it('tidies and bounds the search', () => {
    expect(parseView(params('q=%20%20a%20%20%20b%20')).q).toBe('a b');
    expect(parseView(params(`q=${'x'.repeat(300)}`)).q).toHaveLength(100);
  });
});

describe('viewQuery', () => {
  it('writes nothing for the plain view, and only what differs otherwise', () => {
    expect(viewQuery(DEFAULT_VIEW)).toBe('');
    expect(viewQuery({ ...DEFAULT_VIEW, status: 'unread' })).toBe('?statut=non-lues');
    expect(viewQuery({ status: 'archived', type: 'CAMPAIGN_COMPLETED', q: 'Secret Santa', page: 2, size: 100 })).toBe('?statut=traitees&type=CAMPAIGN_COMPLETED&q=Secret+Santa&page=2&par=100');
  });
  it('round-trips', () => {
    const view: NotificationsView = { status: 'unread', type: 'REAL_PHISHING_REPORT', q: 'a & b', page: 4, size: 50 };
    expect(parseView(params(viewQuery(view)))).toEqual(view);
  });
});

describe('filters', () => {
  it('ignores a search that is too short to mean anything', () => {
    expect(effectiveQuery('a')).toBe('');
    expect(effectiveQuery(' ab ')).toBe('ab');
    expect(hasFilters({ type: '', q: 'a' })).toBe(false);
    expect(hasFilters({ type: '', q: 'ab' })).toBe(true);
    expect(hasFilters({ type: 'CAMPAIGN_FAILED', q: '' })).toBe(true);
  });
});

describe('pages', () => {
  it('counts the last page, at least one', () => {
    expect(lastPage(0, 25)).toBe(1);
    expect(lastPage(41, 25)).toBe(2);
    expect(lastPage(50, 25)).toBe(2);
    expect(lastPage(51, 25)).toBe(3);
  });
  it('shows few pages whole', () => {
    expect(pageWindow(1, 1)).toEqual([1]);
    expect(pageWindow(2, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });
  it('shows the first, the last and the neighbours, with a gap where it saves nothing to name the page', () => {
    expect(pageWindow(1, 40)).toEqual([1, 2, null, 40]);
    expect(pageWindow(20, 40)).toEqual([1, null, 19, 20, 21, null, 40]);
    expect(pageWindow(40, 40)).toEqual([1, null, 39, 40]);
    expect(pageWindow(3, 8)).toEqual([1, 2, 3, 4, null, 8]);
    expect(pageWindow(5, 12)).toEqual([1, null, 4, 5, 6, null, 12]);
  });
  it('names a single missing page instead of a gap', () => {
    expect(pageWindow(4, 8)).toEqual([1, 2, 3, 4, 5, null, 8]);
    expect(pageWindow(5, 9)).toEqual([1, null, 4, 5, 6, null, 9]);
  });
});
