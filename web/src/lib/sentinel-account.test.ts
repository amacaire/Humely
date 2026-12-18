import { describe, expect, it } from 'vitest';
import type { Finding, IdentityDetail } from './sentinel';
import { accountAttributes, accountDates, anchorOf, evidenceRefs, findingsOn, openTally, privilegeChain, privilegeGroups, refLabel, scopeLabel, splitFindings } from './sentinel-account';

type Privilege = IdentityDetail['privileges'][number];
const priv = (over: Partial<Privilege>): Privilege => ({ name: 'Administrators', tier: 0, assignment: 'DIRECT', via: [], scope: 'corp.example', firstSeenAt: '2026-12-01T00:00:00Z', lastSeenAt: '2026-12-18T10:00:00Z', type: 'AD_GROUP', ...over });
const finding = (over: Partial<Finding>): Finding => ({ id: 'f1', ruleId: 'R', ruleVersion: 1, ruleName: 'R', category: null, connectionId: 'c', environment: null, identityId: 'i', subjectScope: 'LOCAL', subjectLabel: 's', severity: 'HIGH', state: 'OPEN', evidence: {}, isDuplicate: false, collectedAt: null, firstDetectedAt: '2026-12-18T10:00:00Z', lastObservedAt: '2026-12-18T10:00:00Z', resolvedAt: null, reopenCount: 0, trend: 'NEW', ...over });

describe('directory attributes', () => {
  it('says what is set, what is not, and what was never collected', () => {
    const rows = accountAttributes({ source: 'AD', signals: { passwordNotRequired: true, adminCount: true, notDelegated: false, preAuthNotRequired: false } });
    const by = Object.fromEntries(rows.map((r) => [r.key, r]));
    expect(by.passwordNotRequired).toMatchObject({ value: 'Positionné', tone: 'flag' });
    expect(by.passwordNotRequired.note).toMatch(/ne prouve pas que le mot de passe actuel est vide/);
    expect(by.adminCount.note).toMatch(/Ne prouve pas un privilège actuel/);
    expect(by.notDelegated).toMatchObject({ value: 'Non positionné', tone: 'neutral' });
    expect(by.notDelegated.note).toMatch(/pas, à lui seul, une faille/);
    expect(by.reversibleEncryption).toMatchObject({ value: 'Non collecté', tone: 'unknown' });
    expect(rows.slice(0, 2).map((r) => r.key).sort()).toEqual(['adminCount', 'passwordNotRequired']);
  });
  it('shows a set protection as such', () => {
    const by = Object.fromEntries(accountAttributes({ source: 'AD', signals: { notDelegated: true, protectedUsers: true } }).map((r) => [r.key, r]));
    expect(by.notDelegated.tone).toBe('protected');
    expect(by.protectedUsers.tone).toBe('protected');
  });
  it('has no AD attributes for a Microsoft 365 account', () => {
    expect(accountAttributes({ source: 'ENTRA', signals: {} })).toEqual([]);
    expect(accountDates({ source: 'ENTRA', createdAtSource: '2025-08-05T00:00:00Z', signals: {} }).map((d) => d.technical)).toEqual(['createdDateTime']);
  });
  it('reads password and expiry dates, a null pwdLastSet as never set', () => {
    const dates = accountDates({ source: 'AD', createdAtSource: null, signals: { passwordLastSetAt: null, accountExpiresAt: '2027-01-01T00:00:00Z' } });
    expect(dates.map((d) => d.key)).toEqual(['passwordLastSetAt', 'accountExpiresAt']);
    expect(dates[0].value).toMatch(/^Jamais/);
  });
});

