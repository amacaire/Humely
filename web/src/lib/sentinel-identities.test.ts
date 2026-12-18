import { describe, expect, it } from 'vitest';
import type { IdentityRow, Overview } from './sentinel';
import { accountIdentifiers, accountName, accountState, activeIdentityFilters, activity, clearIdentityFilters, DEFAULT_IDENTITY_FILTERS, findingsHref, identityFiltersQuery, identityListQuery, inventoryEmpty, listReturn, parseIdentityFilters, privilegeSummary, sourceStates, withIdentityFilter } from './sentinel-identities';

const ID = '0b7c6a52-6f1e-4d1a-9c55-0f4c1b2a3d4e';
const parse = (q: string) => parseIdentityFilters(new URLSearchParams(q));
type Conn = Overview['connections'][number];
const conn = (over: Partial<Conn>): Conn => ({ id: 'c1', kind: 'ENTRA', label: 'Contoso', syncStatus: 'IDLE', lastRunAt: null, lastRunStatus: null, lastErrorCode: null, lastSuccessAt: '2026-12-17T10:00:00Z', stale: false, coverage: {}, ...over });

describe('inventory filters', () => {
  it('reads the overview links as they are', () => {
    expect(parse('source=ENTRA&mfa=NOT_REGISTERED&enabled=true')).toEqual({ ...DEFAULT_IDENTITY_FILTERS, source: 'ENTRA', mfa: 'NOT_REGISTERED', enabled: 'true' });
  });
  it('keeps every API filter and drops what the API would refuse', () => {
    expect(parse(`search=%20alice%20&source=AD&connectionId=${ID}&kind=GUEST&serviceAccount=SUSPECTED&privileged=true&includeMissing=true&page=3&limit=50`))
      .toEqual({ search: 'alice', source: 'AD', connectionId: ID, mfa: '', enabled: '', kind: 'GUEST', serviceAccount: 'SUSPECTED', privileged: true, includeMissing: true, page: 3, limit: 50 });
    expect(parse('source=LDAP&connectionId=x&mfa=OFF&enabled=yes&kind=ROBOT&serviceAccount=MAYBE&privileged=1&page=0&limit=7')).toEqual(DEFAULT_IDENTITY_FILTERS);
    expect(parse(`search=${'a'.repeat(200)}`).search).toHaveLength(120);
  });
  it('writes only what differs from the default, and round-trips', () => {
    expect(identityFiltersQuery(DEFAULT_IDENTITY_FILTERS)).toBe('');
    const f = { ...DEFAULT_IDENTITY_FILTERS, search: 'bob', mfa: 'UNKNOWN', privileged: true, page: 2, limit: 100 };
    expect(identityFiltersQuery(f)).toBe('?search=bob&mfa=UNKNOWN&privileged=true&page=2&limit=100');
    expect(parse(identityFiltersQuery(f).slice(1))).toEqual(f);
  });
  it('asks the API for its own parameters; the privileged page always filters privileged', () => {
    expect(identityListQuery(DEFAULT_IDENTITY_FILTERS)).toBe('page=1&limit=25');
    expect(identityListQuery(DEFAULT_IDENTITY_FILTERS, true)).toBe('page=1&limit=25&privileged=true');
    expect(identityListQuery({ ...DEFAULT_IDENTITY_FILTERS, source: 'AD', enabled: 'false', includeMissing: true, search: 'x' })).toBe('page=1&limit=25&source=AD&enabled=false&includeMissing=true&search=x');
  });
  it('goes back to page 1 on change, and clearing keeps the page size', () => {
    const f = { ...DEFAULT_IDENTITY_FILTERS, kind: 'USER', page: 4, limit: 50 };
    expect(withIdentityFilter(f, 'mfa', 'REGISTERED')).toMatchObject({ kind: 'USER', mfa: 'REGISTERED', page: 1 });
    expect(clearIdentityFilters(f)).toEqual({ ...DEFAULT_IDENTITY_FILTERS, limit: 50 });
  });
  it('names each active filter; on the privileged page, privileged is the page itself', () => {
    const f = { ...DEFAULT_IDENTITY_FILTERS, search: 'bob', connectionId: ID, mfa: 'NOT_VERIFIABLE', enabled: 'false', privileged: true, includeMissing: true };
    expect(activeIdentityFilters(f, 'Contoso').map((a) => a.label)).toEqual(['Recherche : « bob »', 'Annuaire : Contoso', 'MFA : Non vérifiable', 'Comptes désactivés', 'Privilégiés', 'Absents de la source inclus']);
    expect(activeIdentityFilters(f, null, true).map((a) => a.key)).not.toContain('privileged');
    expect(activeIdentityFilters(f)[1].label).toBe('Annuaire : sélectionné');
  });
});

