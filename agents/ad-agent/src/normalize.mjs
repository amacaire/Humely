/** From what the collector read to protocol version 1. Only the listed fields leave this function, whatever the collector produced. */

const UAC = {
  DISABLED: 0x2, PASSWD_NOTREQD: 0x20, DONT_EXPIRE: 0x10000, TRUSTED_FOR_DELEGATION: 0x80000, DONT_REQ_PREAUTH: 0x400000, TRUSTED_TO_AUTH: 0x1000000,
  ENCRYPTED_TEXT_PWD_ALLOWED: 0x80, NOT_DELEGATED: 0x100000, USE_DES_KEY_ONLY: 0x200000,
  // TEMP_DUPLICATE_ACCOUNT | NORMAL_ACCOUNT | INTERDOMAIN_TRUST_ACCOUNT | WORKSTATION_TRUST_ACCOUNT | SERVER_TRUST_ACCOUNT
  ACCOUNT_TYPES: 0x100 | 0x200 | 0x800 | 0x1000 | 0x2000,
};
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID = /^S-1-[0-9]+(-[0-9]+){1,14}$/;
export const MAX_MEMBERS_PER_GROUP = 4000;
export const SENSITIVE_KEYS = new Set(['DOMAIN_ADMINS', 'ENTERPRISE_ADMINS', 'SCHEMA_ADMINS', 'ADMINISTRATORS', 'KEY_ADMINS', 'ENTERPRISE_KEY_ADMINS', 'ACCOUNT_OPERATORS', 'BACKUP_OPERATORS', 'SERVER_OPERATORS', 'PRINT_OPERATORS', 'GROUP_POLICY_CREATOR_OWNERS', 'DNS_ADMINS',
  // FUN-07 (1.1.0)
  'DOMAIN_CONTROLLERS', 'READONLY_DOMAIN_CONTROLLERS', 'ENTERPRISE_READONLY_DOMAIN_CONTROLLERS', 'CERT_PUBLISHERS', 'REPLICATOR', 'EXCHANGE_WINDOWS_PERMISSIONS', 'EXCHANGE_ORGANIZATION_MANAGEMENT', 'PROTECTED_USERS']);

