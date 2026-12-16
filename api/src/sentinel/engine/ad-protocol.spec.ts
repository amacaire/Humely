import { AdPayloadError, MAX_OBJECTS_PER_CHUNK, MAX_REQUEST_AGE_MS, adSignals, effectivelyEnabled, parseAgentPublicKey, protectedUsersMembers, resolveAdPrivileges, sensitiveGroupGaps, serviceAccountCertainty, uploadRefusal, UPLOAD_LIMITS, verifyEd25519Signature, signRequest, validateChunk, validateCompletion, verifySignature, type AdGroupPayload, type AdUserPayload } from './ad-protocol';

const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const user = (n: number, over: Partial<AdUserPayload> = {}): AdUserPayload => ({ objectGuid: guid(n), sid: `S-1-5-21-1-2-3-${1000 + n}`, samAccountName: `u${n}`, userPrincipalName: `u${n}@corp.example`, displayName: `User ${n}`, enabled: true, objectClass: 'user', whenCreated: '2020-01-01T00:00:00.000Z', lastLogonTimestamp: '2026-01-01T00:00:00.000Z', pwdLastSet: null, primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false, ...over });
const group = (n: number, over: Partial<AdGroupPayload> = {}): AdGroupPayload => ({ objectGuid: `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`, sid: `S-1-5-21-1-2-3-${5000 + n}`, name: `Group ${n}`, sensitiveKey: null, memberGuids: [], foreignMembers: 0, computerMembers: 0, otherMembers: 0, unresolvedMembers: 0, ...over });
const domainAdmins = (members: string[]) => group(512, { sid: 'S-1-5-21-1-2-3-512', name: 'Domain Admins', sensitiveKey: 'DOMAIN_ADMINS', memberGuids: members });

const codeOf = (fn: () => unknown) => {
  try {
    fn();
    return null;
  } catch (error) {
    return (error as AdPayloadError).code;
  }
};

describe('validateChunk', () => {
  it('accepts a well-formed chunk and normalises GUID case', () => {
    const out = validateChunk({ seq: 0, users: [user(1, { objectGuid: guid(1).toUpperCase() })], groups: [group(1)] });
    expect(out.users[0].objectGuid).toBe(guid(1));
    expect(out.groups).toHaveLength(1);
  });
  it('refuses an unknown field: nothing outside the protocol can be stored', () => {
    expect(codeOf(() => validateChunk({ seq: 0, users: [{ ...user(1), password: 'x' }] }))).toBe('UNKNOWN_FIELD:user');
    expect(codeOf(() => validateChunk({ seq: 0, organizationId: 'other' }))).toBe('UNKNOWN_FIELD:chunk');
    expect(codeOf(() => validateChunk({ seq: 0, command: 'Remove-ADUser' }))).toBe('UNKNOWN_FIELD:chunk');
  });
  it('refuses malformed identifiers, dates and types', () => {
    expect(codeOf(() => validateChunk({ seq: 0, users: [user(1, { objectGuid: 'nope' })] }))).toBe('INVALID_FIELD:user.objectGuid');
    expect(codeOf(() => validateChunk({ seq: 0, users: [user(1, { sid: 'x' })] }))).toBe('INVALID_FIELD:user.sid');
    expect(codeOf(() => validateChunk({ seq: 0, users: [user(1, { whenCreated: 'yesterday' })] }))).toBe('INVALID_FIELD:user.whenCreated');
    expect(codeOf(() => validateChunk({ seq: 0, users: [{ ...user(1), enabled: 'yes' }] }))).toBe('INVALID_FIELD:user.enabled');
    expect(codeOf(() => validateChunk({ seq: -1 }))).toBe('INVALID_FIELD:chunk.seq');
    expect(codeOf(() => validateChunk('x'))).toBe('INVALID_BODY');
  });
  it('refuses an unknown sensitive-group key', () => {
    expect(codeOf(() => validateChunk({ seq: 0, groups: [group(1, { sensitiveKey: 'MY_GROUP' })] }))).toBe('INVALID_FIELD:group.sensitiveKey');
  });
  it('limits the size of a chunk', () => {
    const users = Array.from({ length: MAX_OBJECTS_PER_CHUNK + 1 }, (_, i) => user(i));
    expect(codeOf(() => validateChunk({ seq: 0, users }))).toBe('CHUNK_TOO_LARGE');
  });
});

