import { createHash, createHmac, createPublicKey, type KeyObject, timingSafeEqual, verify as cryptoVerify } from 'node:crypto';
import type { AdSignals, ServiceAccountCertainty } from './types';

/**
 * The agent ↔ Humely protocol, version 1. Everything an agent sends passes through these validators: a fixed list of fields with fixed types and sizes.
 * Anything else is refused, so a compromised agent cannot store arbitrary data, and there is no field by which it could name an organisation.
 * The protocol has no way for Humely to send a command: every response is an acknowledgement.
 */
/** 2: Ed25519 signatures (SEC-03). Agents enrolled under 1 (HMAC) keep working until they are enrolled again. */
export const AD_PROTOCOL_VERSION = 2;
export const MAX_REQUEST_AGE_MS = 5 * 60_000;
export const MAX_OBJECTS_PER_CHUNK = 500;
export const MAX_CHUNKS_PER_RUN = 2000;
/**
 * Volume an agent may hand to the shared API (SEC-04). Each agent is held by a client, on a machine Humely does not control: without these bounds one
 * of them could fill the database and the memory of the process that serves every organisation. Sized well above a large SME domain (about 150 000
 * accounts take some 60 MB once uploaded).
 */
export const UPLOAD_LIMITS = { runBytes: 120 * 1024 * 1024, organizationPendingBytes: 250 * 1024 * 1024, adConnectionsPerOrganization: 20, liveAgentsPerConnection: 10 } as const;
export type UploadRefusal = 'RUN_TOO_LARGE' | 'ORGANIZATION_UPLOAD_QUOTA';
/** May this chunk be stored? `runBytes` and `organizationBytes` are what is already pending, the chunk it replaces (same seq) excluded. */
export function uploadRefusal(input: { chunkBytes: number; runBytes: number; organizationBytes: number }, limits: { runBytes: number; organizationPendingBytes: number } = UPLOAD_LIMITS): UploadRefusal | null {
  if (input.runBytes + input.chunkBytes > limits.runBytes) return 'RUN_TOO_LARGE';
  if (input.organizationBytes + input.chunkBytes > limits.organizationPendingBytes) return 'ORGANIZATION_UPLOAD_QUOTA';
  return null;
}

/** Sized to fit the API's 200 kB body limit. An agent facing a larger group reports `complete.groups = false`. */
export const MAX_MEMBERS_PER_GROUP = 4000;

export type AdUserPayload = {
  objectGuid: string;
  sid: string | null;
  samAccountName: string;
  userPrincipalName: string | null;
  displayName: string | null;
  enabled: boolean;
  objectClass: 'user' | 'gmsa' | 'msa';
  whenCreated: string | null;
  lastLogonTimestamp: string | null;
  pwdLastSet: string | null;
  primaryGroupRid: number | null;
  passwordNeverExpires: boolean;
  passwordNotRequired: boolean;
  unconstrainedDelegation: boolean;
  constrainedDelegation: boolean;
  preAuthNotRequired: boolean;
  hasSpn: boolean;
  adminCount: boolean;
  // FUN-06 (agent 1.1.0). Absent from an older agent: undefined, read as unknown, never as false.
  accountExpires?: string | null;
  reversibleEncryption?: boolean;
  desOnly?: boolean;
  notDelegated?: boolean;
};

export type AdGroupPayload = {
  objectGuid: string;
  sid: string;
  name: string;
  /** Well-known key for a sensitive group, null for a group only collected because it is nested in one. */
  sensitiveKey: string | null;
  /** objectGuid of direct members. */
  memberGuids: string[];
  /** Members that are foreign principals or outside the collected domain. */
  foreignMembers: number;
  /** Members that are computer accounts (not collected as accounts, but privileged all the same). Absent from agents before 1.1.0: 0. */
  computerMembers: number;
  /** Members of another kind (contact, inetOrgPerson outside the inventory…). */
  otherMembers: number;
  /** Members listed in the group but unreadable by the agent's identity: what they are is unknown. */
  unresolvedMembers: number;
};