describe('an account in words', () => {
  it('names and identifies it as collected', () => {
    expect(accountName({ displayName: null, accountName: 'svc_sql', principalName: null })).toBe('svc_sql');
    expect(accountName({ displayName: null, accountName: null, principalName: null })).toBe('Sans nom');
    expect(accountIdentifiers({ source: 'AD', principalName: 'alice@corp.local', accountName: 'amartin' })).toEqual(['alice@corp.local', 'amartin']);
    expect(accountIdentifiers({ source: 'ENTRA', principalName: 'alice@contoso.com', accountName: 'alice' })).toEqual(['alice@contoso.com']);
    expect(accountIdentifiers({ source: 'AD', principalName: null, accountName: 'krbtgt' })).toEqual(['krbtgt']);
  });
  it('says the directory state, unknown as unknown', () => {
    expect(accountState({ enabled: true, missingSince: null }).label).toBe('Actif');
    expect(accountState({ enabled: false, missingSince: null }).label).toBe('Désactivé');
    expect(accountState({ enabled: null, missingSince: null }).label).toBe('État inconnu');
    expect(accountState({ enabled: true, missingSince: '2026-12-01T00:00:00Z' })).toMatchObject({ tone: 'warning' });
  });
  it('never reads unknown activity as inactivity', () => {
    const base = { source: 'ENTRA' as const, lastActivityAt: null, lastActivitySource: null, activityObservedAt: null };
    expect(activity(base)).toMatchObject({ text: 'Non collectée', known: false });
    expect(activity({ ...base, activityObservedAt: '2026-12-17T10:00:00Z' })).toMatchObject({ text: 'Aucune connexion relevée', known: true });
    expect(activity({ ...base, source: 'AD', lastActivityAt: '2026-12-01T00:00:00Z', lastActivitySource: 'AD_LAST_LOGON_TIMESTAMP', activityObservedAt: '2026-12-17T10:00:00Z' }).text).toMatch(/^≈ /);
    expect(activity({ ...base, lastActivityAt: '2026-12-01T00:00:00Z', lastActivitySource: 'ENTRA_SIGN_IN' }).text).not.toMatch(/≈/);
  });
  it('puts tier 0 first without scoring anything', () => {
    const privileges: IdentityRow['privileges'] = [{ name: 'Helpdesk', tier: 1, assignment: 'PERMANENT', via: [] }, { name: 'Domain Admins', tier: 0, assignment: 'NESTED', via: ['IT'] }, { name: 'Backup Operators', tier: 1, assignment: 'DIRECT', via: [] }];
    const p = privilegeSummary({ privileges });
    expect(p.shown.map((x) => x.name)).toEqual(['Domain Admins', 'Backup Operators']);
    expect(p).toMatchObject({ more: 1, tier0: 1 });
  });
  it('links to exactly this account\'s findings', () => {
    expect(findingsHref({ id: ID })).toBe(`/sentinel/findings?identityId=${ID}`);
  });
});

describe('sources and empty list', () => {
  it('says how fresh each directory is, never fresher than it is', () => {
    const states = sourceStates([conn({}), conn({ id: 'c2', kind: 'AD', lastSuccessAt: null }), conn({ id: 'c3', stale: true }), conn({ id: 'c4', syncStatus: 'RUNNING', lastSuccessAt: null })]);
    expect(states.map((s) => s.tone)).toEqual(['normal', 'warning', 'warning', 'muted']);
    expect(states[1].text).toBe('jamais collecté');
    expect(states[3].text).toBe('première collecte en cours');
    expect(sourceStates(undefined)).toEqual([]);
  });
  it('says why the list is empty', () => {
    expect(inventoryEmpty(2, [conn({})], false)).toMatchObject({ reset: true });
    expect(inventoryEmpty(0, [], false).title).toBe('Aucun annuaire connecté');
    expect(inventoryEmpty(0, [conn({ lastSuccessAt: null })], false).title).toBe('Aucune collecte terminée pour l’instant');
    expect(inventoryEmpty(0, [conn({})], true).text).toMatch(/ne prouve pas/);
    expect(inventoryEmpty(0, null, false).title).toBe('Aucun compte collecté');
  });
});

describe('back to the list', () => {
  it('follows only an inventory path of this app', () => {
    expect(listReturn('/sentinel/identities?mfa=UNKNOWN&page=2')).toEqual({ href: '/sentinel/identities?mfa=UNKNOWN&page=2', label: 'Comptes' });
    expect(listReturn('/sentinel/privileged')).toEqual({ href: '/sentinel/privileged', label: 'Comptes privilégiés' });
    for (const bad of [null, '', 'https://evil.example.com/sentinel/identities', '//evil.example.com', '/sentinel/identities/abc', '/settings']) expect(listReturn(bad)).toEqual({ href: '/sentinel/identities', label: 'Comptes' });
  });
});
