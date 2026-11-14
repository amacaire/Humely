import { decidePermissionAccess, type PermissionSession } from './permissions-guard-rules';

const session = (overrides: Partial<PermissionSession> = {}): PermissionSession => ({
  role: 'ANALYST',
  grants: [],
  revokes: [],
  isPlatformAdmin: false,
  ...overrides,
});

describe('decidePermissionAccess', () => {
  it('denies by default a route that declares no permission and no exemption, whatever the role — an omission is a bug, never an opening', () => {
    for (const role of ['ANALYST', 'ADMIN', 'OWNER'] as const) {
      expect(decidePermissionAccess(undefined, session({ role }))).toEqual({ allowed: false, missing: [], shouldLogDenial: false, undeclared: true });
      expect(decidePermissionAccess([], session({ role }))).toEqual({ allowed: false, missing: [], shouldLogDenial: false, undeclared: true });
    }
  });

  it('allows a route that declares an explicit exemption (AnyMember / AuthorizedInHandler), regardless of role', () => {
    expect(decidePermissionAccess(undefined, session(), true)).toEqual({ allowed: true });
    expect(decidePermissionAccess([], session({ role: 'ANALYST' }), true)).toEqual({ allowed: true });
  });

  it('an exemption never relaxes a route that DOES require a permission', () => {
    expect(decidePermissionAccess(['campaigns.create'], session({ role: 'ANALYST' }), true)).toMatchObject({ allowed: false, missing: ['campaigns.create'] });
  });

  it('a custom role holding only training.view reaches nothing but training (the "Formation Only" case)', () => {
    const formationOnly = session({ role: 'ANALYST', customRolePermissions: ['training.view'] });
    expect(decidePermissionAccess(['training.view'], formationOnly)).toEqual({ allowed: true });
    for (const key of ['campaigns.view', 'employees.view', 'reports.view', 'analytics.view', 'programs.view', 'templates.view', 'users.view', 'organization.settings.manage', 'risk.view']) {
      expect(decidePermissionAccess([key], formationOnly)).toMatchObject({ allowed: false });
    }
  });

  it('an unknown permission key is a refusal, never an opening', () => {
    expect(decidePermissionAccess(['no.such.key'], session({ role: 'OWNER' }))).toMatchObject({ allowed: false, missing: ['no.such.key'] });
  });

  it('allows a platform admin through even with a null role and a required key no one holds', () => {
    const decision = decidePermissionAccess(['administration.permissions.manage'], session({ role: null, isPlatformAdmin: true }));
    expect(decision).toEqual({ allowed: true });
  });

  it('the platform-admin bypass wins even over an empty/absent required list and a missing exemption — same code path, not a special case', () => {
    expect(decidePermissionAccess(undefined, session({ isPlatformAdmin: true, role: null }))).toEqual({ allowed: true });
  });

  it('allows when the role default alone covers every required key', () => {
    const decision = decidePermissionAccess(['campaigns.view', 'reports.view'], session({ role: 'ANALYST' }));
    expect(decision).toEqual({ allowed: true });
  });

  it('denies a routine business permission the role does not default to, without flagging it for audit', () => {
    const decision = decidePermissionAccess(['campaigns.create'], session({ role: 'ANALYST' }));
    expect(decision).toEqual({ allowed: false, missing: ['campaigns.create'], shouldLogDenial: false });
  });

  it('escalation case: denies an administration.* key the role never defaults to, and flags it for audit', () => {
    const decision = decidePermissionAccess(['administration.roles.manage'], session({ role: 'ADMIN' }));
    expect(decision).toEqual({ allowed: false, missing: ['administration.roles.manage'], shouldLogDenial: true });
  });

  it('escalation case: an explicit grant lets ADMIN pass a check for an administration.* key', () => {
    const decision = decidePermissionAccess(
      ['administration.roles.manage'],
      session({ role: 'ADMIN', grants: ['administration.roles.manage'] }),
    );
    expect(decision).toEqual({ allowed: true });
  });

  it('revocation case: a revoke blocks access to a key that would otherwise be a role default (OWNER)', () => {
    const decision = decidePermissionAccess(['campaigns.view'], session({ role: 'OWNER', revokes: ['campaigns.view'] }));
    expect(decision).toEqual({ allowed: false, missing: ['campaigns.view'], shouldLogDenial: false });
  });

  it('revocation case: a revoke wins over a grant for the same key, denying access', () => {
    const decision = decidePermissionAccess(
      ['administration.roles.manage'],
      session({ role: 'ADMIN', grants: ['administration.roles.manage'], revokes: ['administration.roles.manage'] }),
    );
    expect(decision).toEqual({ allowed: false, missing: ['administration.roles.manage'], shouldLogDenial: true });
  });

  it('lists every missing key, not just the first, when several required keys are absent', () => {
    const decision = decidePermissionAccess(
      ['campaigns.create', 'administration.roles.manage', 'smtp.edit'],
      session({ role: 'ANALYST' }),
    );
    expect(decision).toEqual({
      allowed: false,
      missing: ['campaigns.create', 'administration.roles.manage', 'smtp.edit'],
      shouldLogDenial: true, // flagged because at least one missing key is administration.*
    });
  });

  it('allows when some required keys come from role defaults and others from grants', () => {
    const decision = decidePermissionAccess(
      ['campaigns.view', 'campaigns.create'],
      session({ role: 'ANALYST', grants: ['campaigns.create'] }),
    );
    expect(decision).toEqual({ allowed: true });
  });

  it('a platform admin with no role at all still passes a permission check (cross-tenant bypass is role-independent)', () => {
    const decision = decidePermissionAccess(['administration.permissions.manage', 'campaigns.create'], session({ role: null, isPlatformAdmin: true }));
    expect(decision).toEqual({ allowed: true });
  });

  describe('custom role baseline (docs/audits/permissions-audit.md §J action #16)', () => {
    it('denies an ANALYST default key when the custom role baseline omits it, even though the role itself would normally grant it', () => {
      const decision = decidePermissionAccess(['campaigns.view'], session({ role: 'ANALYST', customRolePermissions: ['employees.view'] }));
      expect(decision).toEqual({ allowed: false, missing: ['campaigns.view'], shouldLogDenial: false });
    });
    it('allows a key the custom role baseline grants, that the plain ANALYST default never would', () => {
      const decision = decidePermissionAccess(['employees.view'], session({ role: 'ANALYST', customRolePermissions: ['employees.view'] }));
      expect(decision).toEqual({ allowed: true });
    });
  });
});
