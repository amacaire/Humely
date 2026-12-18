import { describe, expect, it } from 'vitest';
import { activeFilters, apiFilters, clearFilters, controlFor, DEFAULT_FILTERS, emptyState, exportQuery, filtersQuery, listQuery, parseFilters, rowDate, standing, timeline, withFilter, type ControlResultRow } from './sentinel-findings';

const at = '2026-12-10T08:00:00.000Z';
const later = '2026-12-12T08:00:00.000Z';
const open = { state: 'OPEN' as const, lastObservedAt: at, resolvedAt: null, connectionId: 'c1' };
const control = (over: Partial<ControlResultRow>): ControlResultRow => ({ ruleId: 'R1', scopeKey: 'c1', status: 'RISK', detail: null, evaluatedAt: at, ...over });

describe('filters and address', () => {
  it('reads known values and drops what the API would refuse', () => {
    const f = parseFilters(new URLSearchParams('state=RESOLVED&severity=HIGH&category=MFA&scope=LOCAL&ruleId=AD_INACTIVE&search=%20alice%20&page=3&limit=50'));
    expect(f).toEqual({ state: 'RESOLVED', severity: 'HIGH', category: 'MFA', scope: 'LOCAL', ruleId: 'AD_INACTIVE', identityId: '', search: 'alice', page: 3, limit: 50 });
    expect(parseFilters(new URLSearchParams('state=CLOSED&severity=huge&category=X&scope=moon&ruleId=a%20b&page=-2&limit=7'))).toEqual(DEFAULT_FILTERS);
  });
  it('round-trips through the address, writing only what differs from the default', () => {
    expect(filtersQuery(DEFAULT_FILTERS)).toBe('');
    const f = { ...DEFAULT_FILTERS, state: 'NOT_VERIFIABLE' as const, search: 'é & co', page: 2 };
    expect(parseFilters(new URLSearchParams(filtersQuery(f).slice(1)))).toEqual(f);
    expect(filtersQuery(DEFAULT_FILTERS, 'f1')).toBe('?finding=f1');
  });
  it('sends the same filters to the list and the export, duplicates included only for one control', () => {
    const f = { ...DEFAULT_FILTERS, severity: 'CRITICAL', ruleId: 'R1', page: 4, limit: 100 };
    expect(apiFilters(f)).toEqual({ state: 'OPEN', ruleId: 'R1', includeDuplicates: 'true', severity: 'CRITICAL' });
    expect(exportQuery(f)).toBe('state=OPEN&ruleId=R1&includeDuplicates=true&severity=CRITICAL');
    expect(listQuery(f)).toBe('page=4&limit=100&state=OPEN&ruleId=R1&includeDuplicates=true&severity=CRITICAL');
    expect(apiFilters(DEFAULT_FILTERS)).toEqual({ state: 'OPEN' });
  });
  it('goes back to page 1 on any change and keeps state and page size when clearing', () => {
    const f = { ...DEFAULT_FILTERS, state: 'RESOLVED' as const, severity: 'LOW', page: 5, limit: 50 };
    expect(withFilter(f, 'scope', 'CLOUD')).toMatchObject({ scope: 'CLOUD', severity: 'LOW', page: 1 });
    expect(clearFilters(f)).toEqual({ ...DEFAULT_FILTERS, state: 'RESOLVED', limit: 50 });
  });
  it('lists every active filter, the control by its name when known', () => {
    const f = { ...DEFAULT_FILTERS, ruleId: 'R1', severity: 'CRITICAL', category: 'HYBRID', scope: 'CLOUD', search: 'bob' };
    expect(activeFilters(f, 'Comptes inactifs').map((a) => a.label)).toEqual(['Contrôle : Comptes inactifs', 'Sévérité : Critique', 'Catégorie : Hybride', 'Périmètre : Cloud', 'Recherche : « bob »']);
    expect(activeFilters(f)[0].label).toBe('Contrôle : R1');
    expect(activeFilters(DEFAULT_FILTERS)).toEqual([]);
  });
  it('lists one account\'s open findings as its inventory row counts them: duplicates included, the id validated', () => {
    const id = '0b7c6a52-6f1e-4d1a-9c55-0f4c1b2a3d4e';
    const f = parseFilters(new URLSearchParams(`identityId=${id}`));
    expect(f.identityId).toBe(id);
    expect(parseFilters(new URLSearchParams('identityId=not-a-uuid')).identityId).toBe('');
    expect(filtersQuery(f)).toBe(`?identityId=${id}`);
    expect(listQuery(f)).toBe(`page=1&limit=25&state=OPEN&identityId=${id}&includeDuplicates=true`);
    expect(activeFilters(f, null, 'Alice Martin')[0]).toEqual({ key: 'identityId', label: 'Compte : Alice Martin' });
    expect(activeFilters(f)[0].label).toBe('Compte : sélectionné');
    expect(withFilter(f, 'identityId', '')).toMatchObject({ identityId: '', page: 1 });
  });
});

