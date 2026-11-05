import { ALL_PERMISSION_KEYS, ROLE_DEFAULT_PERMISSIONS, effectivePermissions, hasPermission, isValidPermissionKey } from './permissions';

describe('ROLE_DEFAULT_PERMISSIONS', () => {
  it('gives OWNER every permission key in the catalog', () => {
    expect(new Set(ROLE_DEFAULT_PERMISSIONS.OWNER)).toEqual(new Set(ALL_PERMISSION_KEYS));
  });

  it('excludes the whole administration.* family and programs.automate from ADMIN by default', () => {
    expect(ROLE_DEFAULT_PERMISSIONS.ADMIN.some((key) => key.startsWith('administration.'))).toBe(false);
    expect(ROLE_DEFAULT_PERMISSIONS.ADMIN).not.toContain('programs.automate');
  });

  it('gives ADMIN every other catalog key', () => {
    const expected = ALL_PERMISSION_KEYS.filter((k) => !k.startsWith('administration.') && k !== 'programs.automate' && k !== 'sentinel.admin');
    expect(new Set(ROLE_DEFAULT_PERMISSIONS.ADMIN)).toEqual(new Set(expected));
  });

  it('keeps Sentinel from ANALYST entirely, and its administration from ADMIN', () => {
    expect(ROLE_DEFAULT_PERMISSIONS.ANALYST.filter((key) => key.startsWith('sentinel.'))).toEqual([]);
    expect(ROLE_DEFAULT_PERMISSIONS.ADMIN).not.toContain('sentinel.admin');
    expect(ROLE_DEFAULT_PERMISSIONS.ADMIN).toContain('sentinel.connections.manage');
    expect(ROLE_DEFAULT_PERMISSIONS.OWNER).toContain('sentinel.admin');
  });

  it('keeps ANALYST read-mostly: no create/manage/edit/delete/launch keys', () => {
    const mutating = ROLE_DEFAULT_PERMISSIONS.ANALYST.filter((key) =>
      /\.(create|manage|edit|edit_own|edit_org|delete|launch|automate|activate|export)$/.test(key),
    );
    expect(mutating).toEqual([]);
  });
});

describe('isValidPermissionKey', () => {
  it('accepts every catalog key', () => {
    for (const key of ALL_PERMISSION_KEYS) expect(isValidPermissionKey(key)).toBe(true);
  });

  it('rejects an unknown key', () => {
    expect(isValidPermissionKey('not.a.real.permission')).toBe(false);
  });
});

describe('effectivePermissions', () => {
  it('defaults to exactly the role\'s permission set with no grants/revokes', () => {
    expect(new Set(effectivePermissions('ANALYST'))).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.ANALYST));
    expect(new Set(effectivePermissions('ADMIN'))).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.ADMIN));
    expect(new Set(effectivePermissions('OWNER'))).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.OWNER));
  });

  it('escalation case: a grant adds a permission outside the role default (ANALYST granted an ADMIN-only key)', () => {
    const effective = effectivePermissions('ANALYST', ['campaigns.create']);
    expect(effective).toContain('campaigns.create');
    expect(effective).toContain('campaigns.view'); // role default preserved alongside the grant
  });

  it('escalation case: a grant can add even an administration.* key, which no role has by default', () => {
    const effective = effectivePermissions('ADMIN', ['administration.roles.manage']);
    expect(effective).toContain('administration.roles.manage');
  });

  it('ignores a grant for an unknown/invalid key', () => {
    const effective = effectivePermissions('ANALYST', ['not.a.real.permission']);
    expect(effective).not.toContain('not.a.real.permission');
  });

  it('revocation case: a revoke removes a key that would otherwise be a role default', () => {
    const effective = effectivePermissions('OWNER', [], ['campaigns.view']);
    expect(effective).not.toContain('campaigns.view');
    // every other OWNER default is untouched
    expect(effective).toContain('administration.roles.manage');
  });

  it('revocation case: a revoke removes a key that was only present via an explicit grant', () => {
    const effective = effectivePermissions('ANALYST', ['campaigns.create'], ['campaigns.create']);
    expect(effective).not.toContain('campaigns.create');
  });

  it('a revoke always wins over a grant for the same key, regardless of array order', () => {
    const grantFirst = effectivePermissions('ADMIN', ['administration.roles.manage'], ['administration.roles.manage']);
    expect(grantFirst).not.toContain('administration.roles.manage');
  });

  it('a revoke that targets a key the role/grants never had is a no-op', () => {
    const effective = effectivePermissions('ANALYST', [], ['administration.roles.manage']);
    expect(new Set(effective)).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.ANALYST));
  });

  it('combines multiple grants and multiple revokes correctly in one call', () => {
    const effective = effectivePermissions(
      'ANALYST',
      ['campaigns.create', 'campaigns.launch', 'administration.roles.manage'],
      ['campaigns.view', 'administration.roles.manage'],
    );
    expect(effective).toContain('campaigns.create');
    expect(effective).toContain('campaigns.launch');
    expect(effective).not.toContain('campaigns.view'); // revoked role default
    expect(effective).not.toContain('administration.roles.manage'); // granted then revoked
  });

  it('defaults grants/revokes to empty arrays when omitted', () => {
    expect(new Set(effectivePermissions('ADMIN'))).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.ADMIN));
  });

  describe('custom role baseline (docs/audits/permissions-audit.md §J action #16)', () => {
    it('REPLACES the role default baseline entirely, rather than adding to it', () => {
      const customBase = ['employees.view', 'training.view'];
      const effective = effectivePermissions('ANALYST', [], [], customBase);
      expect(new Set(effective)).toEqual(new Set(customBase));
      // Proof it actually replaced, not unioned: an ANALYST default not in the custom role is absent.
      expect(effective).not.toContain('campaigns.view');
    });

    it('still layers explicit grants and revokes on top of the custom baseline', () => {
      const effective = effectivePermissions('ANALYST', ['campaigns.create'], ['training.view'], ['employees.view', 'training.view']);
      expect(effective).toContain('employees.view');
      expect(effective).toContain('campaigns.create');
      expect(effective).not.toContain('training.view'); // revoked, even though it was in the custom baseline
    });

    it('a revoke still always wins, even against a key in the custom baseline that was also re-granted', () => {
      const effective = effectivePermissions('ANALYST', ['training.view'], ['training.view'], ['employees.view', 'training.view']);
      expect(effective).not.toContain('training.view');
    });

    it('falls back to the role default when no custom baseline is given, unaffected by this feature', () => {
      expect(new Set(effectivePermissions('ANALYST', [], []))).toEqual(new Set(ROLE_DEFAULT_PERMISSIONS.ANALYST));
    });
  });
});

describe('hasPermission', () => {
  it('returns true only when the key is present in the effective set', () => {
    const effective = effectivePermissions('ANALYST');
    expect(hasPermission(effective, 'campaigns.view')).toBe(true);
    expect(hasPermission(effective, 'campaigns.create')).toBe(false);
  });
});