describe('validateCompletion', () => {
  const good = { domain: { dnsName: 'corp.example', netbiosName: 'CORP', sid: 'S-1-5-21-1-2-3', forestName: 'corp.example' }, totals: { users: 1, groups: 1, chunks: 1 }, complete: { users: true, groups: true } };
  it('accepts a complete report', () => {
    expect(validateCompletion(good).domain.dnsName).toBe('corp.example');
  });
  it('refuses an organisation or anything else', () => {
    expect(codeOf(() => validateCompletion({ ...good, organizationId: 'x' }))).toBe('UNKNOWN_FIELD:completion');
    expect(codeOf(() => validateCompletion({ ...good, domain: { ...good.domain, dnsName: 'not a domain' } }))).toBe('INVALID_FIELD:domain.dnsName');
  });
});

describe('signed requests', () => {
  const now = 1_780_000_000_000;
  const body = '{"seq":0}';
  const ts = String(now);
  const sign = (secret = 'secret', method = 'POST', path = '/p', time = ts, raw = body) => signRequest(secret, method, path, time, raw);
  const check = (over = {}) => verifySignature({ secret: 'secret', method: 'POST', path: '/p', timestamp: ts, signature: sign(), rawBody: body, now, ...over });
  it('accepts an intact request', () => {
    expect(check()).toEqual({ ok: true });
  });
  it('refuses a changed body, path, method or secret', () => {
    expect(check({ rawBody: '{"seq":1}' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ path: '/other' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ method: 'PUT' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ secret: 'other' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
  });
  it('refuses an old or future request and a malformed one', () => {
    expect(check({ now: now + MAX_REQUEST_AGE_MS + 1 })).toEqual({ ok: false, code: 'EXPIRED' });
    expect(check({ now: now - MAX_REQUEST_AGE_MS - 1 })).toEqual({ ok: false, code: 'EXPIRED' });
    expect(check({ timestamp: 'abc' })).toEqual({ ok: false, code: 'BAD_TIMESTAMP' });
    expect(check({ signature: 'short' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
  });
});

describe('resolveAdPrivileges', () => {
  it('finds direct members', () => {
    const out = resolveAdPrivileges([user(1)], [domainAdmins([guid(1)])]);
    expect(out).toEqual([expect.objectContaining({ userGuid: guid(1), key: 'DOMAIN_ADMINS', assignment: 'DIRECT', via: [], tier: 0 })]);
  });
  it('walks nested groups and states the path', () => {
    const inner = group(2, { name: 'Inner', memberGuids: [guid(1)] });
    const middle = group(3, { name: 'Middle', memberGuids: [inner.objectGuid] });
    const out = resolveAdPrivileges([user(1)], [domainAdmins([middle.objectGuid]), middle, inner]);
    expect(out[0]).toMatchObject({ assignment: 'NESTED', via: ['Middle', 'Inner'] });
  });
  it('survives a membership cycle', () => {
    const a = group(2, { name: 'A', memberGuids: [guid(1)] });
    const b = group(3, { name: 'B', memberGuids: [a.objectGuid] });
    a.memberGuids.push(b.objectGuid);
    const out = resolveAdPrivileges([user(1)], [domainAdmins([a.objectGuid]), a, b]);
    expect(out).toHaveLength(1);
  });
  it('sees a user whose primary group is sensitive, which the member attribute never shows', () => {
    const out = resolveAdPrivileges([user(1, { primaryGroupRid: 512 })], [domainAdmins([])]);
    expect(out[0]).toMatchObject({ assignment: 'PRIMARY_GROUP', key: 'DOMAIN_ADMINS' });
  });
  it('a non-sensitive group gives nothing, and an unknown member is ignored', () => {
    expect(resolveAdPrivileges([user(1)], [group(2, { memberGuids: [guid(1)] })])).toEqual([]);
    expect(resolveAdPrivileges([user(1)], [domainAdmins([guid(99)])])).toEqual([]);
  });
  it('handles a large volume', () => {
    const users = Array.from({ length: 20_000 }, (_, i) => user(i));
    const nested = group(2, { name: 'Big', memberGuids: users.slice(0, 3000).map((u) => u.objectGuid) });
    expect(resolveAdPrivileges(users, [domainAdmins([nested.objectGuid]), nested])).toHaveLength(3000);
  });
});

describe('service accounts and signals', () => {
  it('managed accounts are certain, an SPN only suggests', () => {
    expect(serviceAccountCertainty({ objectClass: 'gmsa', hasSpn: false })).toBe('CONFIRMED');
    expect(serviceAccountCertainty({ objectClass: 'user', hasSpn: true })).toBe('SUSPECTED');
    expect(serviceAccountCertainty({ objectClass: 'user', hasSpn: false })).toBe('NONE');
  });
  it('signals carry no secret', () => {
    expect(Object.keys(adSignals(user(1))).join()).not.toMatch(/hash|secret|^password$/i);
  });
});

describe('members that are not collected accounts (FUN-01)', () => {
  it('accepts the counts of agent 1.1.0, and defaults them to 0 for an older agent', () => {
    const withCounts = validateChunk({ seq: 0, groups: [group(1, { computerMembers: 2, otherMembers: 1, unresolvedMembers: 3 })] }).groups[0];
    expect([withCounts.computerMembers, withCounts.otherMembers, withCounts.unresolvedMembers]).toEqual([2, 1, 3]);
    const { computerMembers: _c, otherMembers: _o, unresolvedMembers: _u, ...older } = group(1);
    const fromOldAgent = validateChunk({ seq: 0, groups: [older] }).groups[0];
    expect([fromOldAgent.computerMembers, fromOldAgent.otherMembers, fromOldAgent.unresolvedMembers]).toEqual([0, 0, 0]);
  });
  it('refuses a count that is not a non-negative integer', () => {
    expect(codeOf(() => validateChunk({ seq: 0, groups: [group(1, { computerMembers: -1 })] }))).toBe('INVALID_FIELD:group.computerMembers');
    expect(codeOf(() => validateChunk({ seq: 0, groups: [{ ...group(1), unresolvedMembers: '3' }] }))).toBe('INVALID_FIELD:group.unresolvedMembers');
  });
  it('sums what each sensitive group holds through its nesting, each nested group once, cycles included', () => {
    const inner = group(2, { computerMembers: 1, unresolvedMembers: 1 });
    const middle = group(1, { otherMembers: 1, memberGuids: [inner.objectGuid] });
    inner.memberGuids = [middle.objectGuid]; // a legal cycle
    const da = { ...domainAdmins([middle.objectGuid, inner.objectGuid]), computerMembers: 1 };
    expect(sensitiveGroupGaps([da, middle, inner])).toEqual([{ key: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, computers: 2, others: 1, unresolved: 1 }]);
  });
  it('reports nothing for a sensitive group whose members are all collected accounts or groups', () => {
    expect(sensitiveGroupGaps([domainAdmins([user(1).objectGuid])])).toEqual([]);
  });
});

describe('upload limits (SEC-04)', () => {
  const limits = { runBytes: 1000, organizationPendingBytes: 1500 };
  it('accepts a chunk that fits in its run and in its organisation', () => {
    expect(uploadRefusal({ chunkBytes: 200, runBytes: 800, organizationBytes: 1300 }, limits)).toBeNull();
  });
  it('refuses a chunk past the run limit, then past the organisation limit', () => {
    expect(uploadRefusal({ chunkBytes: 201, runBytes: 800, organizationBytes: 0 }, limits)).toBe('RUN_TOO_LARGE');
    expect(uploadRefusal({ chunkBytes: 100, runBytes: 0, organizationBytes: 1401 }, limits)).toBe('ORGANIZATION_UPLOAD_QUOTA');
  });
  it('leaves room for a large SME domain and stays far below what would starve the API', () => {
    expect(UPLOAD_LIMITS.runBytes).toBeGreaterThanOrEqual(60 * 1024 * 1024);
    expect(UPLOAD_LIMITS.organizationPendingBytes).toBeGreaterThanOrEqual(UPLOAD_LIMITS.runBytes);
    expect(UPLOAD_LIMITS.organizationPendingBytes).toBeLessThanOrEqual(256 * 1024 * 1024);
  });
});

describe('protocol 2: Ed25519 signatures, no secret on Humely\'s side (SEC-03)', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { generateKeyPairSync, sign: edSign } = require('node:crypto') as typeof import('node:crypto');
  const pair = () => {
    const { publicKey, privateKey } = generateKeyPairSync('ed25519');
    return { publicKey: publicKey.export({ format: 'der', type: 'spki' }).toString('base64'), privateKey };
  };
  const agent = pair();
  const NOW = 1_800_000_000_000;
  const path = '/api/v1/sentinel/agent/heartbeat';
  const body = '{"agentVersion":"1.1.0"}';
  const signWith = (privateKey: ReturnType<typeof pair>['privateKey'], ts = String(NOW), raw = body, p = path) => edSign(null, Buffer.from(`POST\n${p}\n${ts}\n${require('node:crypto').createHash('sha256').update(raw).digest('hex')}`), privateKey).toString('base64url');
  const check = (over: Partial<Parameters<typeof verifyEd25519Signature>[0]> = {}) => verifyEd25519Signature({ publicKey: agent.publicKey, method: 'POST', path, timestamp: String(NOW), signature: signWith(agent.privateKey), rawBody: body, now: NOW, ...over });

  it('accepts the signature of the agent\'s own key over method, path, time and exact body', () => {
    expect(check()).toEqual({ ok: true });
  });
  it('refuses another key, a changed body or path, and an old timestamp', () => {
    expect(check({ signature: signWith(pair().privateKey) })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ rawBody: '{"agentVersion":"9"}' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ path: '/api/v1/sentinel/agent/runs' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ timestamp: String(NOW - MAX_REQUEST_AGE_MS - 1), signature: signWith(agent.privateKey, String(NOW - MAX_REQUEST_AGE_MS - 1)) })).toEqual({ ok: false, code: 'EXPIRED' });
  });
  it('refuses a malformed signature or key without throwing', () => {
    expect(check({ signature: 'abc' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
    expect(check({ publicKey: 'not-a-key' })).toEqual({ ok: false, code: 'BAD_SIGNATURE' });
  });
  it('only takes an Ed25519 public key', () => {
    expect(parseAgentPublicKey(agent.publicKey)).not.toBeNull();
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 }).publicKey.export({ format: 'der', type: 'spki' }).toString('base64');
    expect(parseAgentPublicKey(rsa)).toBeNull();
    for (const junk of [undefined, null, 42, '', 'x'.repeat(300), '!!!!']) expect(parseAgentPublicKey(junk)).toBeNull();
  });
});

describe('primary group nested in a sensitive group (FUN-05)', () => {
  it('a user whose primary group is nested in Domain Admins holds the privilege, with its path', () => {
    const nested = group(1200, { sid: 'S-1-5-21-1-2-3-1200', name: 'Tier0 Ops' });
    const pg = user(1, { primaryGroupRid: 1200 });
    const out = resolveAdPrivileges([pg], [domainAdmins([nested.objectGuid]), nested]);
    expect(out).toEqual([{ userGuid: pg.objectGuid, key: 'DOMAIN_ADMINS', name: 'Domain Admins', tier: 0, assignment: 'PRIMARY_GROUP', via: ['Tier0 Ops'] }]);
  });
  it('Domain Users (513) as primary group is never a privilege, even nested', () => {
    const domainUsers = group(513, { sid: 'S-1-5-21-1-2-3-513', name: 'Domain Users' });
    expect(resolveAdPrivileges([user(1)], [domainAdmins([domainUsers.objectGuid]), domainUsers]).filter((p) => p.assignment === 'PRIMARY_GROUP')).toEqual([]);
  });
});

describe('account flags, expiry, domain policy and new groups (FUN-06, FUN-07)', () => {
  it('accepts the new account fields and keeps an absent one absent (unknown), never false', () => {
    const full = validateChunk({ seq: 0, users: [user(1, { accountExpires: '2030-01-01T00:00:00Z', reversibleEncryption: true, desOnly: false, notDelegated: true })] }).users[0];
    expect(full).toMatchObject({ accountExpires: '2030-01-01T00:00:00.000Z', reversibleEncryption: true, desOnly: false, notDelegated: true });
    const old = validateChunk({ seq: 0, users: [user(1)] }).users[0];
    expect('reversibleEncryption' in old || 'notDelegated' in old || 'accountExpires' in old).toBe(false);
    expect(adSignals(old)).not.toHaveProperty('notDelegated');
    expect(codeOf(() => validateChunk({ seq: 0, users: [{ ...user(1), desOnly: 'yes' }] }))).toBe('INVALID_FIELD:user.desOnly');
  });
  it('an account past its expiry date is not enabled; one that expires later, or never, is', () => {
    const now = new Date('2026-06-15T00:00:00Z');
    expect(effectivelyEnabled({ enabled: true, accountExpires: '2026-01-01T00:00:00.000Z' }, now)).toBe(false);
    expect(effectivelyEnabled({ enabled: true, accountExpires: '2027-01-01T00:00:00.000Z' }, now)).toBe(true);
    expect(effectivelyEnabled({ enabled: true, accountExpires: null }, now)).toBe(true);
    expect(effectivelyEnabled({ enabled: false }, now)).toBe(false);
  });
  it('reads the domain policy, bounded, and refuses anything else in it', () => {
    const policy = { minPwdLength: 7, pwdHistoryLength: 24, maxPwdAgeDays: 42, lockoutThreshold: 0, complexity: true, reversibleEncryption: false, machineAccountQuota: 10 };
    expect(validateCompletion({ domain: { dnsName: 'corp.example', policy }, totals: { users: 1, groups: 0, chunks: 1 }, complete: { users: true, groups: true } }).domain.policy).toEqual(policy);
    expect(codeOf(() => validateCompletion({ domain: { dnsName: 'corp.example', policy: { ...policy, secret: 1 } }, totals: { users: 1, groups: 0, chunks: 1 }, complete: { users: true, groups: true } }))).toBe('UNKNOWN_FIELD:domain.policy');
    expect(codeOf(() => validateCompletion({ domain: { dnsName: 'corp.example', policy: { ...policy, minPwdLength: -1 } }, totals: { users: 1, groups: 0, chunks: 1 }, complete: { users: true, groups: true } }))).toBe('INVALID_FIELD:domain.policy.minPwdLength');
  });
  it('Protected Users is read for its members, never as a privilege', () => {
    const pu = group(525, { sid: 'S-1-5-21-1-2-3-525', name: 'Protected Users', sensitiveKey: 'PROTECTED_USERS', memberGuids: [user(1).objectGuid] });
    expect(resolveAdPrivileges([user(1)], [pu])).toEqual([]);
    expect([...(protectedUsersMembers([pu]) ?? [])]).toEqual([user(1).objectGuid]);
    expect(protectedUsersMembers([])).toBeNull();
    expect(adSignals(user(1), protectedUsersMembers([pu]))).toMatchObject({ protectedUsers: true });
  });
  it('domain controllers in their own group are no anomaly; in Domain Admins they are', () => {
    const dcs = group(516, { sid: 'S-1-5-21-1-2-3-516', name: 'Domain Controllers', sensitiveKey: 'DOMAIN_CONTROLLERS', computerMembers: 3 });
    expect(sensitiveGroupGaps([dcs])).toEqual([]);
    expect(sensitiveGroupGaps([{ ...domainAdmins([]), computerMembers: 1 }])[0].computers).toBe(1);
  });
});
