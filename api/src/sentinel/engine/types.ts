/** Shared vocabulary of Sentinel's pure engine. Nothing here touches a database, a network or a clock: `now` is always passed in. */

export type Source = 'ENTRA' | 'AD';
export type ConnectionKind = Source;

export type DatasetKey =
  | 'users' | 'mfaRegistration' | 'signIn' | 'roles' | 'roleSchedules' | 'caPolicies' | 'securityDefaults' | 'caGroups'
  | 'adUsers' | 'adGroups';

/**
 * What one collection really got for one dataset. Only COMPLETE allows concluding that something is absent. DENIED and LICENSE_REQUIRED are lasting
 * limits (nothing can be concluded until they change); ERROR is an accident; PARTIAL allows reporting what was seen, never what was not.
 */
export type DatasetStatus = 'COMPLETE' | 'PARTIAL' | 'DENIED' | 'LICENSE_REQUIRED' | 'ERROR' | 'NOT_COLLECTED';

export type DatasetCoverage = { status: DatasetStatus; count?: number; errorCode?: string | null; collectedAt?: string | null; lastCompleteAt?: string | null };
export type Coverage = Partial<Record<DatasetKey, DatasetCoverage>>;

export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO';
export type ControlStatus = 'RISK' | 'PASS' | 'NOT_VERIFIABLE' | 'INSUFFICIENT_DATA' | 'NOT_RUN' | 'STALE' | 'COLLECTION_ERROR';
export type FindingState = 'OPEN' | 'RESOLVED' | 'NOT_VERIFIABLE';
export type SubjectScope = 'CLOUD' | 'LOCAL' | 'HYBRID';
export type MfaStatus = 'REGISTERED' | 'NOT_REGISTERED' | 'UNKNOWN' | 'NOT_VERIFIABLE';
export type IdentityKind = 'USER' | 'GUEST' | 'SERVICE_PRINCIPAL' | 'SERVICE_ACCOUNT';
export type ServiceAccountCertainty = 'NONE' | 'SUSPECTED' | 'CONFIRMED';
export type CorrelationStatus = 'CONFIRMED' | 'PROBABLE' | 'AMBIGUOUS' | 'REJECTED';

export type AdSignals = {
  passwordNeverExpires?: boolean;
  passwordNotRequired?: boolean;
  unconstrainedDelegation?: boolean;
  constrainedDelegation?: boolean;
  preAuthNotRequired?: boolean;
  hasSpn?: boolean;
  passwordLastSetAt?: string | null;
  adminCount?: boolean;
  // FUN-06 (agent 1.1.0): undefined when the agent did not say.
  reversibleEncryption?: boolean;
  desOnly?: boolean;
  notDelegated?: boolean;
  protectedUsers?: boolean;
  accountExpiresAt?: string | null;
};

/** A normalised account, as the rules read it. */
export type Identity = {
  id: string;
  connectionId: string;
  source: Source;
  sourceObjectId: string;
  kind: IdentityKind;
  displayName: string | null;
  principalName: string | null;
  accountName: string | null;
  enabled: boolean | null;
  sid: string | null;
  immutableId: string | null;
  syncedFromOnPrem: boolean | null;
  onPremDomain: string | null;
  createdAtSource: Date | null;
  lastActivityAt: Date | null;
  lastActivitySource: string | null;
  activityObservedAt: Date | null;
  mfaStatus: MfaStatus;
  mfaCapable: boolean | null;
  mfaMethods: string[] | null;
  signals: AdSignals;
  serviceAccount: ServiceAccountCertainty;
  missingSince: Date | null;
};

export type Privilege = {
  connectionId: string;
  identityId: string;
  privilegeType: 'ENTRA_ROLE' | 'AD_GROUP';
  privilegeKey: string;
  name: string;
  tier: number;
  assignment: 'PERMANENT' | 'TIME_BOUND' | 'ACTIVATED' | 'ELIGIBLE' | 'ACTIVE_UNKNOWN' | 'DIRECT' | 'NESTED' | 'PRIMARY_GROUP';
  via: string[];
  firstSeenAt: Date;
};

export type Correlation = {
  cloudIdentityId: string;
  localIdentityId: string;
  status: CorrelationStatus;
  method: string;
  confidence: number;
  evidence: Record<string, unknown>;
  adminDecision: 'CONFIRMED' | 'REJECTED' | null;
};

export type CaPolicySummary = {
  id: string;
  name: string;
  state: 'enabled' | 'disabled' | 'enabledForReportingButNotEnforced' | string;
  requiresMfa: boolean;
  allApps: boolean;
  /** Extra conditions (locations, platforms, risk levels…): the policy applies only sometimes. */
  conditional: boolean;
  includeUsers: string[];
  excludeUsers: string[];
  includeGroups: string[];
  excludeGroups: string[];
  includeRoles: string[];
  excludeRoles: string[];
  targetsExternalUsers: boolean;
};

export type EntraPosture = {
  securityDefaultsEnabled?: boolean | null;
  policies?: CaPolicySummary[];
  /** Transitive user members of the groups named by the policies. An absent group could not be read: nothing can be concluded about it. */
  groupMembers?: Record<string, string[]>;
  /** AD connections only: what sensitive groups hold besides collected accounts (computers, other objects, unreadable members). Absent before agent 1.1.0. */
  memberGaps?: Array<{ key: string; name: string; tier: number; computers: number; others: number; unresolved: number }>;
  /** AD connections only: the collected domain, with its domain-wide settings when the agent read them (agent 1.1.0). */
  domain?: { dnsName: string; policy?: { minPwdLength: number | null; pwdHistoryLength: number | null; maxPwdAgeDays: number | null; lockoutThreshold: number | null; complexity: boolean | null; reversibleEncryption: boolean | null; machineAccountQuota: number | null } };
};

export type ConnectionState = {
  id: string;
  kind: ConnectionKind;
  label: string;
  status: string;
  coverage: Coverage;
  posture: EntraPosture;
  domainName: string | null;
  lastSuccessAt: Date | null;
  baselineAt: Date | null;
};

export type SentinelThresholds = { inactivityDays: number; staleAfterHours: number };

export type AnalysisInput = {
  now: Date;
  thresholds: SentinelThresholds;
  connections: ConnectionState[];
  identities: Identity[];
  privileges: Privilege[];
  correlations: Correlation[];
};

/** Where a hit came from, for evidence and fingerprints. */
export type Hit = {
  /** Identity id, or a stable word for a whole-scope finding. */
  subjectId: string;
  identityId: string | null;
  connectionId: string | null;
  subjectScope: SubjectScope;
  subjectLabel: string;
  severity?: Severity;
  evidence: Record<string, unknown>;
};

export type RuleVerdict = {
  hits: Hit[];
  /** Subjects this rule could not decide about (unknown MFA, no activity data…). They never count as compliant. */
  undetermined: string[];
};

export type FindingDraft = Hit & {
  fingerprint: string;
  ruleId: string;
  ruleVersion: number;
  severity: Severity;
  collectedAt: Date | null;
  duplicateOfFingerprint: string | null;
};

export type ControlResult = {
  ruleId: string;
  ruleVersion: number;
  scopeKey: string;
  status: ControlStatus;
  affected: number;
  undetermined: number;
  detail: string | null;
  /** May an open finding of this rule on this scope be resolved by its absence from `hits`? */
  conclusive: boolean;
  /** The lasting limit (permission, licence): open findings become NOT_VERIFIABLE rather than staying silently open. */
  unverifiable: boolean;
  undeterminedSubjects: string[];
};
