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
