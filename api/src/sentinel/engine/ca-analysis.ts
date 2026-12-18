import type { CaPolicySummary, EntraPosture } from './types';

/**
 * Reads Conditional Access for what it does and does not establish. A policy is a configuration: "targeted" says the person falls within its assignment, never
 * that each of their sign-ins is challenged. The vocabulary therefore stops at TARGETED; nothing in here can produce "protected".
 */

type RawCondition = { includeUsers?: string[]; excludeUsers?: string[]; includeGroups?: string[]; excludeGroups?: string[]; includeRoles?: string[]; excludeRoles?: string[]; includeGuestsOrExternalUsers?: unknown; excludeGuestsOrExternalUsers?: unknown };
export type RawCaPolicy = {
  id?: string;
  displayName?: string | null;
  state?: string;
  conditions?: {
    users?: RawCondition | null;
    applications?: { includeApplications?: string[]; excludeApplications?: string[]; [other: string]: unknown } | null;
    locations?: unknown;
    platforms?: unknown;
    devices?: unknown;
    clientApplications?: unknown;
    userRiskLevels?: string[];
    signInRiskLevels?: string[];
    clientAppTypes?: string[];
    /** Conditions Microsoft adds over time (insiderRiskLevels, authenticationFlows, servicePrincipalRiskLevels…): any of them narrows the policy. */
    [other: string]: unknown;
  } | null;
  grantControls?: { operator?: string; builtInControls?: string[]; authenticationStrength?: unknown } | null;
};

/** `mfa` or an authentication strength only counts when it is required: "mfa OR compliantDevice" lets a compliant device through without MFA. */
function requiresMfa(policy: RawCaPolicy): boolean {
  const controls = policy.grantControls;
  if (!controls) return false;
  const builtIn = controls.builtInControls ?? [];
  const asksMfa = builtIn.includes('mfa') || Boolean(controls.authenticationStrength);
  if (!asksMfa) return false;
  const alternatives = builtIn.filter((c) => c !== 'mfa').length;
  return (controls.operator ?? 'OR').toUpperCase() === 'AND' || alternatives === 0;
}

/** A condition value that says something: not null, not an empty list, not an object whose every field is empty. */
function present(value: unknown): boolean {
  if (value === null || value === undefined || value === '') return false;
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === 'object') return Object.values(value as Record<string, unknown>).some(present);
  return true;
}

export function summarisePolicy(policy: RawCaPolicy): CaPolicySummary {
  const users = policy.conditions?.users ?? {};
  const apps = policy.conditions?.applications ?? {};
  const c = policy.conditions ?? {};
  const clientTypes = c.clientAppTypes ?? [];
  // FUN-09: any condition other than users, applications and "all client apps" narrows when the policy applies. An allow-list of what is understood, rather
  // than a list of what is not: a condition Microsoft adds tomorrow (as insiderRiskLevels or authenticationFlows were) makes the policy conditional, never
  // silently universal.
  const UNDERSTOOD = new Set(['users', 'applications', 'clientAppTypes']);
  const narrowing = Object.entries(c).some(([key, value]) => !UNDERSTOOD.has(key) && present(value));
  // Within the applications too: a filter, user actions or authentication contexts restrict an "All applications" policy.
  const appNarrowing = Object.entries(apps).some(([key, value]) => key !== 'includeApplications' && key !== 'excludeApplications' && present(value));
  const conditional = narrowing || appNarrowing || (clientTypes.length > 0 && !clientTypes.includes('all'));
  return {
    id: policy.id ?? '',
    name: (policy.displayName ?? '').slice(0, 200),
    state: policy.state ?? 'unknown',
    requiresMfa: requiresMfa(policy),
    allApps: (apps.includeApplications ?? []).includes('All') && (apps.excludeApplications ?? []).length === 0,
    conditional,
    includeUsers: users.includeUsers ?? [],
    excludeUsers: users.excludeUsers ?? [],
    includeGroups: users.includeGroups ?? [],
    excludeGroups: users.excludeGroups ?? [],
    includeRoles: users.includeRoles ?? [],
    excludeRoles: users.excludeRoles ?? [],
    targetsExternalUsers: Boolean(users.includeGuestsOrExternalUsers || users.excludeGuestsOrExternalUsers),
  };
}

