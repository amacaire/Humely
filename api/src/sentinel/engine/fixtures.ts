import type { AnalysisInput, ConnectionState, Coverage, DatasetKey, DatasetStatus, Identity, Privilege } from './types';

/** Synthetic data for the engine's tests. Nothing here comes from a real directory. */
export const NOW = new Date('2026-06-15T12:00:00Z');
export const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
export const GA = '62e90394-69f5-4237-9190-012177145e10';
export const USER_ADMIN = 'fe930be7-5e62-47db-91af-98c3a49a38b1';

export function coverage(keys: DatasetKey[], status: DatasetStatus = 'COMPLETE', collectedAt = NOW): Coverage {
  return Object.fromEntries(keys.map((key) => [key, { status, count: 1, collectedAt: collectedAt.toISOString(), errorCode: null }]));
}
export const ALL_ENTRA: DatasetKey[] = ['users', 'mfaRegistration', 'signIn', 'roles', 'roleSchedules', 'caPolicies', 'securityDefaults', 'caGroups'];
export const ALL_AD: DatasetKey[] = ['adUsers', 'adGroups'];

export function entraConnection(over: Partial<ConnectionState> = {}): ConnectionState {
  return { id: 'conn-entra', kind: 'ENTRA', label: 'Contoso', status: 'ACTIVE', coverage: coverage(ALL_ENTRA), posture: { securityDefaultsEnabled: false, policies: [], groupMembers: {} }, domainName: null, lastSuccessAt: NOW, baselineAt: daysAgo(30), ...over };
}
export function adConnection(over: Partial<ConnectionState> = {}): ConnectionState {
  return { id: 'conn-ad', kind: 'AD', label: 'corp.example', status: 'ACTIVE', coverage: coverage(ALL_AD), posture: {}, domainName: 'corp.example', lastSuccessAt: NOW, baselineAt: daysAgo(30), ...over };
}

let counter = 0;
export function cloudUser(over: Partial<Identity> = {}): Identity {
  counter += 1;
  return { id: `cloud-${counter}`, connectionId: 'conn-entra', source: 'ENTRA', sourceObjectId: `obj-${counter}`, kind: 'USER', displayName: `Cloud ${counter}`, principalName: `cloud${counter}@corp.example`, accountName: null, enabled: true, sid: null, immutableId: null, syncedFromOnPrem: false, onPremDomain: null, createdAtSource: daysAgo(400), lastActivityAt: daysAgo(1), lastActivitySource: 'ENTRA_SIGN_IN', activityObservedAt: NOW, mfaStatus: 'REGISTERED', mfaCapable: true, mfaMethods: ['microsoftAuthenticatorPush'], signals: {}, serviceAccount: 'NONE', missingSince: null, ...over };
}
export function adUser(over: Partial<Identity> = {}): Identity {
  counter += 1;
  return { id: `ad-${counter}`, connectionId: 'conn-ad', source: 'AD', sourceObjectId: `00000000-0000-4000-8000-${String(counter).padStart(12, '0')}`, kind: 'USER', displayName: `Local ${counter}`, principalName: `local${counter}@corp.example`, accountName: `local${counter}`, enabled: true, sid: `S-1-5-21-1-2-3-${1000 + counter}`, immutableId: null, syncedFromOnPrem: null, onPremDomain: 'corp.example', createdAtSource: daysAgo(400), lastActivityAt: daysAgo(1), lastActivitySource: 'AD_LAST_LOGON_TIMESTAMP', activityObservedAt: NOW, mfaStatus: 'NOT_VERIFIABLE', mfaCapable: null, mfaMethods: null, signals: {}, serviceAccount: 'NONE', missingSince: null, ...over };
}
export function role(identity: Identity, over: Partial<Privilege> = {}): Privilege {
  return { connectionId: identity.connectionId, identityId: identity.id, privilegeType: 'ENTRA_ROLE', privilegeKey: GA, name: 'Global Administrator', tier: 0, assignment: 'PERMANENT', via: [], firstSeenAt: daysAgo(100), ...over };
}
export function adGroup(identity: Identity, over: Partial<Privilege> = {}): Privilege {
  return { connectionId: identity.connectionId, identityId: identity.id, privilegeType: 'AD_GROUP', privilegeKey: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, assignment: 'DIRECT', via: [], firstSeenAt: daysAgo(100), ...over };
}
export function input(over: Partial<AnalysisInput> & { uncorrelatedCloud?: string[] } = {}): AnalysisInput & { uncorrelatedCloud?: string[] } {
  return { now: NOW, thresholds: { inactivityDays: 90, staleAfterHours: 72 }, connections: [entraConnection()], identities: [], privileges: [], correlations: [], ...over };
}