describe('privileges', () => {
  it('reads a nested path from the account up', () => {
    expect(privilegeChain({ name: 'Administrators', via: ['Admins du domaine', 'Admins IT'] })).toEqual(['Ce compte', 'Admins IT', 'Admins du domaine', 'Administrators']);
  });
  it('keeps a direct and a nested hold of the same group apart, direct first, tier 0 first', () => {
    const groups = privilegeGroups([priv({ name: 'DnsAdmins', tier: 1 }), priv({ assignment: 'NESTED', via: ['Admins du domaine'] }), priv({}), priv({ name: 'Domain Admins' })], '2026-12-18T10:00:00Z');
    expect(groups.map((g) => g.name)).toEqual(['Administrators', 'Domain Admins', 'DnsAdmins']);
    expect(groups[0].paths.map((p) => p.label)).toEqual(['Membre direct', 'Hérité par imbrication']);
    expect(groups[0].paths[1].chain).toEqual(['Ce compte', 'Admins du domaine', 'Administrators']);
  });
  it('says when a privilege was not seen again at the last collection', () => {
    const [g] = privilegeGroups([priv({ lastSeenAt: '2026-12-10T00:00:00Z' })], '2026-12-18T10:00:00Z');
    expect(g.paths[0].current).toBe(false);
    expect(privilegeGroups([priv({})], '2026-12-18T10:00:00Z')[0].paths[0].current).toBe(true);
  });
  it('names the scope', () => {
    expect(scopeLabel({ type: 'AD_GROUP', scope: 'corp.example' })).toBe('Domaine corp.example');
    expect(scopeLabel({ type: 'ENTRA_ROLE', scope: '/' })).toBe('Tout l’annuaire');
    expect(scopeLabel({ type: 'ENTRA_ROLE', scope: '/administrativeUnits/x' })).toBe('Une unité administrative');
  });
});

describe('findings and their evidence', () => {
  it('points at what the evidence names, and nothing else', () => {
    expect(evidenceRefs(finding({ evidence: { flag: 'PASSWD_NOTREQD' } }))).toEqual([{ kind: 'attribute', key: 'passwordNotRequired' }]);
    expect(evidenceRefs(finding({ evidence: { groups: [{ group: 'Administrators', via: ['Admins du domaine'] }] } }))).toEqual([{ kind: 'privilege', name: 'Administrators' }]);
    expect(evidenceRefs(finding({ evidence: { groups: ['Domain Admins'], protectedUsers: false, notDelegated: false } })).map(anchorOf)).toEqual(['attribut-notDelegated', 'attribut-protectedUsers', 'privilege-domain-admins']);
    expect(evidenceRefs(finding({ evidence: { groups: ['X'], passwordLastSetAt: null, passwordNeverExpires: false } })).map(anchorOf)).toEqual(['attribut-passwordLastSetAt', 'privilege-x']);
    expect(evidenceRefs(finding({ evidence: { passwordNeverExpires: true } })).map(anchorOf)).toEqual(['attribut-passwordNeverExpires']);
    expect(evidenceRefs(finding({ evidence: { lastLogonTimestamp: null, precision: 'APPROXIMATE' } }))).toEqual([{ kind: 'activity' }]);
    expect(evidenceRefs(finding({ evidence: { roles: ['Global Administrator'], isMfaRegistered: false } })).map((r) => r.kind)).toEqual(['privilege', 'mfa']);
    expect(evidenceRefs(finding({ evidence: { flag: 'SOMETHING_NEW' } }))).toEqual([]);
  });
  it('links back from evidence to open findings only', () => {
    const rows = [finding({ id: 'a', evidence: { flag: 'PASSWD_NOTREQD' } }), finding({ id: 'b', state: 'RESOLVED', evidence: { flag: 'PASSWD_NOTREQD' } })];
    expect(findingsOn(rows, { kind: 'attribute', key: 'passwordNotRequired' }).map((f) => f.id)).toEqual(['a']);
  });
  it('labels a link by the directory term', () => {
    const attrs = accountAttributes({ source: 'AD', signals: { passwordNotRequired: true } });
    expect(refLabel({ kind: 'attribute', key: 'passwordNotRequired' }, attrs)).toBe('PASSWD_NOTREQD');
    expect(refLabel({ kind: 'attribute', key: 'protectedUsers' }, attrs)).toBe('Protected Users');
    expect(refLabel({ kind: 'attribute', key: 'passwordLastSetAt' }, attrs)).toBe('pwdLastSet');
  });
  it('counts open findings by severity and splits states', () => {
    const rows = [finding({ id: '1', severity: 'MEDIUM' }), finding({ id: '2', severity: 'HIGH' }), finding({ id: '3', severity: 'HIGH', state: 'NOT_VERIFIABLE' }), finding({ id: '4', state: 'RESOLVED' })];
    expect(openTally(rows)).toEqual([{ severity: 'HIGH', count: 1 }, { severity: 'MEDIUM', count: 1 }]);
    expect(Object.values(splitFindings(rows)).map((l) => l.length)).toEqual([2, 1, 1]);
  });
});
