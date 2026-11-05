import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { AdSignals, ServiceAccountCertainty } from './types';

/**
 * The agent ↔ Humely protocol, version 1. Everything an agent sends passes through these validators: a fixed list of fields with fixed types and sizes.
 * Anything else is refused, so a compromised agent cannot store arbitrary data, and there is no field by which it could name an organisation.
 * The protocol has no way for Humely to send a command: every response is an acknowledgement.
 */
export const AD_PROTOCOL_VERSION = 1;
export const MAX_REQUEST_AGE_MS = 5 * 60_000;
export const MAX_OBJECTS_PER_CHUNK = 500;
export const MAX_CHUNKS_PER_RUN = 2000;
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
};

export type AdChunk = { seq: number; users: AdUserPayload[]; groups: AdGroupPayload[] };
export type AdCompletion = { domain: { dnsName: string; netbiosName: string | null; sid: string | null; forestName: string | null }; totals: { users: number; groups: number; chunks: number }; complete: { users: boolean; groups: boolean } };

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID = /^S-1-[0-9]+(-[0-9]+){1,14}$/;
const DNS = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i;
/** Sensitive-group keys the agent may report; anything else is treated as invalid. */
export const SENSITIVE_AD_GROUPS: Record<string, { name: string; tier: 0 | 1 }> = {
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
};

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

const USER_KEYS = ['objectGuid', 'sid', 'samAccountName', 'userPrincipalName', 'displayName', 'enabled', 'objectClass', 'whenCreated', 'lastLogonTimestamp', 'pwdLastSet', 'primaryGroupRid', 'passwordNeverExpires', 'passwordNotRequired', 'unconstrainedDelegation', 'constrainedDelegation', 'preAuthNotRequired', 'hasSpn', 'adminCount'] as const;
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
  };
}

const GROUP_KEYS = ['objectGuid', 'sid', 'name', 'sensitiveKey', 'memberGuids', 'foreignMembers'] as const;
function validateGroup(v: unknown): AdGroupPayload {
  if (!isBag(v)) throw new AdPayloadError('INVALID_FIELD:group');
  onlyKeys(v, GROUP_KEYS, 'group');
  const key = v.sensitiveKey;
  if (key !== null && key !== undefined && (typeof key !== 'string' || !(key in SENSITIVE_AD_GROUPS))) throw new AdPayloadError('INVALID_FIELD:group.sensitiveKey');
  if (!Array.isArray(v.memberGuids) || v.memberGuids.length > MAX_MEMBERS_PER_GROUP) throw new AdPayloadError('INVALID_FIELD:group.memberGuids');
  const foreign = v.foreignMembers;
  if (!Number.isInteger(foreign) || (foreign as number) < 0) throw new AdPayloadError('INVALID_FIELD:group.foreignMembers');
  return { objectGuid: guid(v.objectGuid, 'group.objectGuid'), sid: sid(v.sid, 'group.sid'), name: str(v.name, 256, 'group.name'), sensitiveKey: (key as string | null | undefined) ?? null, memberGuids: v.memberGuids.map((m) => guid(m, 'group.member')), foreignMembers: foreign as number };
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
  onlyKeys(domain, ['dnsName', 'netbiosName', 'sid', 'forestName'], 'domain');
  onlyKeys(totals, ['users', 'groups', 'chunks'], 'totals');
  onlyKeys(complete, ['users', 'groups'], 'complete');
  const dnsName = str(domain.dnsName, 255, 'domain.dnsName');
  if (!DNS.test(dnsName)) throw new AdPayloadError('INVALID_FIELD:domain.dnsName');
  const count = (v: unknown, where: string) => {
    if (!Number.isInteger(v) || (v as number) < 0) throw new AdPayloadError(`INVALID_FIELD:${where}`);
    return v as number;
  };
  return {
    domain: { dnsName: dnsName.toLowerCase(), netbiosName: optStr(domain.netbiosName, 64, 'domain.netbiosName'), sid: domain.sid === null || domain.sid === undefined ? null : sid(domain.sid, 'domain.sid'), forestName: optStr(domain.forestName, 255, 'domain.forestName') },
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

export function serviceAccountCertainty(user: Pick<AdUserPayload, 'objectClass' | 'hasSpn'>): ServiceAccountCertainty {
  // A managed service account is one by construction. An SPN on a person-type account only suggests it (some are leftovers), and that is all it is ever called.
  if (user.objectClass !== 'user') return 'CONFIRMED';
  return user.hasSpn ? 'SUSPECTED' : 'NONE';
}

export function adSignals(user: AdUserPayload): AdSignals {
  return {
    passwordNeverExpires: user.passwordNeverExpires,
    passwordNotRequired: user.passwordNotRequired,
    unconstrainedDelegation: user.unconstrainedDelegation,
    constrainedDelegation: user.constrainedDelegation,
    preAuthNotRequired: user.preAuthNotRequired,
    hasSpn: user.hasSpn,
    passwordLastSetAt: user.pwdLastSet,
    adminCount: user.adminCount,
  };
}

export type ResolvedAdPrivilege = { userGuid: string; key: string; name: string; tier: number; assignment: 'DIRECT' | 'NESTED' | 'PRIMARY_GROUP'; via: string[] };

/**
 * Who really holds each sensitive group, through any nesting. Walks group membership (cycles are legal in AD) and adds the case the `member` attribute never shows:
 * a user whose primary group is the sensitive group. A member the collection could not see simply yields nothing, so `complete` is reported by the caller, not assumed.
 */
export function resolveAdPrivileges(users: AdUserPayload[], groups: AdGroupPayload[]): ResolvedAdPrivilege[] {
  const byGuid = new Map(groups.map((g) => [g.objectGuid, g]));
  const userGuids = new Set(users.map((u) => u.objectGuid));
  const out = new Map<string, ResolvedAdPrivilege>();
  const add = (p: ResolvedAdPrivilege) => {
    const key = `${p.userGuid}|${p.key}|${p.assignment}`;
    if (!out.has(key)) out.set(key, p);
  };

  for (const root of groups) {
    if (!root.sensitiveKey) continue;
    const meta = SENSITIVE_AD_GROUPS[root.sensitiveKey];
    const seen = new Set<string>([root.objectGuid]);
    const walk = (group: AdGroupPayload, path: string[]) => {
      for (const member of group.memberGuids) {
        if (userGuids.has(member)) add({ userGuid: member, key: root.sensitiveKey as string, name: meta.name, tier: meta.tier, assignment: path.length === 0 ? 'DIRECT' : 'NESTED', via: path });
        const nested = byGuid.get(member);
        if (nested && !seen.has(nested.objectGuid)) {
          seen.add(nested.objectGuid);
          walk(nested, [...path, nested.name]);
        }
      }
    };
    walk(root, []);
    const rid = Number(root.sid.split('-').at(-1));
    for (const user of users) if (user.primaryGroupRid === rid && rid !== 513) add({ userGuid: user.objectGuid, key: root.sensitiveKey, name: meta.name, tier: meta.tier, assignment: 'PRIMARY_GROUP', via: [] });
  }
  return [...out.values()];
}