/** Every group a policy names: their members must be read to say anything about those policies. */
export function groupsNamedByPolicies(policies: CaPolicySummary[]): string[] {
  return [...new Set(policies.filter((p) => p.state !== 'disabled').flatMap((p) => [...p.includeGroups, ...p.excludeGroups]))];
}

export type PolicyPosture = 'SECURITY_DEFAULTS' | 'ALL_USERS_ALL_APPS' | 'PARTIAL' | 'REPORT_ONLY' | 'DISABLED_ONLY' | 'NONE' | 'NOT_VERIFIABLE';

/** The strongest statement the configuration supports for the tenant as a whole. Requires policies and security defaults to have been read. */
export function tenantPolicyPosture(posture: EntraPosture): PolicyPosture {
  const policies = posture.policies;
  if (posture.securityDefaultsEnabled === true) return 'SECURITY_DEFAULTS';
  if (!policies || posture.securityDefaultsEnabled === undefined || posture.securityDefaultsEnabled === null) return 'NOT_VERIFIABLE';
  const mfa = policies.filter((p) => p.requiresMfa);
  const enforced = mfa.filter((p) => p.state === 'enabled');
  if (enforced.some((p) => p.includeUsers.includes('All') && p.allApps && !p.conditional)) return 'ALL_USERS_ALL_APPS';
  if (enforced.length > 0) return 'PARTIAL';
  if (mfa.some((p) => p.state === 'enabledForReportingButNotEnforced')) return 'REPORT_ONLY';
  if (mfa.length > 0) return 'DISABLED_ONLY';
  return 'NONE';
}

export type PersonCoverage = {
  /** TARGETED: at least one enforced policy requiring MFA includes them, without an exclusion. Says nothing of the applications left out or the conditions. */
  state: 'TARGETED' | 'EXCLUDED' | 'NOT_TARGETED' | 'UNDETERMINED';
  excludedBy: string[];
  /** The targeting policy leaves some applications or situations out. */
  limited: boolean;
};

/** Is this person within the enforced MFA policies, as far as the configuration can tell? Unreadable group → UNDETERMINED, never a conclusion. */
export function personPolicyCoverage(userId: string, roleTemplateIds: string[], posture: EntraPosture, isGuest = false): PersonCoverage {
  const policies = (posture.policies ?? []).filter((p) => p.state === 'enabled' && p.requiresMfa);
  const groupMembers = posture.groupMembers ?? {};
  let undetermined = false;
  const member = (groups: string[]) => {
    let found = false;
    for (const group of groups) {
      const members = groupMembers[group];
      if (!members) undetermined = true;
      else if (members.includes(userId)) found = true;
    }
    return found;
  };

  const excludedBy: string[] = [];
  let targeted = false;
  let limited = false;
  for (const policy of policies) {
    const included = policy.includeUsers.includes('All') || policy.includeUsers.includes(userId)
      || policy.includeRoles.some((role) => roleTemplateIds.includes(role)) || member(policy.includeGroups);
    if (isGuest && policy.targetsExternalUsers) undetermined = true;
    if (!included) continue;
    const excluded = policy.excludeUsers.includes(userId) || policy.excludeRoles.some((role) => roleTemplateIds.includes(role)) || member(policy.excludeGroups);
    if (excluded) {
      excludedBy.push(policy.name);
      continue;
    }
    targeted = true;
    if (!policy.allApps || policy.conditional) limited = true;
  }
  if (targeted) return { state: 'TARGETED', excludedBy, limited };
  if (undetermined) return { state: 'UNDETERMINED', excludedBy, limited: false };
  if (excludedBy.length > 0) return { state: 'EXCLUDED', excludedBy, limited: false };
  return { state: 'NOT_TARGETED', excludedBy, limited: false };
}