export type AdChunk = { seq: number; users: AdUserPayload[]; groups: AdGroupPayload[] };
/** Domain-wide settings read from the domain object (FUN-06, agent 1.1.0). Each value null when unreadable. */
export type AdDomainPolicy = { minPwdLength: number | null; pwdHistoryLength: number | null; maxPwdAgeDays: number | null; lockoutThreshold: number | null; complexity: boolean | null; reversibleEncryption: boolean | null; machineAccountQuota: number | null };
export type AdCompletion = { domain: { dnsName: string; netbiosName: string | null; sid: string | null; forestName: string | null; policy?: AdDomainPolicy }; totals: { users: number; groups: number; chunks: number }; complete: { users: boolean; groups: boolean } };
const POLICY_KEYS = ['minPwdLength', 'pwdHistoryLength', 'maxPwdAgeDays', 'lockoutThreshold', 'complexity', 'reversibleEncryption', 'machineAccountQuota'] as const;
function validatePolicy(v: unknown): AdDomainPolicy | undefined {
  if (v === undefined || v === null) return undefined;
  if (!isBag(v)) throw new AdPayloadError('INVALID_FIELD:domain.policy');
  onlyKeys(v, POLICY_KEYS, 'domain.policy');
  const int = (x: unknown, where: string) => {
    if (x === null || x === undefined) return null;
    if (!Number.isInteger(x) || (x as number) < 0 || (x as number) > 100_000) throw new AdPayloadError(`INVALID_FIELD:domain.policy.${where}`);
    return x as number;
  };
  const flag = (x: unknown, where: string) => (x === null || x === undefined ? null : bool(x, `domain.policy.${where}`));
  return { minPwdLength: int(v.minPwdLength, 'minPwdLength'), pwdHistoryLength: int(v.pwdHistoryLength, 'pwdHistoryLength'), maxPwdAgeDays: int(v.maxPwdAgeDays, 'maxPwdAgeDays'), lockoutThreshold: int(v.lockoutThreshold, 'lockoutThreshold'), complexity: flag(v.complexity, 'complexity'), reversibleEncryption: flag(v.reversibleEncryption, 'reversibleEncryption'), machineAccountQuota: int(v.machineAccountQuota, 'machineAccountQuota') };
}

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID = /^S-1-[0-9]+(-[0-9]+){1,14}$/;
const DNS = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;
/** Sensitive-group keys the agent may report; anything else is treated as invalid. */
/**
 * Groups the agent reports by key. `privileged: false` marks a group read for what its membership protects, not for a privilege it grants (Protected Users).
 * `computersExpected`: its members are normally computer accounts (domain controllers, certificate servers), so a computer there is no anomaly.
 */
export const SENSITIVE_AD_GROUPS: Record<string, { name: string; tier: 0 | 1; privileged?: false; computersExpected?: true }> = {
  DOMAIN_ADMINS: { name: 'Domain Admins', tier: 0 },
  ENTERPRISE_ADMINS: { name: 'Enterprise Admins', tier: 0 },
  SCHEMA_ADMINS: { name: 'Schema Admins', tier: 0 },
  ADMINISTRATORS: { name: 'Administrators', tier: 0 },
  KEY_ADMINS: { name: 'Key Admins', tier: 0 },
  ENTERPRISE_KEY_ADMINS: { name: 'Enterprise Key Admins', tier: 0 },
  ACCOUNT_OPERATORS: { name: 'Account Operators', tier: 1 },
  BACKUP_OPERATORS: { name: 'Backup Operators', tier: 1 },
  SERVER_OPERATORS: { name: 'Server Operators', tier: 1 },
  PRINT_OPERATORS: { name: 'Print Operators', tier: 1 },
  GROUP_POLICY_CREATOR_OWNERS: { name: 'Group Policy Creator Owners', tier: 1 },
  DNS_ADMINS: { name: 'DnsAdmins', tier: 1 },
  // FUN-07 (agent 1.1.0)
  DOMAIN_CONTROLLERS: { name: 'Domain Controllers', tier: 0, computersExpected: true },
  READONLY_DOMAIN_CONTROLLERS: { name: 'Read-only Domain Controllers', tier: 0, computersExpected: true },
  ENTERPRISE_READONLY_DOMAIN_CONTROLLERS: { name: 'Enterprise Read-only Domain Controllers', tier: 0, computersExpected: true },
  CERT_PUBLISHERS: { name: 'Cert Publishers', tier: 1, computersExpected: true },
  REPLICATOR: { name: 'Replicator', tier: 1 },
  EXCHANGE_WINDOWS_PERMISSIONS: { name: 'Exchange Windows Permissions', tier: 0 },
  EXCHANGE_ORGANIZATION_MANAGEMENT: { name: 'Organization Management', tier: 0 },
  PROTECTED_USERS: { name: 'Protected Users', tier: 1, privileged: false },
};
const grantsPrivilege = (key: string | null) => Boolean(key && SENSITIVE_AD_GROUPS[key] && SENSITIVE_AD_GROUPS[key].privileged !== false);

