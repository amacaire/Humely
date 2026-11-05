import type { Identity, IdentityKind, MfaStatus } from './types';

/**
 * From Microsoft Graph's shapes to Sentinel's. Only what a control needs is read: no mail, no phone, no job title, no address.
 */
export const GRAPH_USER_FIELDS = ['id', 'displayName', 'userPrincipalName', 'userType', 'accountEnabled', 'createdDateTime', 'onPremisesSyncEnabled', 'onPremisesImmutableId', 'onPremisesSecurityIdentifier', 'onPremisesDomainName', 'onPremisesSamAccountName'];

export type RawGraphUser = {
  id?: string;
  displayName?: string | null;
  userPrincipalName?: string | null;
  userType?: string | null;
  accountEnabled?: boolean | null;
  createdDateTime?: string | null;
  onPremisesSyncEnabled?: boolean | null;
  onPremisesImmutableId?: string | null;
  onPremisesSecurityIdentifier?: string | null;
  onPremisesDomainName?: string | null;
  onPremisesSamAccountName?: string | null;
  signInActivity?: { lastSuccessfulSignInDateTime?: string | null; lastSignInDateTime?: string | null; lastNonInteractiveSignInDateTime?: string | null } | null;
};

export type RawRegistrationDetails = { id?: string; isMfaRegistered?: boolean | null; isMfaCapable?: boolean | null; methodsRegistered?: string[] | null; lastUpdatedDateTime?: string | null };

