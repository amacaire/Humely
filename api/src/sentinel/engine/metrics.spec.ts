import { evaluate } from './evaluate';
import { adConnection, adGroup, adUser, ALL_ENTRA, cloudUser, coverage, entraConnection, input, role } from './fixtures';
import { computeMetrics } from './metrics';
import type { AnalysisInput } from './types';

const metricsOf = (i: AnalysisInput) => {
  const { controls, findings } = evaluate(i);
  return computeMetrics(i, controls, findings.map((f) => ({ ...f, state: 'OPEN' })));
};

describe('MFA coverage', () => {
  it('excludes unknown accounts from the denominator and says so', () => {
    const m = metricsOf(input({ identities: [cloudUser(), cloudUser(), cloudUser({ mfaStatus: 'NOT_REGISTERED' }), cloudUser({ mfaStatus: 'UNKNOWN' })] })).mfa;
    expect(m).toMatchObject({ population: 4, evaluable: 3, registered: 2, notRegistered: 1, unknown: 1, rateIsPartial: true });
    expect(m.rate).toBe(66.7);
  });
  it('gives no rate rather than a false one when nothing is evaluable', () => {
    const m = metricsOf(input({ identities: [cloudUser({ mfaStatus: 'UNKNOWN' })] })).mfa;
    expect(m.rate).toBeNull();
    expect(m.evaluable).toBe(0);
  });
  it('does not count values from an earlier run while the report is unreadable', () => {
    const i = input({ connections: [entraConnection({ coverage: { ...coverage(ALL_ENTRA), mfaRegistration: { status: 'DENIED' } } })], identities: [cloudUser()] });
    expect(metricsOf(i).mfa).toMatchObject({ rate: null, unknown: 1, registered: 0 });
  });
  it('leaves disabled accounts out, and counts local accounts as not verifiable, not as unprotected', () => {
    const m = metricsOf(input({ connections: [entraConnection(), adConnection()], identities: [cloudUser({ enabled: false }), adUser(), adUser()] })).mfa;
    expect(m.population).toBe(0);
    expect(m.localNotVerifiable).toBe(2);
  });
  it('states the policy posture per tenant, and refuses to state it on unread data', () => {
    const unreadable = entraConnection({ coverage: { ...coverage(ALL_ENTRA), caPolicies: { status: 'LICENSE_REQUIRED' } } });
    expect(metricsOf(input({ connections: [unreadable] })).mfa.policy[0].state).toBe('NOT_VERIFIABLE');
  });
});

describe('privileged accounts', () => {
  it('a person confirmed in both sources counts once', () => {
    const cloud = cloudUser();
    const local = adUser();
    const i = input({ connections: [entraConnection(), adConnection()], identities: [cloud, local, adUser()], privileges: [role(cloud), adGroup(local)], correlations: [{ cloudIdentityId: cloud.id, localIdentityId: local.id, status: 'CONFIRMED', method: 'SID', confidence: 95, evidence: {}, adminDecision: null }] });
    expect(metricsOf(i).privileged).toMatchObject({ identified: 1, cloud: 1, local: 1 });
  });
  it('an unconfirmed pair counts twice: nothing is merged on a guess', () => {
    const cloud = cloudUser();
    const local = adUser();
    const i = input({ connections: [entraConnection(), adConnection()], identities: [cloud, local], privileges: [role(cloud), adGroup(local)], correlations: [{ cloudIdentityId: cloud.id, localIdentityId: local.id, status: 'PROBABLE', method: 'SAME_UPN_SYNCED', confidence: 70, evidence: {}, adminDecision: null }] });
    expect(metricsOf(i).privileged.identified).toBe(2);
  });
  it('counts those at risk, and those that cannot be evaluated', () => {
    const risky = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    const unknown = cloudUser({ mfaStatus: 'UNKNOWN', mfaMethods: null });
    const local = adUser();
    const i = input({ connections: [entraConnection(), adConnection()], identities: [risky, unknown, local], privileges: [role(risky), role(unknown), adGroup(local)] });
    expect(metricsOf(i).privileged).toMatchObject({ identified: 3, evaluable: 1, insufficientlyVerifiable: 2 });
    expect(metricsOf(i).privileged.atRisk).toBeGreaterThanOrEqual(1);
  });
});