/** AD writes 0 or the largest value of the type for "never": both mean no date, not an old date. */
export function fileTimeToIso(value) {
  if (value === null || value === undefined || value === '') return null;
  let ticks;
  try {
    ticks = BigInt(value);
  } catch {
    return null;
  }
  if (ticks <= 0n || ticks >= 9223372036854775807n) return null;
  const ms = Number(ticks / 10000n) - 11644473600000;
  const date = new Date(ms);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

const text = (value, max) => (typeof value === 'string' && value.length > 0 ? value.slice(0, max) : null);
const isoOrNull = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

function objectClassOf(classes) {
  const list = Array.isArray(classes) ? classes.map((c) => String(c).toLowerCase()) : [];
  if (list.includes('msds-groupmanagedserviceaccount')) return 'gmsa';
  if (list.includes('msds-managedserviceaccount')) return 'msa';
  return 'user';
}

export function normalizeUser(raw) {
  const guid = typeof raw?.objectGuid === 'string' ? raw.objectGuid.toLowerCase() : '';
  const sam = text(raw?.samAccountName, 256);
  // An account without its control flags cannot be described truthfully: it is skipped and the collection declared incomplete, rather than assumed enabled.
  // Only a real integer counts: Number(null) and Number('') are 0, which would read an unreadable value as "enabled, no flag" (FUN-03).
  const uac = typeof raw?.userAccountControl === 'number' ? raw.userAccountControl : NaN;
  if (!GUID.test(guid) || !sam || !Number.isInteger(uac) || uac < 0) return null;
  // Every account carries its type in userAccountControl (normal account, or workstation trust for a managed service account). None at all means the
  // value is not a real one, e.g. the 0 that collector 1.0.0 emitted for an unreadable attribute.
  if ((uac & UAC.ACCOUNT_TYPES) === 0) return null;
  const has = (flag) => (uac & flag) !== 0;
  return {
    objectGuid: guid,
    sid: typeof raw.objectSid === 'string' && SID.test(raw.objectSid) ? raw.objectSid : null,
    samAccountName: sam,
    userPrincipalName: text(raw.userPrincipalName, 320),
    displayName: text(raw.displayName, 255),
    enabled: !has(UAC.DISABLED),
    objectClass: objectClassOf(raw.objectClass),
    whenCreated: isoOrNull(raw.whenCreated),
    lastLogonTimestamp: fileTimeToIso(raw.lastLogonTimestamp),
    pwdLastSet: fileTimeToIso(raw.pwdLastSet),
    primaryGroupRid: Number.isInteger(raw.primaryGroupId) && raw.primaryGroupId >= 0 ? raw.primaryGroupId : null,
    passwordNeverExpires: has(UAC.DONT_EXPIRE),
    passwordNotRequired: has(UAC.PASSWD_NOTREQD),
    unconstrainedDelegation: has(UAC.TRUSTED_FOR_DELEGATION),
    constrainedDelegation: has(UAC.TRUSTED_TO_AUTH) || raw.hasAllowedToDelegateTo === true,
    preAuthNotRequired: has(UAC.DONT_REQ_PREAUTH),
    hasSpn: raw.hasSpn === true,
    adminCount: Number(raw.adminCount) > 0,
    // FUN-06 (1.1.0). accountExpires: 0 or the maximum value mean "never" (null), like the other FILETIME dates.
    accountExpires: fileTimeToIso(raw.accountExpires),
    reversibleEncryption: has(UAC.ENCRYPTED_TEXT_PWD_ALLOWED),
    desOnly: has(UAC.USE_DES_KEY_ONLY),
    notDelegated: has(UAC.NOT_DELEGATED),
  };
}

/** The domain's default policy, as read on the domain object (FUN-06). Every value is null when unreadable: the controls then say "unknown". */
export function normalizePolicy(raw) {
  if (!raw || typeof raw !== 'object') return undefined;
  const int = (v, max = 100_000) => (Number.isInteger(v) && v >= 0 && v <= max ? v : null);
  const props = Number.isInteger(raw.pwdProperties) ? raw.pwdProperties : null;
  // maxPwdAge is a negative FILETIME interval; 0 or the smallest value mean "never expires" (0 days here).
  let maxPwdAgeDays = null;
  try {
    if (raw.maxPwdAge !== null && raw.maxPwdAge !== undefined && raw.maxPwdAge !== '') {
      const ticks = BigInt(raw.maxPwdAge);
      maxPwdAgeDays = ticks === 0n || ticks <= -9223372036854775807n ? 0 : int(Number(-ticks / 864000000000n));
    }
  } catch { maxPwdAgeDays = null; }
  return { minPwdLength: int(raw.minPwdLength, 256), pwdHistoryLength: int(raw.pwdHistoryLength, 1024), maxPwdAgeDays, lockoutThreshold: int(raw.lockoutThreshold), complexity: props === null ? null : (props & 0x1) !== 0, reversibleEncryption: props === null ? null : (props & 0x10) !== 0, machineAccountQuota: int(raw.machineAccountQuota) };
}

export function normalizeGroup(raw) {
  const guid = typeof raw?.objectGuid === 'string' ? raw.objectGuid.toLowerCase() : '';
  const name = text(raw?.name, 256);
  if (!GUID.test(guid) || !name || typeof raw.objectSid !== 'string' || !SID.test(raw.objectSid)) return null;
  const key = SENSITIVE_KEYS.has(raw.sensitiveKey) ? raw.sensitiveKey : null;
  const members = (Array.isArray(raw.memberGuids) ? raw.memberGuids : []).map((m) => String(m).toLowerCase()).filter((m) => GUID.test(m));
  const count = (value) => (Number.isInteger(value) && value >= 0 ? value : 0);
  return {
    objectGuid: guid, sid: raw.objectSid, name, sensitiveKey: key, memberGuids: members.slice(0, MAX_MEMBERS_PER_GROUP), foreignMembers: count(raw.foreignMembers),
    // Members that are not collected accounts (FUN-01): computers and other objects are counted, never dropped; unreadable ones make the groups incomplete.
    computerMembers: count(raw.computerMembers), otherMembers: count(raw.otherMembers), unresolvedMembers: count(raw.unresolvedMembers),
    truncated: members.length > MAX_MEMBERS_PER_GROUP,
  };
}

/** The whole snapshot. Completeness can only go down here: anything skipped or truncated withdraws the collector's claim. */
export function normalizeSnapshot(raw) {
  const dnsName = text(raw?.domain?.dnsName, 255);
  if (!dnsName) throw Object.assign(new Error('no domain name in the collected data'), { code: 'COLLECTOR_INVALID_OUTPUT' });
  const users = [];
  let skippedUsers = 0;
  for (const row of Array.isArray(raw.users) ? raw.users : []) {
    const user = normalizeUser(row);
    if (user) users.push(user);
    else skippedUsers += 1;
  }
  const groups = [];
  let skippedGroups = 0;
  let truncated = false;
  let unresolved = false;
  for (const row of Array.isArray(raw.groups) ? raw.groups : []) {
    const group = normalizeGroup(row);
    if (!group) {
      skippedGroups += 1;
      continue;
    }
    truncated ||= group.truncated;
    unresolved ||= group.unresolvedMembers > 0;
    const { truncated: _ignored, ...clean } = group;
    groups.push(clean);
  }
  return {
    domain: { dnsName: dnsName.toLowerCase(), netbiosName: text(raw.domain.netbiosName, 64), sid: typeof raw.domain.sid === 'string' && SID.test(raw.domain.sid) ? raw.domain.sid : null, forestName: text(raw.domain.forestName, 255), ...(raw.domain.policy ? { policy: normalizePolicy(raw.domain.policy) } : {}) },
    users,
    groups,
    complete: { users: raw.complete?.users === true && skippedUsers === 0, groups: raw.complete?.groups === true && skippedGroups === 0 && !truncated && !unresolved },
    skipped: { users: skippedUsers, groups: skippedGroups },
  };
}

export const MAX_OBJECTS_PER_CHUNK = 500;
/** The API refuses a body over 200 kB. */
export const MAX_CHUNK_BYTES = 180_000;

/** Splits into ordered chunks small enough for the API, whatever the mix of objects. */
export function toChunks(users, groups, maxBytes = MAX_CHUNK_BYTES, maxObjects = MAX_OBJECTS_PER_CHUNK) {
  const chunks = [];
  let current = { seq: 0, users: [], groups: [] };
  let bytes = 40;
  const flush = () => {
    if (current.users.length + current.groups.length === 0) return;
    chunks.push(current);
    current = { seq: chunks.length, users: [], groups: [] };
    bytes = 40;
  };
  const push = (list, item) => {
    const size = Buffer.byteLength(JSON.stringify(item)) + 1;
    if (bytes + size > maxBytes || current.users.length + current.groups.length >= maxObjects) flush();
    current[list].push(item);
    bytes += size;
  };
  for (const user of users) push('users', user);
  for (const group of groups) push('groups', group);
  flush();
  return chunks;
}
