import { describe, expect, it } from 'vitest';
import { PAGE_SIZE, buildList, canActOn, mayEndElevated, paginate, parseEmails, type InvitationRow, type MemberRow } from './members';

const member = (id: string, name: string, role: MemberRow['role'] = 'ANALYST'): MemberRow => ({ id, name, email: `${id}@example.com`, role, customRoleId: null });
const invitation = (id: string, state: InvitationRow['state']): InvitationRow => ({ id, email: `${id}@example.com`, role: 'ANALYST', customRoleId: null, state, invitedByName: 'X', expiresAt: '', lastSentAt: '', sendCount: 1, canResend: true });

describe('canActOn — the interface mirrors the API hierarchy', () => {
  it('an ADMIN never acts on an OWNER; peers and lower ranks are fine', () => {
    expect(canActOn('ADMIN', 'OWNER')).toBe(false);
    expect(canActOn('ADMIN', 'ADMIN')).toBe(true);
    expect(canActOn('ADMIN', 'ANALYST')).toBe(true);
    expect(canActOn('OWNER', 'OWNER')).toBe(true);
    expect(canActOn('ANALYST', 'ADMIN')).toBe(false);
  });
  it('an unknown role acts on nobody', () => {
    expect(canActOn(undefined, 'ANALYST')).toBe(false);
  });
});

describe('buildList', () => {
  const members = [member('anne', 'Anne Durand'), member('bob', 'Bob Martin', 'ADMIN')];
  const invitations = [invitation('new1', 'PENDING'), invitation('old1', 'EXPIRED')];
  it('lists members then every open or expired invitation', () => {
    expect(buildList(members, invitations, '', 'ALL').map((e) => e.key)).toEqual(['anne', 'bob', 'inv-new1', 'inv-old1']);
  });
  it('filters by status', () => {
    expect(buildList(members, invitations, '', 'MEMBERS').map((e) => e.key)).toEqual(['anne', 'bob']);
    expect(buildList(members, invitations, '', 'PENDING').map((e) => e.key)).toEqual(['inv-new1']);
    expect(buildList(members, invitations, '', 'EXPIRED').map((e) => e.key)).toEqual(['inv-old1']);
  });
  it('searches names and addresses, case-insensitively, in both kinds', () => {
    expect(buildList(members, invitations, 'DURAND', 'ALL').map((e) => e.key)).toEqual(['anne']);
    expect(buildList(members, invitations, 'new1@', 'ALL').map((e) => e.key)).toEqual(['inv-new1']);
  });
});

describe('paginate', () => {
  const items = Array.from({ length: PAGE_SIZE * 2 + 3 }, (_, i) => i);
  it('cuts pages and clamps the requested one', () => {
    expect(paginate(items, 1).items).toHaveLength(PAGE_SIZE);
    expect(paginate(items, 3).items).toHaveLength(3);
    expect(paginate(items, 99).page).toBe(3);
    expect(paginate(items, 0).page).toBe(1);
    expect(paginate([], 1)).toEqual({ items: [], page: 1, pages: 1 });
  });
});

describe('parseEmails', () => {
  it('reads lines, commas, semicolons and spaces; de-duplicates; keeps the invalid apart', () => {
    expect(parseEmails('A@x.fr, b@x.fr;\nc@x.fr a@x.fr oops <d@x.fr>')).toEqual({ valid: ['a@x.fr', 'b@x.fr', 'c@x.fr', 'd@x.fr'], invalid: ['oops'] });
  });
  it('an empty paste gives nothing', () => {
    expect(parseEmails('  \n ')).toEqual({ valid: [], invalid: [] });
  });
});

describe('buildList by role', () => {
  const members = [
    { id: 'a', email: 'a@x.fr', name: 'Ana', role: 'OWNER' as const, customRoleId: null },
    { id: 'b', email: 'b@x.fr', name: 'Bob', role: 'ANALYST' as const, customRoleId: null },
    { id: 'c', email: 'c@x.fr', name: 'Cléo', role: 'ANALYST' as const, customRoleId: 'r1' },
  ];
  const invitations = [{ id: 'i1', email: 'new@x.fr', role: 'ANALYST' as const, customRoleId: 'r1', state: 'PENDING' as const, invitedByName: 'Ana', expiresAt: '2030-01-01', lastSentAt: '2030-01-01', sendCount: 1, canResend: true }];
  it('keeps a system role apart from a custom role stored as an analyst', () => {
    expect(buildList(members, [], '', 'ALL', 'ANALYST').map((e) => e.key)).toEqual(['b']);
    expect(buildList(members, invitations, '', 'ALL', 'custom:r1').map((e) => e.key)).toEqual(['c', 'inv-i1']);
  });
  it('combines with the search and the status', () => {
    expect(buildList(members, invitations, 'new', 'ALL', 'custom:r1').map((e) => e.key)).toEqual(['inv-i1']);
    expect(buildList(members, invitations, '', 'MEMBERS', 'custom:r1').map((e) => e.key)).toEqual(['c']);
  });
});

describe('mayEndElevated — demoting or removing an ADMIN or OWNER needs « Gérer les rôles »', () => {
  it('lets anyone allowed act on an ANALYST', () => {
    expect(mayEndElevated('ANALYST', false)).toBe(true);
  });
  it('requires the key for an ADMIN or an OWNER', () => {
    expect(mayEndElevated('ADMIN', false)).toBe(false);
    expect(mayEndElevated('OWNER', false)).toBe(false);
    expect(mayEndElevated('ADMIN', true)).toBe(true);
  });
});
