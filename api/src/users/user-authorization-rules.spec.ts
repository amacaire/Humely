import { accountTakeoverViolation, customRoleAssignmentViolation, elevatedRemovalViolation, lastOwnerViolation, permissionEditViolation, roleChangeViolation, sameScope, scopeAssignmentViolation, selfTargetViolation, type ActingUser } from './user-authorization-rules';

describe('sameScope', () => {
  it('treats two unrestricted scopes as equal, and unrestricted vs restricted as different', () => {
    expect(sameScope(null, null)).toBe(true);
    expect(sameScope(null, [])).toBe(false);
    expect(sameScope([], null)).toBe(false);
  });
  it('compares group sets regardless of order', () => {
    expect(sameScope(['a', 'b'], ['b', 'a'])).toBe(true);
    expect(sameScope(['a'], ['a', 'b'])).toBe(false);
  });
});

describe('scopeAssignmentViolation (docs/audits/permissions-audit.md §J action #17)', () => {
  it('lets an unrestricted actor set any scope, including unrestricted', () => {
    expect(scopeAssignmentViolation(null, null)).toBeNull();
    expect(scopeAssignmentViolation(null, ['g1'])).toBeNull();
  });
  it('escalation case: a scoped actor cannot hand out unrestricted access', () => {
    expect(scopeAssignmentViolation(['g1'], null)).not.toBeNull();
  });
  it('escalation case: a scoped actor cannot hand out a group outside their own scope', () => {
    expect(scopeAssignmentViolation(['g1'], ['g1', 'g2'])).not.toBeNull();
  });
  it('allows a scoped actor to assign a subset of their own scope, or nothing at all', () => {
    expect(scopeAssignmentViolation(['g1', 'g2'], ['g2'])).toBeNull();
    expect(scopeAssignmentViolation(['g1'], [])).toBeNull();
  });
});

const owner: ActingUser = { sub: 'owner-1', email: 'owner@example.com', role: 'OWNER', permissions: ['administration.roles.manage', 'administration.permissions.manage', 'users.edit', 'campaigns.view'] };
// An ADMIN delegated only "administration.permissions.manage" — the exact scenario the design
// comment in permissions.ts describes as the intended use of that permission, narrowly.
const permissionsManager: ActingUser = { sub: 'admin-1', email: 'admin1@example.com', role: 'ADMIN', permissions: ['administration.permissions.manage', 'users.edit', 'campaigns.view', 'campaigns.delete'] };
const plainAdmin: ActingUser = { sub: 'admin-2', email: 'admin2@example.com', role: 'ADMIN', permissions: ['users.edit', 'campaigns.view'] };

describe('selfTargetViolation', () => {
  it('blocks a user changing their own role', () => {
    expect(selfTargetViolation('u1', 'u1', true, false, false)).not.toBeNull();
  });
  it('blocks a user changing their own active status', () => {
    expect(selfTargetViolation('u1', 'u1', false, true, false)).not.toBeNull();
  });
  it('blocks a user changing their own custom permissions (the gap that made SEC-1 exploitable)', () => {
    expect(selfTargetViolation('u1', 'u1', false, false, true)).not.toBeNull();
  });
  it('allows a user to edit someone else', () => {
    expect(selfTargetViolation('u1', 'u2', true, true, true)).toBeNull();
  });
  it('allows a no-op update of one\'s own profile (no role/active/permission change)', () => {
    expect(selfTargetViolation('u1', 'u1', false, false, false)).toBeNull();
  });
});

describe('roleChangeViolation', () => {
  it('requires administration.roles.manage to assign OWNER', () => {
    expect(roleChangeViolation(plainAdmin, 'OWNER')).not.toBeNull();
    expect(roleChangeViolation(owner, 'OWNER')).toBeNull();
  });
  it('requires administration.roles.manage to assign ADMIN', () => {
    expect(roleChangeViolation(plainAdmin, 'ADMIN')).not.toBeNull();
  });
  it('does not gate assigning ANALYST (an invitation, or a change between non-elevated roles)', () => {
    expect(roleChangeViolation(plainAdmin, 'ANALYST')).toBeNull();
    expect(roleChangeViolation(plainAdmin, 'ANALYST', 'ANALYST')).toBeNull();
  });
  it('requires administration.roles.manage to take the ADMIN or OWNER role away (rule of 2026-12-11)', () => {
    expect(roleChangeViolation(plainAdmin, 'ANALYST', 'ADMIN')).toMatch(/retirer/);
    expect(roleChangeViolation(plainAdmin, 'ADMIN', 'OWNER')).not.toBeNull();
    expect(roleChangeViolation(owner, 'ANALYST', 'ADMIN')).toBeNull();
  });
});

describe('elevatedRemovalViolation', () => {
  it('requires administration.roles.manage to remove an ADMIN or an OWNER, not an ANALYST', () => {
    expect(elevatedRemovalViolation(plainAdmin, 'ADMIN')).not.toBeNull();
    expect(elevatedRemovalViolation(plainAdmin, 'OWNER')).not.toBeNull();
    expect(elevatedRemovalViolation(plainAdmin, 'ANALYST')).toBeNull();
    expect(elevatedRemovalViolation(owner, 'ADMIN')).toBeNull();
  });
});