export class AdPayloadError extends Error {
  constructor(public readonly code: string) {
    super(code);
  }
}

type Bag = Record<string, unknown>;
const isBag = (v: unknown): v is Bag => typeof v === 'object' && v !== null && !Array.isArray(v);
function onlyKeys(bag: Bag, allowed: readonly string[], where: string) {
  for (const key of Object.keys(bag)) if (!allowed.includes(key)) throw new AdPayloadError(`UNKNOWN_FIELD:${where}`);
}
function str(v: unknown, max: number, where: string): string {
  if (typeof v !== 'string' || v.length === 0 || v.length > max) throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return v;
}
const optStr = (v: unknown, max: number, where: string): string | null => (v === null || v === undefined ? null : str(v, max, where));
function bool(v: unknown, where: string): boolean {
  if (typeof v !== 'boolean') throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return v;
}
function guid(v: unknown, where: string): string {
  if (typeof v !== 'string' || !GUID.test(v)) throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return v.toLowerCase();
}
function isoDate(v: unknown, where: string): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'string' || v.length > 40 || Number.isNaN(new Date(v).getTime())) throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return new Date(v).toISOString();
}
function sid(v: unknown, where: string): string {
  if (typeof v !== 'string' || !SID.test(v)) throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return v;
}

const USER_KEYS = ['objectGuid', 'sid', 'samAccountName', 'userPrincipalName', 'displayName', 'enabled', 'objectClass', 'whenCreated', 'lastLogonTimestamp', 'pwdLastSet', 'primaryGroupRid', 'passwordNeverExpires', 'passwordNotRequired', 'unconstrainedDelegation', 'constrainedDelegation', 'preAuthNotRequired', 'hasSpn', 'adminCount', 'accountExpires', 'reversibleEncryption', 'desOnly', 'notDelegated'] as const;
const optBool = (v: unknown, where: string): boolean | undefined => (v === undefined || v === null ? undefined : bool(v, where));
function validateUser(v: unknown): AdUserPayload {
  if (!isBag(v)) throw new AdPayloadError('INVALID_FIELD:user');
  onlyKeys(v, USER_KEYS, 'user');
  const objectClass = v.objectClass;
  if (objectClass !== 'user' && objectClass !== 'gmsa' && objectClass !== 'msa') throw new AdPayloadError('INVALID_FIELD:user.objectClass');
  const rid = v.primaryGroupRid;
  if (rid !== null && rid !== undefined && (!Number.isInteger(rid) || (rid as number) < 0)) throw new AdPayloadError('INVALID_FIELD:user.primaryGroupRid');
  return {
    objectGuid: guid(v.objectGuid, 'user.objectGuid'),
    sid: v.sid === null || v.sid === undefined ? null : sid(v.sid, 'user.sid'),
    samAccountName: str(v.samAccountName, 256, 'user.samAccountName'),
    userPrincipalName: optStr(v.userPrincipalName, 320, 'user.userPrincipalName'),
    displayName: optStr(v.displayName, 255, 'user.displayName'),
    enabled: bool(v.enabled, 'user.enabled'),
    objectClass,
    whenCreated: isoDate(v.whenCreated, 'user.whenCreated'),
    lastLogonTimestamp: isoDate(v.lastLogonTimestamp, 'user.lastLogonTimestamp'),
    pwdLastSet: isoDate(v.pwdLastSet, 'user.pwdLastSet'),
    primaryGroupRid: (rid as number | null | undefined) ?? null,
    passwordNeverExpires: bool(v.passwordNeverExpires, 'user.passwordNeverExpires'),
    passwordNotRequired: bool(v.passwordNotRequired, 'user.passwordNotRequired'),
    unconstrainedDelegation: bool(v.unconstrainedDelegation, 'user.unconstrainedDelegation'),
    constrainedDelegation: bool(v.constrainedDelegation, 'user.constrainedDelegation'),
    preAuthNotRequired: bool(v.preAuthNotRequired, 'user.preAuthNotRequired'),
    hasSpn: bool(v.hasSpn, 'user.hasSpn'),
    adminCount: bool(v.adminCount, 'user.adminCount'),
    ...(v.accountExpires !== undefined ? { accountExpires: isoDate(v.accountExpires, 'user.accountExpires') } : {}),
    ...(v.reversibleEncryption !== undefined ? { reversibleEncryption: optBool(v.reversibleEncryption, 'user.reversibleEncryption') } : {}),
    ...(v.desOnly !== undefined ? { desOnly: optBool(v.desOnly, 'user.desOnly') } : {}),
    ...(v.notDelegated !== undefined ? { notDelegated: optBool(v.notDelegated, 'user.notDelegated') } : {}),
  };
}

