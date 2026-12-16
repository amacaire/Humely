import { MicrosoftIntegrationError } from '../../integrations/microsoft/microsoft-errors';
import { groupsNamedByPolicies, summarisePolicy } from '../engine/ca-analysis';
import { mfaFacts, normaliseGraphUser, SENSITIVE_ROLES, type MfaFacts, type NormalisedCloudUser } from '../engine/entra-normalize';
import type { Coverage, DatasetKey, DatasetStatus, EntraPosture, Privilege } from '../engine/types';
import { GraphLicenseError, type EntraGraphClient, type RawRoleAssignment, type RawRoleScheduleInstance } from './entra-graph.client';

/** Beyond this many groups or members, the rest is reported as unread rather than slowing the collection: the rule then says "undetermined". */
const MAX_POLICY_GROUPS = 50;
const MAX_GROUP_MEMBERS = 10_000;

export type CollectedPrivilege = Omit<Privilege, 'connectionId' | 'identityId' | 'firstSeenAt'> & { principalObjectId: string; scope: string | null };
export type ServicePrincipalPrincipal = { objectId: string; displayName: string | null };

export type EntraSnapshot = {
  users: NormalisedCloudUser[];
  mfa: Map<string, MfaFacts>;
  privileges: CollectedPrivilege[];
  servicePrincipals: ServicePrincipalPrincipal[];
  posture: EntraPosture;
  coverage: Coverage;
  /** A failure on the whole connection (token, consent): nothing else was tried. */
  fatalErrorCode: string | null;
};

const statusFrom = (error: unknown): { status: DatasetStatus; errorCode: string } => {
  if (error instanceof GraphLicenseError) return { status: 'LICENSE_REQUIRED', errorCode: 'LICENSE_REQUIRED' };
  if (error instanceof MicrosoftIntegrationError) {
    if (error.code === 'PERMISSION_DENIED' || error.code === 'CONSENT_REQUIRED') return { status: 'DENIED', errorCode: error.code };
    return { status: 'ERROR', errorCode: error.code };
  }
  return { status: 'ERROR', errorCode: 'COLLECTION_FAILED' };
};

/** A dataset that fails half-way keeps what it read, but only as PARTIAL: what it did not see proves nothing. */
async function drain<T>(pages: AsyncGenerator<T[]>, each: (item: T) => void): Promise<{ count: number; failure: { status: DatasetStatus; errorCode: string } | null }> {
  let count = 0;
  try {
    for await (const page of pages) {
      for (const item of page) {
        each(item);
        count += 1;
      }
    }
    return { count, failure: null };
  } catch (error) {
    return { count, failure: statusFrom(error) };
  }
}