const date = (value?: string | null) => {
  if (!value) return null;
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

export type NormalisedCloudUser = Omit<Identity, 'id' | 'connectionId' | 'missingSince' | 'mfaStatus' | 'mfaCapable' | 'mfaMethods' | 'activityObservedAt' | 'signals' | 'serviceAccount' | 'lastActivityAt' | 'lastActivitySource'> & {
  /** undefined: signInActivity was not requested or not returned, which is not the same as "never signed in". */
  lastActivityAt: Date | null | undefined;
};

export function normaliseGraphUser(user: RawGraphUser): NormalisedCloudUser | null {
  if (!user.id) return null;
  const kind: IdentityKind = (user.userType ?? '').toLowerCase() === 'guest' ? 'GUEST' : 'USER';
  return {
    source: 'ENTRA',
    sourceObjectId: user.id,
    kind,
    displayName: user.displayName?.slice(0, 255) ?? null,
    principalName: user.userPrincipalName?.slice(0, 320) ?? null,
    accountName: user.onPremisesSamAccountName?.slice(0, 256) ?? null,
    enabled: typeof user.accountEnabled === 'boolean' ? user.accountEnabled : null,
    sid: user.onPremisesSecurityIdentifier ?? null,
    immutableId: user.onPremisesImmutableId ?? null,
    syncedFromOnPrem: typeof user.onPremisesSyncEnabled === 'boolean' ? user.onPremisesSyncEnabled : null,
    onPremDomain: user.onPremisesDomainName?.toLowerCase() ?? null,
    createdAtSource: date(user.createdDateTime),
    lastActivityAt: user.signInActivity === undefined ? undefined : latestActivity(user.signInActivity),
  };
}

/**
 * The most recent activity Microsoft reports. The successful sign-in is preferred, since a failed attempt is not use of the account; it has only existed since December 2023,
 * and the other two dates (which include failed attempts) fill in only when it is absent.
 */
export function latestActivity(activity: RawGraphUser['signInActivity']): Date | null {
  if (!activity) return null;
  const successful = date(activity.lastSuccessfulSignInDateTime);
  if (successful) return successful;
  const others = [date(activity.lastSignInDateTime), date(activity.lastNonInteractiveSignInDateTime)].filter((d): d is Date => d !== null);
  return others.length > 0 ? new Date(Math.max(...others.map((d) => d.getTime()))) : null;
}

export type MfaFacts = { status: MfaStatus; capable: boolean | null; methods: string[] | null; updatedAt: Date | null };

/**
 * Registration says that a method exists, not that it is required. A boolean Microsoft did not give stays unknown; the report also leaves out disabled accounts,
 * so a person missing from it is UNKNOWN, never NOT_REGISTERED.
 */
export function mfaFacts(details: RawRegistrationDetails | undefined): MfaFacts {
  if (!details || typeof details.isMfaRegistered !== 'boolean') return { status: 'UNKNOWN', capable: null, methods: null, updatedAt: null };
  return {
    status: details.isMfaRegistered ? 'REGISTERED' : 'NOT_REGISTERED',
    capable: typeof details.isMfaCapable === 'boolean' ? details.isMfaCapable : null,
    methods: Array.isArray(details.methodsRegistered) ? details.methodsRegistered.slice(0, 30) : null,
    updatedAt: date(details.lastUpdatedDateTime),
  };
}

/** Methods that do not rely on something a phishing page can relay. Microsoft's own list of method names; anything else is treated as not phishing-resistant. */
const PHISHING_RESISTANT = new Set(['fido2SecurityKey', 'windowsHelloForBusiness', 'passKeyDeviceBound', 'passKeyDeviceBoundAuthenticator', 'passKeyDeviceBoundWindowsHello', 'x509CertificateMultiFactor']);
export function hasPhishingResistantMethod(methods: string[] | null): boolean | null {
  if (methods === null) return null;
  return methods.some((method) => PHISHING_RESISTANT.has(method));
}

/** Built-in directory roles by template id (stable across tenants). Tier 0 holds control of the tenant, directly or in one step; tier 1 is wide but bounded. */
export const SENSITIVE_ROLES: Record<string, { name: string; tier: 0 | 1 }> = {
  '62e90394-69f5-4237-9190-012177145e10': { name: 'Global Administrator', tier: 0 },
  'e8611ab8-c189-46e8-94e1-60213ab1f814': { name: 'Privileged Role Administrator', tier: 0 },
  '7be44c8a-adaf-4e2a-84d6-ab2649e08a13': { name: 'Privileged Authentication Administrator', tier: 0 },
  'b1be1c3e-b65d-4f19-8427-f6fa0d97feb9': { name: 'Conditional Access Administrator', tier: 0 },
  '194ae4cb-b126-40b2-bd5b-6091b380977d': { name: 'Security Administrator', tier: 0 },
  '8ac3fc64-6eca-42ea-9e69-59f4c7b60eb2': { name: 'Hybrid Identity Administrator', tier: 0 },
  '9b895d92-2cd3-44c7-9d02-a6ac2d5ea5c3': { name: 'Application Administrator', tier: 1 },
  '158c047a-c907-4556-b7ef-446551a6b5f7': { name: 'Cloud Application Administrator', tier: 1 },
  'fe930be7-5e62-47db-91af-98c3a49a38b1': { name: 'User Administrator', tier: 1 },
  'c4e39bd9-1100-46d3-8c65-fb160da0071f': { name: 'Authentication Administrator', tier: 1 },
  '29232cdf-9323-42fd-ade2-1d097af3e4de': { name: 'Exchange Administrator', tier: 1 },
  'f28a1f50-f6e7-4571-818b-6a12f2af6b6c': { name: 'SharePoint Administrator', tier: 1 },
  '729827e3-9c14-49f7-bb1b-9608f156bbb8': { name: 'Helpdesk Administrator', tier: 1 },
  'b0f54661-2d74-4c50-afa3-1ec803f12efe': { name: 'Billing Administrator', tier: 1 },
  '3a2c62db-5318-420d-8d74-23affee5d9d5': { name: 'Intune Administrator', tier: 1 },
};
export const GLOBAL_ADMINISTRATOR_ROLE = '62e90394-69f5-4237-9190-012177145e10';

/** Application permissions the Sentinel app registration declares. All read-only: `.default` can only obtain these. */
export const REQUIRED_GRAPH_PERMISSIONS: Array<{ permission: string; acceptedAlso?: string[]; purpose: string; datasets: string[] }> = [
  { permission: 'User.Read.All', acceptedAlso: ['Directory.Read.All'], purpose: 'Inventaire des comptes : identifiant, nom, état, invité, attributs de synchronisation.', datasets: ['users'] },
  { permission: 'AuditLog.Read.All', purpose: 'Méthodes MFA enregistrées (rapport userRegistrationDetails) et date de dernière connexion (signInActivity).', datasets: ['mfaRegistration', 'signIn'] },
  { permission: 'RoleManagement.Read.Directory', acceptedAlso: ['RoleManagement.Read.All', 'Directory.Read.All'], purpose: 'Rôles d’annuaire attribués, permanents, activés et éligibles.', datasets: ['roles', 'roleSchedules'] },
  { permission: 'Policy.Read.All', purpose: 'Politiques d’accès conditionnel et paramètres de sécurité par défaut.', datasets: ['caPolicies', 'securityDefaults'] },
  { permission: 'GroupMember.ReadBasic.All', acceptedAlso: ['GroupMember.Read.All', 'Group.Read.All', 'Directory.Read.All'], purpose: 'Membres des groupes cités par une politique ou portant un rôle.', datasets: ['caGroups'] },
  { permission: 'Organization.Read.All', acceptedAlso: ['Directory.Read.All'], purpose: 'Nom de l’annuaire, pour identifier ce qui est connecté.', datasets: [] },
];

/** The permissions the token really carries, against what the collection needs. */
export function missingPermissions(granted: string[]): string[] {
  const have = new Set(granted);
  return REQUIRED_GRAPH_PERMISSIONS.filter((p) => !have.has(p.permission) && !(p.acceptedAlso ?? []).some((other) => have.has(other))).map((p) => p.permission);
}

/** A permission that would let Humely change something must never be in the token: the connection is refused rather than used. */
export function writePermissions(granted: string[]): string[] {
  return granted.filter((p) => /\.ReadWrite\b|\.Write\b|\.Manage\b|\.Send\b/i.test(p));
}

/** The roles claim of the app-only token. Read to report what was really granted, on a token Microsoft just gave us over TLS; it authorises nothing here. */
export function rolesFromToken(token: string): string[] {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8')) as { roles?: unknown };
    return Array.isArray(payload.roles) ? payload.roles.filter((r): r is string => typeof r === 'string') : [];
  } catch {
    return [];
  }
}
