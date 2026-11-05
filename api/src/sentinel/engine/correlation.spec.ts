import { correlate, guidFromImmutableId } from './correlation';
import { adUser, cloudUser } from './fixtures';

const GUID = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
// The same GUID, base64 of its .NET (little-endian) bytes.
const ANCHOR = Buffer.from('e004253f894fd3419a0c0305e82c3301', 'hex').toString('base64');

describe('source anchor', () => {
  it('decodes onPremisesImmutableId to the AD objectGUID', () => {
    expect(guidFromImmutableId(ANCHOR)).toBe(GUID);
  });
  it('refuses anything that is not a binary GUID (a custom anchor such as an employee number)', () => {
    expect(guidFromImmutableId('E12345')).toBeNull();
    expect(guidFromImmutableId(null)).toBeNull();
  });
});

describe('correlate', () => {
  it('confirms on the source anchor', () => {
    const local = adUser({ sourceObjectId: GUID });
    const cloud = cloudUser({ immutableId: ANCHOR, syncedFromOnPrem: true });
    const { pairs } = correlate([cloud], [local], ['corp.example']);
    expect(pairs[0]).toMatchObject({ status: 'CONFIRMED', method: 'SOURCE_ANCHOR', localIdentityId: local.id });
  });
  it('confirms on the SID', () => {
    const local = adUser();
    const cloud = cloudUser({ sid: local.sid, syncedFromOnPrem: true });
    expect(correlate([cloud], [local], ['corp.example']).pairs[0]).toMatchObject({ status: 'CONFIRMED', method: 'SID' });
  });
  it('identifiers that contradict each other are ambiguous, not merged', () => {
    const a = adUser({ sourceObjectId: GUID });
    const b = adUser();
    const cloud = cloudUser({ immutableId: ANCHOR, sid: b.sid, syncedFromOnPrem: true });
    const { pairs } = correlate([cloud], [a, b], ['corp.example']);
    expect(pairs.map((p) => p.status)).toEqual(['AMBIGUOUS', 'AMBIGUOUS']);
  });
  it('the same UPN alone is at most probable, on a synced account', () => {
    const local = adUser({ principalName: 'Jean@corp.example' });
    const synced = cloudUser({ principalName: 'jean@corp.example', syncedFromOnPrem: true });
    expect(correlate([synced], [local], ['corp.example']).pairs[0]).toMatchObject({ status: 'PROBABLE', method: 'SAME_UPN_SYNCED' });
  });
  it('the same UPN on a cloud-only account is ambiguous', () => {
    const local = adUser({ principalName: 'jean@corp.example' });
    const cloudOnly = cloudUser({ principalName: 'jean@corp.example', syncedFromOnPrem: false });
    expect(correlate([cloudOnly], [local], ['corp.example']).pairs[0]).toMatchObject({ status: 'AMBIGUOUS', method: 'SAME_UPN_NOT_SYNCED' });
  });
  it('several local accounts with the UPN are ambiguous, never picked from', () => {
    const cloud = cloudUser({ principalName: 'jean@corp.example', syncedFromOnPrem: true });
    const { pairs } = correlate([cloud], [adUser({ principalName: 'jean@corp.example' }), adUser({ principalName: 'jean@corp.example' })], ['corp.example']);
    expect(pairs.every((p) => p.status === 'AMBIGUOUS')).toBe(true);
    expect(pairs).toHaveLength(2);
  });
  it('never pairs on a display name', () => {
    const local = adUser({ displayName: 'Jean Dupont' });
    const cloud = cloudUser({ displayName: 'Jean Dupont', syncedFromOnPrem: false });
    expect(correlate([cloud], [local], ['corp.example']).pairs).toEqual([]);
  });
  it('a synced account without counterpart is uncorrelated in a collected domain, out of scope otherwise', () => {
    const inScope = cloudUser({ syncedFromOnPrem: true, onPremDomain: 'corp.example' });
    const elsewhere = cloudUser({ syncedFromOnPrem: true, onPremDomain: 'other.example' });
    const out = correlate([inScope, elsewhere], [], ['corp.example']);
    expect(out.uncorrelatedCloud).toEqual([inScope.id]);
    expect(out.outOfScopeCloud).toEqual([elsewhere.id]);
  });
  it('a cloud-only account without counterpart is not an inconsistency', () => {
    expect(correlate([cloudUser()], [], ['corp.example']).uncorrelatedCloud).toEqual([]);
  });
  it('an administrator can confirm a pair without evidence, and it holds', () => {
    const local = adUser();
    const cloud = cloudUser({ syncedFromOnPrem: true, onPremDomain: 'corp.example' });
    const out = correlate([cloud], [local], ['corp.example'], [{ cloudIdentityId: cloud.id, localIdentityId: local.id, adminDecision: 'CONFIRMED' }]);
    expect(out.pairs[0]).toMatchObject({ status: 'CONFIRMED', method: 'ADMIN_DECISION', adminDecision: 'CONFIRMED' });
    expect(out.uncorrelatedCloud).toEqual([]);
  });
  it('an administrator can reject a pair, and it does not come back', () => {
    const local = adUser();
    const cloud = cloudUser({ sid: local.sid, syncedFromOnPrem: true });
    const out = correlate([cloud], [local], ['corp.example'], [{ cloudIdentityId: cloud.id, localIdentityId: local.id, adminDecision: 'REJECTED' }]);
    expect(out.pairs.find((p) => p.status === 'CONFIRMED')).toBeUndefined();
    expect(out.pairs.find((p) => p.status === 'REJECTED')).toBeDefined();
  });
  it('ignores accounts no longer in their source', () => {
    const local = adUser({ missingSince: new Date() });
    const cloud = cloudUser({ sid: local.sid });
    expect(correlate([cloud], [local], []).pairs).toEqual([]);
  });
});