/** Each dataset is collected on its own, so that a missing licence on one costs nothing to the others. */
export async function collectEntra(client: EntraGraphClient, tenantId: string, now: Date, onStage: (stage: string) => void = () => undefined): Promise<EntraSnapshot> {
  const coverage: Coverage = {};
  const collectedAt = now.toISOString();
  const record = (key: DatasetKey, result: { count: number; failure: { status: DatasetStatus; errorCode: string } | null }) => {
    const { failure, count } = result;
    const status: DatasetStatus = !failure ? 'COMPLETE' : count > 0 && failure.status === 'ERROR' ? 'PARTIAL' : failure.status;
    coverage[key] = { status, count, errorCode: failure?.errorCode ?? null, collectedAt };
    return status;
  };
  const snapshot: EntraSnapshot = { users: [], mfa: new Map(), privileges: [], servicePrincipals: [], posture: {}, coverage, fatalErrorCode: null };

  // No token, nothing to try: the consent is gone or Microsoft is down, and every control must say so.
  try {
    await client.grantedPermissions(tenantId);
  } catch (error) {
    const failure = statusFrom(error);
    snapshot.fatalErrorCode = failure.errorCode;
    for (const key of ['users', 'mfaRegistration', 'signIn', 'roles', 'roleSchedules', 'caPolicies', 'securityDefaults', 'caGroups'] as DatasetKey[]) coverage[key] = { status: failure.status, count: 0, errorCode: failure.errorCode, collectedAt };
    return snapshot;
  }

  onStage('USERS');
  const users = new Map<string, NormalisedCloudUser>();
  const addUser = (raw: Parameters<typeof normaliseGraphUser>[0]) => {
    const user = normaliseGraphUser(raw);
    if (user) users.set(user.sourceObjectId, user);
  };
  const withSignIn = await drain(client.usersPages(tenantId, true), addUser);
  if (withSignIn.failure && (withSignIn.failure.status === 'DENIED' || withSignIn.failure.status === 'LICENSE_REQUIRED')) {
    // signInActivity has its own permission and licence: without them the inventory itself must still go through, and the sign-in dates are what is reported as missing.
    coverage.signIn = { status: withSignIn.failure.status, count: 0, errorCode: withSignIn.failure.errorCode, collectedAt };
    users.clear();
    record('users', await drain(client.usersPages(tenantId, false), addUser));
  } else {
    record('users', withSignIn);
    coverage.signIn = { ...coverage.users, status: coverage.users?.status ?? 'ERROR' };
  }
  snapshot.users = [...users.values()];

  onStage('MFA');
  record('mfaRegistration', await drain(client.registrationDetailsPages(tenantId), (details) => {
    if (details.id) snapshot.mfa.set(details.id, mfaFacts(details));
  }));

  onStage('ROLES');
  await collectRoles(client, tenantId, snapshot, coverage, collectedAt);

  onStage('POLICIES');
  const policies: EntraPosture['policies'] = [];
  const policyResult = await drain(client.conditionalAccessPages(tenantId), (policy) => policies.push(summarisePolicy(policy)));
  if (record('caPolicies', policyResult) === 'COMPLETE') snapshot.posture.policies = policies;
  try {
    snapshot.posture.securityDefaultsEnabled = await client.securityDefaultsEnabled(tenantId);
    coverage.securityDefaults = { status: snapshot.posture.securityDefaultsEnabled === null ? 'PARTIAL' : 'COMPLETE', count: 1, errorCode: null, collectedAt };
  } catch (error) {
    const failure = statusFrom(error);
    coverage.securityDefaults = { status: failure.status, count: 0, errorCode: failure.errorCode, collectedAt };
  }
  if (coverage.caPolicies?.status === 'COMPLETE') await readPolicyGroups(client, tenantId, policies, snapshot, coverage, collectedAt);
  else coverage.caGroups = { status: coverage.caPolicies?.status ?? 'NOT_COLLECTED', count: 0, errorCode: coverage.caPolicies?.errorCode ?? null, collectedAt };

  return snapshot;
}

async function readPolicyGroups(client: EntraGraphClient, tenantId: string, policies: NonNullable<EntraPosture['policies']>, snapshot: EntraSnapshot, coverage: Coverage, collectedAt: string) {
  const named = groupsNamedByPolicies(policies);
  const members: Record<string, string[]> = {};
  let failure: { status: DatasetStatus; errorCode: string } | null = null;
  for (const groupId of named.slice(0, MAX_POLICY_GROUPS)) {
    const ids: string[] = [];
    const result = await drain(client.groupMembersPages(tenantId, groupId), (member) => {
      if (member.id && (member['@odata.type'] ?? '').endsWith('.user') && ids.length < MAX_GROUP_MEMBERS) ids.push(member.id);
    });
    // An unreadable group is left out of the map: personPolicyCoverage then answers UNDETERMINED for it, which is the truth.
    if (result.failure) failure = result.failure;
    else if (result.count < MAX_GROUP_MEMBERS) members[groupId] = ids;
  }
  snapshot.posture.groupMembers = members;
  const readAll = Object.keys(members).length === named.length;
  coverage.caGroups = { status: readAll ? 'COMPLETE' : failure && Object.keys(members).length === 0 ? failure.status : 'PARTIAL', count: Object.keys(members).length, errorCode: failure?.errorCode ?? null, collectedAt };
}