const GROUP_KEYS = ['objectGuid', 'sid', 'name', 'sensitiveKey', 'memberGuids', 'foreignMembers', 'computerMembers', 'otherMembers', 'unresolvedMembers'] as const;
/** A member count: a non-negative integer, bounded like the members themselves. Optional for the counts an older agent does not send. */
function memberCount(v: unknown, where: string, optional = false): number {
  if (optional && (v === undefined || v === null)) return 0;
  if (!Number.isInteger(v) || (v as number) < 0 || (v as number) > 1_000_000) throw new AdPayloadError(`INVALID_FIELD:${where}`);
  return v as number;
}
function validateGroup(v: unknown): AdGroupPayload {
  if (!isBag(v)) throw new AdPayloadError('INVALID_FIELD:group');
  onlyKeys(v, GROUP_KEYS, 'group');
  const key = v.sensitiveKey;
  if (key !== null && key !== undefined && (typeof key !== 'string' || !(key in SENSITIVE_AD_GROUPS))) throw new AdPayloadError('INVALID_FIELD:group.sensitiveKey');
  if (!Array.isArray(v.memberGuids) || v.memberGuids.length > MAX_MEMBERS_PER_GROUP) throw new AdPayloadError('INVALID_FIELD:group.memberGuids');
  return {
    objectGuid: guid(v.objectGuid, 'group.objectGuid'), sid: sid(v.sid, 'group.sid'), name: str(v.name, 256, 'group.name'), sensitiveKey: (key as string | null | undefined) ?? null,
    memberGuids: v.memberGuids.map((m) => guid(m, 'group.member')), foreignMembers: memberCount(v.foreignMembers, 'group.foreignMembers'),
    computerMembers: memberCount(v.computerMembers, 'group.computerMembers', true), otherMembers: memberCount(v.otherMembers, 'group.otherMembers', true), unresolvedMembers: memberCount(v.unresolvedMembers, 'group.unresolvedMembers', true),
  };
}

export function validateChunk(body: unknown): AdChunk {
  if (!isBag(body)) throw new AdPayloadError('INVALID_BODY');
  onlyKeys(body, ['seq', 'users', 'groups'], 'chunk');
  const { seq, users = [], groups = [] } = body;
  if (!Number.isInteger(seq) || (seq as number) < 0 || (seq as number) >= MAX_CHUNKS_PER_RUN) throw new AdPayloadError('INVALID_FIELD:chunk.seq');
  if (!Array.isArray(users) || !Array.isArray(groups)) throw new AdPayloadError('INVALID_BODY');
  if (users.length + groups.length > MAX_OBJECTS_PER_CHUNK) throw new AdPayloadError('CHUNK_TOO_LARGE');
  return { seq: seq as number, users: users.map(validateUser), groups: groups.map(validateGroup) };
}

