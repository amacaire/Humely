import { describe, expect, it } from 'vitest';
import type { Recommendation } from './sentinel';
import { activeRecFilters, DEFAULT_REC_FILTERS, emptyState, findingsHref, findingsLine, hasChange, parseRecFilters, ranks, recFiltersQuery, sourcesOf, viewCounts, viewOf, visible } from './sentinel-recommendations';

const rec = (over: Partial<Recommendation>): Recommendation => ({
  key: 'K', title: 'Titre', risk: 'Risque', explanation: '', technical: '', steps: [], prerequisites: [], license: null, effort: 'FAIBLE', maxSeverity: 'HIGH',
  affected: 1, privilegedAffected: 0, priority: 'P2', status: 'OPEN', statusNote: null, statusBy: null, statusAt: null, controls: [{ id: 'AD_X', name: 'Contrôle AD' }], ...over,
});
const env = new Map([['AD_X', 'AD'], ['ENTRA_X', 'ENTRA'], ['HYB_X', 'HYBRID'], ['ANY_X', 'ANY']]);

describe('filters in the address', () => {
  it('reads known values and drops the rest', () => {
    expect(parseRecFilters(new URLSearchParams('view=declared_done&priority=p1&source=ad&search=%20krbtgt%20'))).toEqual({ view: 'DECLARED_DONE', priority: 'P1', source: 'AD', search: 'krbtgt' });
    expect(parseRecFilters(new URLSearchParams('view=x&priority=P9&source=moon'))).toEqual(DEFAULT_REC_FILTERS);
  });
  it('writes only what differs from the default', () => {
    expect(recFiltersQuery(DEFAULT_REC_FILTERS)).toBe('');
    expect(recFiltersQuery({ view: 'ALL', priority: 'P2', source: 'ENTRA', search: 'mfa' })).toBe('?view=ALL&priority=P2&source=ENTRA&search=mfa');
  });
});

describe('tabs and order', () => {
  const items = [rec({ key: 'A' }), rec({ key: 'B', status: 'DECLARED_DONE' }), rec({ key: 'C', status: 'IN_PROGRESS' }), rec({ key: 'D', status: 'RISK_ACCEPTED' })];
  it('groups open and in-progress as to-do', () => {
    expect(viewCounts(items)).toEqual({ TODO: 2, DECLARED_DONE: 1, RISK_ACCEPTED: 1, ALL: 4 });
    expect(viewOf('IN_PROGRESS')).toBe('TODO');
    expect(visible(items, DEFAULT_REC_FILTERS, env).map((i) => i.key)).toEqual(['A', 'C']);
  });
  it('numbers only what is still to handle, in the API order', () => {
    expect([...ranks(items)]).toEqual([['A', 1], ['C', 2]]);
  });
  it('keeps a just-changed recommendation in place, still subject to the other filters', () => {
    expect(visible(items, DEFAULT_REC_FILTERS, env, new Set(['B'])).map((i) => i.key)).toEqual(['A', 'B', 'C']);
    expect(visible(items, { ...DEFAULT_REC_FILTERS, priority: 'P1' }, env, new Set(['B']))).toEqual([]);
  });
});

describe('filters', () => {
  const items = [
    rec({ key: 'AD', priority: 'P1', title: 'Changer le mot de passe krbtgt' }),
    rec({ key: 'EN', controls: [{ id: 'ENTRA_X', name: 'Administrateurs sans MFA' }] }),
    rec({ key: 'ANY', controls: [{ id: 'ANY_X', name: 'Collecte' }] }),
    rec({ key: 'MIX', controls: [{ id: 'AD_X', name: 'a' }, { id: 'HYB_X', name: 'b' }] }),
  ];
  const keys = (f: Partial<typeof DEFAULT_REC_FILTERS>) => visible(items, { ...DEFAULT_REC_FILTERS, ...f }, env).map((i) => i.key);
  it('filters by priority, source and words (accents ignored, control names included)', () => {
    expect(keys({ priority: 'P1' })).toEqual(['AD']);
    expect(keys({ source: 'ENTRA' })).toEqual(['EN', 'ANY']);
    expect(keys({ source: 'HYBRID' })).toEqual(['ANY', 'MIX']);
    expect(keys({ search: 'KRBTGT' })).toEqual(['AD']);
    expect(keys({ search: 'administrateurs' })).toEqual(['EN']);
    expect(keys({ search: 'Changér' })).toEqual(['AD']);
  });
  it('ignores the source filter when the catalogue is not available', () => {
    expect(visible(items, { ...DEFAULT_REC_FILTERS, source: 'ENTRA' }, null)).toHaveLength(4);
    expect(sourcesOf(items[3], env)).toEqual(['AD', 'HYBRID']);
    expect(sourcesOf(items[3], null)).toEqual([]);
  });
  it('names active filters', () => {
    expect(activeRecFilters({ view: 'ALL', priority: 'P3', source: 'AD', search: 'gmsa' }).map((a) => a.label)).toEqual(['Priorité P3', 'Source : Active Directory', '« gmsa »']);
  });
});

describe('wording', () => {
  it('counts findings, not accounts', () => {
    expect(findingsLine({ affected: 1, privilegedAffected: 0 })).toBe('1 constat ouvert');
    expect(findingsLine({ affected: 12, privilegedAffected: 3 })).toBe('12 constats ouverts, dont 3 sur un compte privilégié');
    expect(findingsHref('AD_PRIV_NESTED')).toBe('/sentinel/findings?ruleId=AD_PRIV_NESTED');
  });
  it('sees a change in the status or in the note', () => {
    const item = { status: 'OPEN' as const, statusNote: 'ticket 12' };
    expect(hasChange(item, 'OPEN', ' ticket 12 ')).toBe(false);
    expect(hasChange(item, 'IN_PROGRESS', 'ticket 12')).toBe(true);
    expect(hasChange(item, 'OPEN', '')).toBe(true);
  });
  it('never reads an empty list as safety', () => {
    const counts = { TODO: 0, DECLARED_DONE: 2, RISK_ACCEPTED: 1, ALL: 3 };
    expect(emptyState(DEFAULT_REC_FILTERS, counts).text).toContain('3 recommandations sont déclarées traitées ou en risque accepté');
    expect(emptyState({ ...DEFAULT_REC_FILTERS, priority: 'P1' }, counts).reset).toBe(true);
    for (const view of ['TODO', 'DECLARED_DONE', 'RISK_ACCEPTED', 'ALL'] as const) expect(emptyState({ ...DEFAULT_REC_FILTERS, view }, counts).text).not.toMatch(/sécuris|aucun risque/i);
  });
});