async function collectRoles(client: EntraGraphClient, tenantId: string, snapshot: EntraSnapshot, coverage: Coverage, collectedAt: string) {
  // Role definitions are needed for names only; the built-in template ids are what is tracked (a custom role is deliberately not evaluated: its power is not known).
  const definitions = new Map<string, string>();
  await drain(client.roleDefinitionsPages(tenantId), (d) => {
    if (d.id && d.displayName) definitions.set(d.id, d.displayName);
  });

  const assignments: RawRoleAssignment[] = [];
  const assignmentResult = await drain(client.roleAssignmentsPages(tenantId), (a) => assignments.push(a));
  const schedule = new Map<string, RawRoleScheduleInstance>();
  const eligible: RawRoleScheduleInstance[] = [];
  const scheduleResult = await drain(client.roleAssignmentSchedulePages(tenantId), (i) => {
    if (i.principalId && i.roleDefinitionId) schedule.set(`${i.principalId}|${i.roleDefinitionId}`, i);
  });
  const eligibleResult = await drain(client.roleEligibilitySchedulePages(tenantId), (i) => eligible.push(i));
  const scheduleFailure = scheduleResult.failure ?? eligibleResult.failure;
  coverage.roleSchedules = { status: !scheduleFailure ? 'COMPLETE' : scheduleResult.count + eligibleResult.count > 0 && scheduleFailure.status === 'ERROR' ? 'PARTIAL' : scheduleFailure.status, count: scheduleResult.count + eligibleResult.count, errorCode: scheduleFailure?.errorCode ?? null, collectedAt };

  const privileges = new Map<string, CollectedPrivilege>();
  const add = (principalObjectId: string, roleId: string, assignment: CollectedPrivilege['assignment'], via: string[], scope: string | null) => {
    const role = SENSITIVE_ROLES[roleId];
    if (!role) return;
    // FUN-08: a role limited to an administrative unit or to one object is not a role over the tenant. It stays visible, bounded: never above tier 1.
    const scoped = scope !== null && scope !== '/';
    privileges.set(`${principalObjectId}|${roleId}|${assignment}`, { principalObjectId, privilegeType: 'ENTRA_ROLE', privilegeKey: roleId, name: `${definitions.get(roleId) ?? role.name}${scoped ? ' (portée limitée)' : ''}`, tier: scoped ? Math.max(role.tier, 1) : role.tier, assignment, via, scope });
  };
  const assignmentKind = (principalId: string, roleId: string): CollectedPrivilege['assignment'] => {
    if (coverage.roleSchedules?.status !== 'COMPLETE') return 'ACTIVE_UNKNOWN';
    const instance = schedule.get(`${principalId}|${roleId}`);
    if (!instance) return 'ACTIVE_UNKNOWN';
    if (instance.assignmentType === 'Activated') return 'ACTIVATED';
    return instance.endDateTime ? 'TIME_BOUND' : 'PERMANENT';
  };

  let groupFailure: { status: DatasetStatus; errorCode: string } | null = null;
  const expandGroup = async (groupId: string, groupName: string, roleId: string, assignment: CollectedPrivilege['assignment'], scope: string | null) => {
    const result = await drain(client.groupMembersPages(tenantId, groupId), (member) => {
      if (member.id && (member['@odata.type'] ?? '').endsWith('.user')) add(member.id, roleId, assignment, [groupName], scope);
    });
    if (result.failure) groupFailure = result.failure;
  };

  for (const assignment of assignments) {
    const { principalId, roleDefinitionId, principal } = assignment;
    if (!principalId || !roleDefinitionId || !SENSITIVE_ROLES[roleDefinitionId]) continue;
    const type = principal?.['@odata.type'] ?? '';
    const scope = assignment.directoryScopeId ?? null;
    const kind = assignmentKind(principalId, roleDefinitionId);
    if (type.endsWith('.group')) {
      await expandGroup(principalId, principal?.displayName ?? 'Groupe', roleDefinitionId, kind, scope);
    } else if (type.endsWith('.servicePrincipal')) {
      // A role held by an application: real, and distinct from a person's. It stays visible and is never assessed for MFA.
      snapshot.servicePrincipals.push({ objectId: principalId, displayName: principal?.displayName ?? null });
      add(principalId, roleDefinitionId, kind, [], scope);
    } else {
      add(principalId, roleDefinitionId, kind, [], scope);
    }
  }
  // PERF-04: one lookup per eligibility instead of a scan of every user.
  const userIds = new Set(snapshot.users.map((u) => u.sourceObjectId));
  for (const instance of eligible) {
    if (!instance.principalId || !instance.roleDefinitionId || !SENSITIVE_ROLES[instance.roleDefinitionId]) continue;
    // Eligibility granted to a group is expanded too; a principal that is not a user simply matches no member.
    if (instance.memberType === 'Group' || !userIds.has(instance.principalId)) await expandGroup(instance.principalId, 'Groupe éligible', instance.roleDefinitionId, 'ELIGIBLE', instance.directoryScopeId ?? null).catch(() => undefined);
    else add(instance.principalId, instance.roleDefinitionId, 'ELIGIBLE', [], instance.directoryScopeId ?? null);
  }
  snapshot.privileges = [...privileges.values()];

  const failure = assignmentResult.failure ?? groupFailure;
  coverage.roles = { status: !failure ? 'COMPLETE' : assignmentResult.count > 0 && failure.status === 'ERROR' ? 'PARTIAL' : assignmentResult.failure ? failure.status : 'PARTIAL', count: snapshot.privileges.length, errorCode: failure?.errorCode ?? null, collectedAt };
}