export function validateCompletion(body: unknown): AdCompletion {
  if (!isBag(body)) throw new AdPayloadError('INVALID_BODY');
  onlyKeys(body, ['domain', 'totals', 'complete'], 'completion');
  const { domain, totals, complete } = body;
  if (!isBag(domain) || !isBag(totals) || !isBag(complete)) throw new AdPayloadError('INVALID_BODY');
  onlyKeys(domain, ['dnsName', 'netbiosName', 'sid', 'forestName', 'policy'], 'domain');
  onlyKeys(totals, ['users', 'groups', 'chunks'], 'totals');
  onlyKeys(complete, ['users', 'groups'], 'complete');
  const dnsName = str(domain.dnsName, 255, 'domain.dnsName');
  if (!DNS.test(dnsName)) throw new AdPayloadError('INVALID_FIELD:domain.dnsName');
  const count = (v: unknown, where: string) => {
    if (!Number.isInteger(v) || (v as number) < 0) throw new AdPayloadError(`INVALID_FIELD:${where}`);
    return v as number;
  };
  return {
    domain: { dnsName: dnsName.toLowerCase(), netbiosName: optStr(domain.netbiosName, 64, 'domain.netbiosName'), sid: domain.sid === null || domain.sid === undefined ? null : sid(domain.sid, 'domain.sid'), forestName: optStr(domain.forestName, 255, 'domain.forestName'), ...(domain.policy !== undefined ? { policy: validatePolicy(domain.policy) } : {}) },
    totals: { users: count(totals.users, 'totals.users'), groups: count(totals.groups, 'totals.groups'), chunks: count(totals.chunks, 'totals.chunks') },
    complete: { users: bool(complete.users, 'complete.users'), groups: bool(complete.groups, 'complete.groups') },
  };
}

/** What is signed binds the request to its method, path, moment and exact bytes. */
export function signingString(method: string, path: string, timestamp: string, rawBody: Buffer | string): string {
  return `${method.toUpperCase()}\n${path}\n${timestamp}\n${createHash('sha256').update(rawBody).digest('hex')}`;
}
export function signRequest(secret: string, method: string, path: string, timestamp: string, rawBody: Buffer | string): string {
  return createHmac('sha256', secret).update(signingString(method, path, timestamp, rawBody)).digest('hex');
}

export type SignatureCheck = { ok: true } | { ok: false; code: 'BAD_TIMESTAMP' | 'EXPIRED' | 'BAD_SIGNATURE' };
export function verifySignature(input: { secret: string; method: string; path: string; timestamp: string; signature: string; rawBody: Buffer | string; now: number }): SignatureCheck {
  if (!/^[0-9]{10,16}$/.test(input.timestamp)) return { ok: false, code: 'BAD_TIMESTAMP' };
  if (Math.abs(input.now - Number(input.timestamp)) > MAX_REQUEST_AGE_MS) return { ok: false, code: 'EXPIRED' };
  const expected = Buffer.from(signRequest(input.secret, input.method, input.path, input.timestamp, input.rawBody), 'hex');
  const given = /^[0-9a-f]{64}$/i.test(input.signature) ? Buffer.from(input.signature, 'hex') : Buffer.alloc(0);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return { ok: false, code: 'BAD_SIGNATURE' };
  return { ok: true };
}

/**
 * Protocol 2 (SEC-03): the agent signs with its own Ed25519 private key, which never leaves its machine; Humely keeps only the public key, so nothing it
 * stores (database, backup, `.env`) lets anyone sign as an agent. The public key travels as base64 of its SPKI DER form.
 */
