/** From what the collector read to protocol version 1. Only the listed fields leave this function, whatever the collector produced. */

const UAC = { DISABLED: 0x2, PASSWD_NOTREQD: 0x20, DONT_EXPIRE: 0x10000, TRUSTED_FOR_DELEGATION: 0x80000, DONT_REQ_PREAUTH: 0x400000, TRUSTED_TO_AUTH: 0x1000000 };
const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SID = /^S-1-[0-9]+(-[0-9]+){1,14}$/;
export const MAX_MEMBERS_PER_GROUP = 4000;
export const SENSITIVE_KEYS = new Set(['DOMAIN_ADMINS', 'ENTERPRISE_ADMINS', 'SCHEMA_ADMINS', 'ADMINISTRATORS', 'KEY_ADMINS', 'ENTERPRISE_KEY_ADMINS', 'ACCOUNT_OPERATORS', 'BACKUP_OPERATORS', 'SERVER_OPERATORS', 'PRINT_OPERATORS', 'GROUP_POLICY_CREATOR_OWNERS', 'DNS_ADMINS']);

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
  const uac = Number(raw?.userAccountControl);
  // An account without its control flags cannot be described truthfully: it is skipped and the collection declared incomplete, rather than assumed enabled.
  if (!GUID.test(guid) || !sam || !Number.isInteger(uac)) return null;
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
  };
}

export function normalizeGroup(raw) {
  const guid = typeof raw?.objectGuid === 'string' ? raw.objectGuid.toLowerCase() : '';
  const name = text(raw?.name, 256);
  if (!GUID.test(guid) || !name || typeof raw.objectSid !== 'string' || !SID.test(raw.objectSid)) return null;
  const key = SENSITIVE_KEYS.has(raw.sensitiveKey) ? raw.sensitiveKey : null;
  const members = (Array.isArray(raw.memberGuids) ? raw.memberGuids : []).map((m) => String(m).toLowerCase()).filter((m) => GUID.test(m));
  return { objectGuid: guid, sid: raw.objectSid, name, sensitiveKey: key, memberGuids: members.slice(0, MAX_MEMBERS_PER_GROUP), foreignMembers: Number.isInteger(raw.foreignMembers) && raw.foreignMembers >= 0 ? raw.foreignMembers : 0, truncated: members.length > MAX_MEMBERS_PER_GROUP };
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
  for (const row of Array.isArray(raw.groups) ? raw.groups : []) {
    const group = normalizeGroup(row);
    if (!group) {
      skippedGroups += 1;
      continue;
    }
    truncated ||= group.truncated;
    const { truncated: _ignored, ...clean } = group;
    groups.push(clean);
  }
  return {
    domain: { dnsName: dnsName.toLowerCase(), netbiosName: text(raw.domain.netbiosName, 64), sid: typeof raw.domain.sid === 'string' && SID.test(raw.domain.sid) ? raw.domain.sid : null, forestName: text(raw.domain.forestName, 255) },
    users,
    groups,
    complete: { users: raw.complete?.users === true && skippedUsers === 0, groups: raw.complete?.groups === true && skippedGroups === 0 && !truncated },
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