describe('empty list', () => {
  it('blames the filters when there are some', () => {
    expect(emptyState({ ...DEFAULT_FILTERS, search: 'zz' }, true)).toMatchObject({ title: 'Aucun compte ni contrôle ne contient « zz »', reset: true });
    expect(emptyState({ ...DEFAULT_FILTERS, severity: 'LOW' }, true)).toMatchObject({ title: 'Aucun constat ne correspond à ces filtres', reset: true });
  });
  it('never says "no risk" without an analysis, nor proof of absence with one', () => {
    expect(emptyState(DEFAULT_FILTERS, false).title).toBe('Aucune analyse pour l’instant');
    const none = emptyState(DEFAULT_FILTERS, true);
    expect(none.title).toBe('Aucun constat ouvert');
    expect(none.text).toContain('pas une preuve d’absence de risque');
    expect(emptyState({ ...DEFAULT_FILTERS, state: 'RESOLVED' }, null).title).toBe('Aucun constat résolu');
  });
});

describe('standing since the last analysis', () => {
  it('finds the control of the finding’s own directory, or the hybrid scope', () => {
    const rows = [control({ scopeKey: 'c2' }), control({ scopeKey: 'HYBRID', status: 'PASS' }), control({})];
    expect(controlFor({ ruleId: 'R1', connectionId: 'c1' }, rows)).toBe(rows[2]);
    expect(controlFor({ ruleId: 'R1', connectionId: null }, rows)).toBe(rows[1]);
    expect(controlFor({ ruleId: 'R9', connectionId: 'c1' }, rows)).toBeUndefined();
    expect(controlFor({ ruleId: 'R1', connectionId: 'c1' }, undefined)).toBeNull();
  });
  it('an open finding observed by the last analysis says so', () => {
    expect(standing(open, control({}))).toMatchObject({ tone: 'neutral', title: expect.stringContaining('Observé par la dernière analyse') });
  });
  it('a failed, partial or stale collection leaves it open and says it was not checked again', () => {
    for (const status of ['COLLECTION_ERROR', 'INSUFFICIENT_DATA', 'STALE', 'NOT_RUN'] as const) {
      const s = standing(open, control({ status, evaluatedAt: later }));
      expect(s.tone).toBe('warning');
      expect(s.title).toContain('Pas revérifié');
      expect(s.text).toContain('ne résout jamais un constat');
    }
    expect(standing(open, undefined).text).toContain('ne le résout pas');
    // A partial read: the control still reports RISK from the accounts it could read, but did not see this one again.
    const partial = standing(open, control({ status: 'RISK', detail: 'adUsers', evaluatedAt: later }));
    expect(partial).toMatchObject({ tone: 'warning', title: expect.stringContaining('Pas revérifié') });
    expect(partial.text).toContain('lecture partielle : Comptes AD');
  });
  it('says the seconds when the last observation and the failed analysis share a minute', () => {
    const s = standing({ ...open, lastObservedAt: '2026-12-10T08:00:05.000Z' }, control({ status: 'COLLECTION_ERROR', evaluatedAt: '2026-12-10T08:00:40.000Z' }));
    expect(s.title).toMatch(/\d{2}:\d{2}:05$/);
    expect(s.text).toMatch(/\d{2}:\d{2}:40\)/);
    expect(standing(open, control({ status: 'STALE', evaluatedAt: later })).title).not.toMatch(/:\d{2}:\d{2}$/);
  });
  it('says nothing about the analysis when its results could not be read', () => {
    expect(standing(open, null)).toEqual({ tone: 'neutral', title: expect.stringContaining('Dernière observation'), text: 'Le résultat de la dernière analyse n’a pas pu être lu.' });
  });
  it('explains a finding no longer verifiable from the control’s limit, and dates it from its event', () => {
    const nv = { ...open, state: 'NOT_VERIFIABLE' as const };
    const s = standing(nv, control({ status: 'NOT_VERIFIABLE', detail: 'DENIED', evaluatedAt: later }), [{ event: 'NOT_VERIFIABLE', at: later }, { event: 'DETECTED', at }]);
    expect(s.title).toMatch(/^Non vérifiable depuis le /);
    expect(s.text).toContain('Une autorisation Microsoft manque');
    expect(s.text).toContain('ni résolu ni confirmé');
    expect(standing({ ...nv, connectionId: null }, undefined).text).toContain('croise un annuaire local');
  });
  it('a resolved finding gives its date and the rule that resolved it', () => {
    const s = standing({ ...open, state: 'RESOLVED', resolvedAt: later }, null);
    expect(s.tone).toBe('success');
    expect(s.text).toContain('données complètes et récentes');
  });
});

describe('rows and history', () => {
  it('leads with the resolution date once resolved', () => {
    expect(rowDate({ state: 'RESOLVED', lastObservedAt: at, resolvedAt: later })).toEqual({ label: 'Résolu le', iso: later });
    expect(rowDate({ state: 'OPEN', lastObservedAt: at, resolvedAt: null })).toEqual({ label: 'Vu le', iso: at });
  });
  it('keeps unknown events by their code', () => {
    expect(timeline([{ event: 'REOPENED', at }, { event: 'MERGED', at }]).map((e) => e.label)).toEqual(['Réapparu', 'MERGED']);
  });
});