export function parseAgentPublicKey(value: unknown): KeyObject | null {
  if (typeof value !== 'string' || value.length > 200 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null;
  try {
    const key = createPublicKey({ key: Buffer.from(value, 'base64'), format: 'der', type: 'spki' });
    return key.asymmetricKeyType === 'ed25519' ? key : null;
  } catch {
    return null;
  }
}

/** Same signed content and same time checks as HMAC; the signature is the base64url Ed25519 signature of the signing string. */
export function verifyEd25519Signature(input: { publicKey: string; method: string; path: string; timestamp: string; signature: string; rawBody: Buffer | string; now: number }): SignatureCheck {
  if (!/^[0-9]{10,16}$/.test(input.timestamp)) return { ok: false, code: 'BAD_TIMESTAMP' };
  if (Math.abs(input.now - Number(input.timestamp)) > MAX_REQUEST_AGE_MS) return { ok: false, code: 'EXPIRED' };
  const key = parseAgentPublicKey(input.publicKey);
  if (!key || !/^[A-Za-z0-9_-]{86}$/.test(input.signature)) return { ok: false, code: 'BAD_SIGNATURE' };
  const valid = cryptoVerify(null, Buffer.from(signingString(input.method, input.path, input.timestamp, input.rawBody)), key, Buffer.from(input.signature, 'base64url'));
  return valid ? { ok: true } : { ok: false, code: 'BAD_SIGNATURE' };
}

/** An account past its expiry date cannot sign in, whatever its control flags say (FUN-06): it is not "enabled" for the controls. */
export function effectivelyEnabled(user: Pick<AdUserPayload, 'enabled' | 'accountExpires'>, now: Date): boolean {
  return user.enabled && !(user.accountExpires && new Date(user.accountExpires).getTime() <= now.getTime());
}

export function serviceAccountCertainty(user: Pick<AdUserPayload, 'objectClass' | 'hasSpn'>): ServiceAccountCertainty {
  // A managed service account is one by construction. An SPN on a person-type account only suggests it (some are leftovers), and that is all it is ever called.
  if (user.objectClass !== 'user') return 'CONFIRMED';
  return user.hasSpn ? 'SUSPECTED' : 'NONE';
}

export function adSignals(user: AdUserPayload, protectedUsers: Set<string> | null = null): AdSignals {
  return {
    passwordNeverExpires: user.passwordNeverExpires,
    passwordNotRequired: user.passwordNotRequired,
    unconstrainedDelegation: user.unconstrainedDelegation,
    constrainedDelegation: user.constrainedDelegation,
    preAuthNotRequired: user.preAuthNotRequired,
    hasSpn: user.hasSpn,
    passwordLastSetAt: user.pwdLastSet,
    adminCount: user.adminCount,
    // FUN-06: only what the agent really said is stored; an absent value stays absent (unknown).
    ...(user.reversibleEncryption !== undefined ? { reversibleEncryption: user.reversibleEncryption } : {}),
    ...(user.desOnly !== undefined ? { desOnly: user.desOnly } : {}),
    ...(user.notDelegated !== undefined ? { notDelegated: user.notDelegated } : {}),
    ...(user.accountExpires !== undefined ? { accountExpiresAt: user.accountExpires } : {}),
    ...(protectedUsers ? { protectedUsers: protectedUsers.has(user.objectGuid) } : {}),
  };
}

/** Accounts that are members of Protected Users, directly or through nesting (FUN-06). Null when the group was not reported (older agent): unknown. */
export function protectedUsersMembers(groups: AdGroupPayload[]): Set<string> | null {
  const root = groups.find((g) => g.sensitiveKey === 'PROTECTED_USERS');
  if (!root) return null;
  const byGuid = new Map(groups.map((g) => [g.objectGuid, g]));
  const members = new Set<string>();
  const seen = new Set<string>([root.objectGuid]);
  const queue = [root];
  while (queue.length > 0) {
    const group = queue.shift() as AdGroupPayload;
    for (const member of group.memberGuids) {
      const nested = byGuid.get(member);
      if (nested) {
        if (!seen.has(nested.objectGuid)) { seen.add(nested.objectGuid); queue.push(nested); }
      } else members.add(member);
    }
  }
  return members;
}

export type ResolvedAdPrivilege = { userGuid: string; key: string; name: string; tier: number; assignment: 'DIRECT' | 'NESTED' | 'PRIMARY_GROUP'; via: string[] };

/**
 * Who really holds each sensitive group, through any nesting. Walks group membership (cycles are legal in AD) and adds the case the `member` attribute never shows:
 * a user whose primary group is the sensitive group. A member the collection could not see simply yields nothing, so `complete` is reported by the caller, not assumed.
 */
export type AdMemberGap = { key: string; name: string; tier: number; computers: number; others: number; unresolved: number };

/**
 * What each sensitive group holds besides collected accounts, through any nesting (FUN-01): computer accounts (privileged, though not inventoried as accounts),
 * other objects, and members the agent could not read. Each nested group is counted once per sensitive group, cycles included. Only groups with something
 * to report are returned.
 */
export function sensitiveGroupGaps(groups: AdGroupPayload[]): AdMemberGap[] {
  const byGuid = new Map(groups.map((g) => [g.objectGuid, g]));
  const gaps: AdMemberGap[] = [];
  for (const root of groups) {
    if (!grantsPrivilege(root.sensitiveKey)) continue;
    const meta = SENSITIVE_AD_GROUPS[root.sensitiveKey as string];
    const seen = new Set<string>([root.objectGuid]);
    const queue = [root];
    const gap = { key: root.sensitiveKey as string, name: meta.name, tier: meta.tier, computers: 0, others: 0, unresolved: 0 };
    while (queue.length > 0) {
      const group = queue.shift() as AdGroupPayload;
      if (!meta.computersExpected) gap.computers += group.computerMembers ?? 0; // domain controllers belong in their group
      gap.others += group.otherMembers ?? 0;
      gap.unresolved += group.unresolvedMembers ?? 0;
      for (const member of group.memberGuids) {
        const nested = byGuid.get(member);
        if (nested && !seen.has(nested.objectGuid)) {
          seen.add(nested.objectGuid);
          queue.push(nested);
        }
      }
    }
    if (gap.computers + gap.others + gap.unresolved > 0) gaps.push(gap);
  }
  return gaps;
}

export function resolveAdPrivileges(users: AdUserPayload[], groups: AdGroupPayload[]): ResolvedAdPrivilege[] {
  const byGuid = new Map(groups.map((g) => [g.objectGuid, g]));
  const userGuids = new Set(users.map((u) => u.objectGuid));
  const out = new Map<string, ResolvedAdPrivilege>();
  const add = (p: ResolvedAdPrivilege) => {
    const key = `${p.userGuid}|${p.key}|${p.assignment}`;
    if (!out.has(key)) out.set(key, p);
  };

  for (const root of groups) {
    if (!grantsPrivilege(root.sensitiveKey)) continue;
    const meta = SENSITIVE_AD_GROUPS[root.sensitiveKey as string];
    const seen = new Set<string>([root.objectGuid]);
    // Every group of the chain, with the path that leads to it: the root itself (path []) and each nested group.
    const chain: Array<{ group: AdGroupPayload; path: string[] }> = [{ group: root, path: [] }];
    const walk = (group: AdGroupPayload, path: string[]) => {
      for (const member of group.memberGuids) {
        if (userGuids.has(member)) add({ userGuid: member, key: root.sensitiveKey as string, name: meta.name, tier: meta.tier, assignment: path.length === 0 ? 'DIRECT' : 'NESTED', via: path });
        const nested = byGuid.get(member);
        if (nested && !seen.has(nested.objectGuid)) {
          seen.add(nested.objectGuid);
          chain.push({ group: nested, path: [...path, nested.name] });
          walk(nested, [...path, nested.name]);
        }
      }
    };
    walk(root, []);
    // The primary group never appears in `member`. FUN-05: it is checked against every group of the chain, not only the root, so a user whose primary group
    // is nested in Domain Admins is found too. Domain Users (513) is everyone's default and never a privilege; BUILTIN groups cannot be primary.
    for (const { group, path } of chain) {
      if (group.sid.startsWith('S-1-5-32-')) continue;
      const rid = Number(group.sid.split('-').at(-1));
      if (rid === 513) continue;
      for (const user of users) if (user.primaryGroupRid === rid) add({ userGuid: user.objectGuid, key: root.sensitiveKey as string, name: meta.name, tier: meta.tier, assignment: 'PRIMARY_GROUP', via: path });
    }
  }
  return [...out.values()];
}
