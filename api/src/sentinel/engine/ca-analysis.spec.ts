import { personPolicyCoverage, summarisePolicy, tenantPolicyPosture } from './ca-analysis';
import type { CaPolicySummary } from './types';

const raw = (over = {}) => ({ id: 'p', displayName: 'P', state: 'enabled', conditions: { users: { includeUsers: ['All'] }, applications: { includeApplications: ['All'] }, clientAppTypes: ['all'] }, grantControls: { operator: 'OR', builtInControls: ['mfa'] }, ...over });
const policy = (over: Partial<CaPolicySummary> = {}): CaPolicySummary => ({ ...summarisePolicy(raw()), ...over });

describe('summarisePolicy', () => {
  it('sees MFA as a grant control or an authentication strength', () => {
    expect(summarisePolicy(raw()).requiresMfa).toBe(true);
    expect(summarisePolicy(raw({ grantControls: { operator: 'AND', builtInControls: [], authenticationStrength: { id: 'x' } } })).requiresMfa).toBe(true);
  });
  it('an OR with an alternative does not require MFA; an AND does', () => {
    expect(summarisePolicy(raw({ grantControls: { operator: 'OR', builtInControls: ['mfa', 'compliantDevice'] } })).requiresMfa).toBe(false);
    expect(summarisePolicy(raw({ grantControls: { operator: 'AND', builtInControls: ['mfa', 'compliantDevice'] } })).requiresMfa).toBe(true);
  });
  it('a policy without MFA control does not count', () => {
    expect(summarisePolicy(raw({ grantControls: { operator: 'AND', builtInControls: ['passwordChange'] } })).requiresMfa).toBe(false);
    expect(summarisePolicy(raw({ grantControls: null })).requiresMfa).toBe(false);
  });
  it('notes conditions and excluded applications', () => {
    expect(summarisePolicy(raw({ conditions: { users: {}, applications: { includeApplications: ['All'] }, locations: { includeLocations: ['x'] } } })).conditional).toBe(true);
    expect(summarisePolicy(raw({ conditions: { users: {}, applications: { includeApplications: ['All'], excludeApplications: ['app'] } } })).allApps).toBe(false);
    expect(summarisePolicy(raw()).conditional).toBe(false);
  });
});

describe('conditions the engine does not model (FUN-09)', () => {
  const allUsersAllApps = (conditions: Record<string, unknown>, applications: Record<string, unknown> = {}) => summarisePolicy({ id: 'p', displayName: 'MFA', state: 'enabled', conditions: { users: { includeUsers: ['All'] }, applications: { includeApplications: ['All'], ...applications }, ...conditions }, grantControls: { operator: 'OR', builtInControls: ['mfa'] } });
  it.each([
    ['insider risk', { insiderRiskLevels: 'elevated' }],
    ['authentication flows', { authenticationFlows: { transferMethods: 'deviceCodeFlow' } }],
    ['service principal risk', { servicePrincipalRiskLevels: ['high'] }],
    ['a condition Microsoft has not invented yet', { somethingNew: { mode: 'on' } }],
  ])('%s narrows the policy: it is never read as all users, all apps', (_label, conditions) => {
    const policy = allUsersAllApps(conditions);
    expect(policy.conditional).toBe(true);
    expect(tenantPolicyPosture({ securityDefaultsEnabled: false, policies: [policy] })).toBe('PARTIAL');
  });
  it('an application filter or user actions narrow an "All applications" policy', () => {
    expect(allUsersAllApps({}, { applicationFilter: { mode: 'include', rule: 'x' } }).conditional).toBe(true);
    expect(allUsersAllApps({}, { includeUserActions: ['urn:user:registersecurityinfo'] }).conditional).toBe(true);
  });
  it('empty values, as Graph returns them for an unconditional policy, narrow nothing', () => {
    const policy = allUsersAllApps({ locations: null, platforms: null, devices: { deviceFilter: null }, userRiskLevels: [], signInRiskLevels: [], servicePrincipalRiskLevels: [], insiderRiskLevels: null, authenticationFlows: null, clientApplications: null, clientAppTypes: ['all'] }, { includeUserActions: [], includeAuthenticationContextClassReferences: [], applicationFilter: null });
    expect(policy.conditional).toBe(false);
    expect(tenantPolicyPosture({ securityDefaultsEnabled: false, policies: [policy] })).toBe('ALL_USERS_ALL_APPS');
  });
});

describe('tenantPolicyPosture', () => {
  it('cannot conclude without reading both sources', () => {
    expect(tenantPolicyPosture({})).toBe('NOT_VERIFIABLE');
    expect(tenantPolicyPosture({ policies: [], securityDefaultsEnabled: null })).toBe('NOT_VERIFIABLE');
    expect(tenantPolicyPosture({ securityDefaultsEnabled: false })).toBe('NOT_VERIFIABLE');
  });
  it('recognises security defaults', () => {
    expect(tenantPolicyPosture({ securityDefaultsEnabled: true })).toBe('SECURITY_DEFAULTS');
  });
});

describe('personPolicyCoverage', () => {
  const posture = (policies: CaPolicySummary[], groupMembers = {}) => ({ securityDefaultsEnabled: false, policies, groupMembers });
  it('only ever says TARGETED, and flags limits', () => {
    expect(personPolicyCoverage('u', [], posture([policy()])).state).toBe('TARGETED');
    expect(personPolicyCoverage('u', [], posture([policy({ allApps: false })])).limited).toBe(true);
    expect(personPolicyCoverage('u', [], posture([policy({ conditional: true })])).limited).toBe(true);
  });
  it('a report-only or disabled policy does not target anyone', () => {
    expect(personPolicyCoverage('u', [], posture([policy({ state: 'enabledForReportingButNotEnforced' })])).state).toBe('NOT_TARGETED');
    expect(personPolicyCoverage('u', [], posture([policy({ state: 'disabled' })])).state).toBe('NOT_TARGETED');
  });
  it('exclusion wins over inclusion within a policy, but another policy can still target', () => {
    expect(personPolicyCoverage('u', [], posture([policy({ excludeUsers: ['u'], name: 'A' })]))).toMatchObject({ state: 'EXCLUDED', excludedBy: ['A'] });
    expect(personPolicyCoverage('u', [], posture([policy({ excludeUsers: ['u'], name: 'A' }), policy({ includeUsers: ['u'] })])).state).toBe('TARGETED');
  });
  it('resolves roles and groups, and an unreadable group is undetermined', () => {
    expect(personPolicyCoverage('u', ['r'], posture([policy({ includeUsers: [], includeRoles: ['r'] })])).state).toBe('TARGETED');
    expect(personPolicyCoverage('u', [], posture([policy({ includeUsers: [], includeGroups: ['g'] })], { g: ['u'] })).state).toBe('TARGETED');
    expect(personPolicyCoverage('u', [], posture([policy({ includeUsers: [], includeGroups: ['g'] })], { g: [] })).state).toBe('NOT_TARGETED');
    expect(personPolicyCoverage('u', [], posture([policy({ includeUsers: [], includeGroups: ['g'] })])).state).toBe('UNDETERMINED');
  });
  it('a policy with guest-specific conditions leaves a guest undetermined', () => {
    expect(personPolicyCoverage('u', [], posture([policy({ includeUsers: [], targetsExternalUsers: true })]), true).state).toBe('UNDETERMINED');
  });
});
