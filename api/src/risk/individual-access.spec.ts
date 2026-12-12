import { individualAccessOf, withinScope } from './individual-access';

describe('individualAccessOf (audit 2026-12-10)', () => {
  it('a reader without the individual permission sees no named data and no exact small count', () => {
    expect(individualAccessOf({ hasIndividualPermission: false, isPlatformAdmin: false, scopedIds: null })).toEqual({ canSeeIndividuals: false, scopedIds: null, exactCounts: false });
  });

  it('a reader with the individual permission and no group scope sees everybody and exact counts', () => {
    expect(individualAccessOf({ hasIndividualPermission: true, isPlatformAdmin: false, scopedIds: null })).toEqual({ canSeeIndividuals: true, scopedIds: null, exactCounts: true });
  });

  it('a reader limited to some groups sees the people of those groups, never exact counts about the whole organisation', () => {
    expect(individualAccessOf({ hasIndividualPermission: true, isPlatformAdmin: false, scopedIds: ['a', 'b'] })).toEqual({ canSeeIndividuals: true, scopedIds: ['a', 'b'], exactCounts: false });
  });

  it('an empty scope means « nobody », never « everybody »', () => {
    const access = individualAccessOf({ hasIndividualPermission: true, isPlatformAdmin: false, scopedIds: [] });
    expect(access.scopedIds).toEqual([]);
    expect(access.exactCounts).toBe(false);
  });

  it('the Humely staff (platform admin) is not limited by a membership scope', () => {
    expect(individualAccessOf({ hasIndividualPermission: false, isPlatformAdmin: true, scopedIds: ['a'] })).toEqual({ canSeeIndividuals: true, scopedIds: null, exactCounts: true });
  });
});

describe('withinScope', () => {
  const rows = [{ employeeId: 'a', n: 1 }, { employeeId: 'b', n: 2 }, { employeeId: 'c', n: 3 }];

  it('keeps every row without a scope', () => {
    expect(withinScope(rows, null)).toEqual(rows);
  });

  it('keeps only the people of the scope', () => {
    expect(withinScope(rows, ['c', 'a']).map((r) => r.employeeId)).toEqual(['a', 'c']);
  });

  it('keeps nothing for an empty scope', () => {
    expect(withinScope(rows, [])).toEqual([]);
  });
});
