import { adSignals, AdPayloadError, MAX_OBJECTS_PER_CHUNK, MAX_REQUEST_AGE_MS, resolveAdPrivileges, serviceAccountCertainty, signRequest, validateChunk, validateCompletion, verifySignature, type AdGroupPayload, type AdUserPayload } from './ad-protocol';

const guid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const user = (n: number, over: Partial<AdUserPayload> = {}): AdUserPayload => ({ objectGuid: guid(n), sid: `S-1-5-21-1-2-3-${1000 + n}`, samAccountName: `u${n}`, userPrincipalName: `u${n}@corp.example`, displayName: `User ${n}`, enabled: true, objectClass: 'user', whenCreated: '2020-01-01T00:00:00.000Z', lastLogonTimestamp: '2026-01-01T00:00:00.000Z', pwdLastSet: null, primaryGroupRid: 513, passwordNeverExpires: false, passwordNotRequired: false, unconstrainedDelegation: false, constrainedDelegation: false, preAuthNotRequired: false, hasSpn: false, adminCount: false, ...over });
const group = (n: number, over: Partial<AdGroupPayload> = {}): AdGroupPayload => ({ objectGuid: `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`, sid: `S-1-5-21-1-2-3-${5000 + n}`, name: `Group ${n}`, sensitiveKey: null, memberGuids: [], foreignMembers: 0, ...over });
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