describe('the general posture', () => {
  it('never says everything is fine', () => {
    const level = metricsOf(input({ connections: [entraConnection({ posture: { securityDefaultsEnabled: true, policies: [] } })], identities: [cloudUser({ mfaMethods: ['fido2SecurityKey'] })] })).posture;
    expect(level).toBe('NO_MAJOR_RISK_DETECTED');
  });
  it('an Active Directory never reads "no major risk": only its accounts and groups are checked (FUN-02)', () => {
    // A domain whose collected accounts raise nothing: krbtgt untouched for years, a Domain Admin with an old password, are outside what is checked.
    const i = input({ connections: [adConnection()], identities: [adUser({ signals: { passwordLastSetAt: '2017-01-01T00:00:00.000Z' } })] });
    const m = metricsOf(i);
    expect(m.findings.open.HIGH + m.findings.open.CRITICAL).toBe(0);
    expect(m.posture).toBe('INCOMPLETE');
    expect(m.scopeLimits).toEqual(['AD_PARTIAL_SCOPE']);
    expect(metricsOf(input({ connections: [entraConnection({ posture: { securityDefaultsEnabled: true, policies: [] } })], identities: [cloudUser({ mfaMethods: ['fido2SecurityKey'] })] })).scopeLimits).toEqual([]);
  });
  it('a failed collection cannot read as a good posture', () => {
    const i = input({ connections: [entraConnection({ coverage: coverage(ALL_ENTRA, 'ERROR') })], identities: [cloudUser()] });
    expect(metricsOf(i).posture).not.toBe('NO_MAJOR_RISK_DETECTED');
  });
  it('no connection, no data', () => {
    expect(metricsOf(input({ connections: [] })).posture).toBe('NOT_CONNECTED');
    expect(metricsOf(input({ connections: [entraConnection({ coverage: {}, lastSuccessAt: null })] })).posture).toBe('NO_DATA');
  });
  it('criticals come first', () => {
    const admin = cloudUser({ mfaStatus: 'NOT_REGISTERED' });
    expect(metricsOf(input({ identities: [admin], privileges: [role(admin)] })).posture).toBe('ACTION_REQUIRED');
  });
  it('duplicates are not counted twice', () => {
    const i = input({ identities: [cloudUser()] });
    const { controls } = evaluate(i);
    const m = computeMetrics(i, controls, [{ severity: 'HIGH', identityId: null, ruleId: 'X', duplicateOfFingerprint: null }, { severity: 'HIGH', identityId: null, ruleId: 'X', duplicateOfFingerprint: 'other' }]);
    expect(m.findings.open.HIGH).toBe(1);
  });
});

describe('documented exceptions (P2-9)', () => {
  it('an excepted finding is listed apart, and no longer drives the counts nor the posture', () => {
    const i = input({ connections: [entraConnection({ posture: { securityDefaultsEnabled: true, policies: [] } })], identities: [cloudUser({ mfaMethods: ['fido2SecurityKey'] })] });
    const critical = { severity: 'CRITICAL' as const, identityId: null, ruleId: 'ENTRA_PRIV_NO_MFA', duplicateOfFingerprint: null, state: 'OPEN' };
    const counted = computeMetrics(i, evaluate(i).controls, [critical]);
    expect([counted.findings.open.CRITICAL, counted.findings.excepted, counted.posture]).toEqual([1, 0, 'ACTION_REQUIRED']);
    const excepted = computeMetrics(i, evaluate(i).controls, [{ ...critical, excepted: true }]);
    expect([excepted.findings.open.CRITICAL, excepted.findings.excepted, excepted.posture]).toEqual([0, 1, 'NO_MAJOR_RISK_DETECTED']);
  });
});