describe('permissionEditViolation — the escalation-via-delegation fix (docs/audits/permissions-audit.md §C SEC-1/SEC-5)', () => {
  it('no-ops when nothing is granted or revoked', () => {
    expect(permissionEditViolation(plainAdmin, [], [])).toBeNull();
    expect(permissionEditViolation(plainAdmin, undefined, undefined)).toBeNull();
  });

  it('blocks anyone without administration.permissions.manage from touching permissions at all', () => {
    expect(permissionEditViolation(plainAdmin, ['campaigns.view'])).not.toBeNull();
  });

  it('SEC-1: blocks a permissions-manager from granting a key they do not themselves hold — this is the exact self-escalation path (grant administration.roles.manage to self, then promote anyone to OWNER)', () => {
    const violation = permissionEditViolation(permissionsManager, ['administration.roles.manage']);
    expect(violation).not.toBeNull();
    expect(violation).toContain('administration.roles.manage');
  });

  it('SEC-5: blocks a permissions-manager from granting that same out-of-scope key to a DIFFERENT (even more privileged) target — the escalation is blocked regardless of who the target is', () => {
    expect(permissionEditViolation(permissionsManager, ['administration.roles.manage'])).not.toBeNull();
  });

  it('allows a permissions-manager to grant a key they themselves already hold', () => {
    expect(permissionEditViolation(permissionsManager, ['campaigns.delete'])).toBeNull();
  });

  it('allows a permissions-manager to revoke a key they themselves already hold', () => {
    expect(permissionEditViolation(permissionsManager, undefined, ['campaigns.view'])).toBeNull();
  });

  it('blocks revoking a key the actor does not themselves hold', () => {
    expect(permissionEditViolation(permissionsManager, undefined, ['administration.roles.manage'])).not.toBeNull();
  });

  it('never restricts OWNER, who holds every key', () => {
    expect(permissionEditViolation(owner, ['administration.roles.manage', 'administration.permissions.manage'])).toBeNull();
  });

  it('reports every out-of-scope key, not just the first', () => {
    const violation = permissionEditViolation(permissionsManager, ['administration.roles.manage', 'risk.manage']);
    expect(violation).toContain('administration.roles.manage');
    expect(violation).toContain('risk.manage');
  });
});

describe('lastOwnerViolation (docs/audits/permissions-audit.md §C SEC-2)', () => {
  it('blocks removing OWNER status when no other active OWNER remains', () => {
    expect(lastOwnerViolation(true, 0)).not.toBeNull();
  });
  it('allows it when at least one other active OWNER remains', () => {
    expect(lastOwnerViolation(true, 1)).toBeNull();
    expect(lastOwnerViolation(true, 5)).toBeNull();
  });
  it('never blocks an action that does not remove OWNER status, regardless of the count', () => {
    expect(lastOwnerViolation(false, 0)).toBeNull();
  });
});

describe('customRoleAssignmentViolation (docs/audits/permissions-audit.md §J action #16)', () => {
  it('blocks assigning a custom role to an OWNER or ADMIN membership', () => {
    expect(customRoleAssignmentViolation('OWNER', 'role-1')).not.toBeNull();
    expect(customRoleAssignmentViolation('ADMIN', 'role-1')).not.toBeNull();
  });
  it('allows assigning a custom role to an ANALYST membership', () => {
    expect(customRoleAssignmentViolation('ANALYST', 'role-1')).toBeNull();
  });
  it('never blocks when no custom role is being set (null or undefined), regardless of role', () => {
    expect(customRoleAssignmentViolation('OWNER', null)).toBeNull();
    expect(customRoleAssignmentViolation('ADMIN', undefined)).toBeNull();
    expect(customRoleAssignmentViolation('ANALYST', null)).toBeNull();
  });
});

describe('accountTakeoverViolation (changing a member\'s sign-in address)', () => {
  const admin = ['users.view', 'users.edit', 'users.create'];
  it('refuses when the account holds a key the actor lacks — the escalation the audit reproduced', () => {
    expect(accountTakeoverViolation(admin, [...admin, 'administration.roles.manage'], null, null)).toMatch(/administration\.roles\.manage/);
  });
  it('allows a peer holding the same keys, or more', () => {
    expect(accountTakeoverViolation(admin, admin, null, null)).toBeNull();
    expect(accountTakeoverViolation([...admin, 'billing.manage'], admin, null, null)).toBeNull();
  });
  it('refuses a scoped actor over an account that sees the whole organisation or other groups', () => {
    expect(accountTakeoverViolation(admin, admin, ['g1'], null)).toMatch(/périmètre/);
    expect(accountTakeoverViolation(admin, admin, ['g1'], ['g2'])).toMatch(/périmètre/);
    expect(accountTakeoverViolation(admin, admin, ['g1', 'g2'], ['g2'])).toBeNull();
  });
});
