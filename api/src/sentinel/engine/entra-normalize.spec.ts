import { permissionRefusal, unexpectedPermissions, GRAPH_USER_FIELDS, hasPhishingResistantMethod, latestActivity, mfaFacts, missingPermissions, normaliseGraphUser, REQUIRED_GRAPH_PERMISSIONS, rolesFromToken, writePermissions } from './entra-normalize';

describe('data minimisation', () => {
  it('asks Graph for no mail, phone, address or job data', () => {
    for (const field of GRAPH_USER_FIELDS) expect(field).not.toMatch(/mail|phone|address|jobTitle|department|city|birthday/i);
  });
  it('requests no write permission', () => {
    for (const p of REQUIRED_GRAPH_PERMISSIONS) {
      expect(writePermissions([p.permission, ...(p.acceptedAlso ?? [])])).toEqual([]);
      expect(p.permission).toMatch(/\.Read/);
    }
  });
});

describe('normaliseGraphUser', () => {
  it('distinguishes member and guest', () => {
    expect(normaliseGraphUser({ id: 'a', userType: 'Guest' })?.kind).toBe('GUEST');
    expect(normaliseGraphUser({ id: 'a', userType: 'Member' })?.kind).toBe('USER');
  });
  it('drops an object without identifier', () => {
    expect(normaliseGraphUser({ displayName: 'x' })).toBeNull();
  });
  it('keeps "not said" as null', () => {
    expect(normaliseGraphUser({ id: 'a' })).toMatchObject({ enabled: null, syncedFromOnPrem: null });
  });
  it('distinguishes sign-in data not returned from no sign-in', () => {
    expect(normaliseGraphUser({ id: 'a' })?.lastActivityAt).toBeUndefined();
    expect(normaliseGraphUser({ id: 'a', signInActivity: null })?.lastActivityAt).toBeNull();
  });
});

describe('latestActivity', () => {
  it('prefers the last successful sign-in, even if an attempt is more recent', () => {
    expect(latestActivity({ lastSuccessfulSignInDateTime: '2026-01-01T00:00:00Z', lastSignInDateTime: '2026-05-01T00:00:00Z' })?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });
  it('falls back to the most recent of the others', () => {
    expect(latestActivity({ lastSignInDateTime: '2026-01-01T00:00:00Z', lastNonInteractiveSignInDateTime: '2026-03-01T00:00:00Z' })?.toISOString()).toBe('2026-03-01T00:00:00.000Z');
  });
});

describe('mfaFacts', () => {
  it('an account absent from the report is unknown, never unregistered', () => {
    expect(mfaFacts(undefined).status).toBe('UNKNOWN');
  });
  it('a report row without the indicator is unknown', () => {
    expect(mfaFacts({ id: 'a' }).status).toBe('UNKNOWN');
  });
  it('reads registered and capable separately', () => {
    expect(mfaFacts({ id: 'a', isMfaRegistered: true, isMfaCapable: false, methodsRegistered: ['sms'] })).toMatchObject({ status: 'REGISTERED', capable: false, methods: ['sms'] });
    expect(mfaFacts({ id: 'a', isMfaRegistered: false })).toMatchObject({ status: 'NOT_REGISTERED', capable: null, methods: null });
  });
});

describe('phishing-resistant methods', () => {
  it('recognises the strong ones only, and says nothing without a list', () => {
    expect(hasPhishingResistantMethod(['fido2SecurityKey'])).toBe(true);
    expect(hasPhishingResistantMethod(['mobilePhone', 'softwareOneTimePasscode'])).toBe(false);
    expect(hasPhishingResistantMethod(null)).toBeNull();
  });
});

describe('granted permissions', () => {
  const token = (roles: unknown) => `h.${Buffer.from(JSON.stringify({ roles })).toString('base64url')}.s`;
  it('reads the roles of a token', () => {
    expect(rolesFromToken(token(['User.Read.All']))).toEqual(['User.Read.All']);
  });
  it('a malformed token grants nothing', () => {
    expect(rolesFromToken('garbage')).toEqual([]);
    expect(rolesFromToken(token('x'))).toEqual([]);
  });
  it('reports what is missing, accepting a broader equivalent', () => {
    const missing = missingPermissions(['Directory.Read.All', 'AuditLog.Read.All']);
    expect(missing).toEqual(['Policy.Read.All']);
    expect(missingPermissions(REQUIRED_GRAPH_PERMISSIONS.map((p) => p.permission))).toEqual([]);
  });
  it('spots a write permission', () => {
    expect(writePermissions(['User.ReadWrite.All', 'User.Read.All'])).toEqual(['User.ReadWrite.All']);
    expect(writePermissions(['Directory.Read.All'])).toEqual([]);
  });
});

describe('allow-list of Graph permissions (SEC-07)', () => {
  it('accepts exactly the required permissions and their read-only equivalents', () => {
    expect(permissionRefusal(['User.Read.All', 'AuditLog.Read.All', 'RoleManagement.Read.Directory', 'Policy.Read.All', 'GroupMember.ReadBasic.All', 'Organization.Read.All'])).toBeNull();
    expect(permissionRefusal(['Directory.Read.All', 'AuditLog.Read.All', 'Policy.Read.All'])).toBeNull();
  });
  it.each(['User.EnableDisableAccount.All', 'User.RevokeSessions.All', 'User.Invite.All', 'User.DeleteRestore.All', 'Sites.FullControl.All', 'Group.Create'])('refuses %s, a write whose name does not say "Write"', (permission) => {
    expect(permissionRefusal(['User.Read.All', permission])).toBe('WRITE_PERMISSION_PRESENT');
  });
  it('refuses an extra read permission too: the contract is minimal, not only read-only', () => {
    expect(unexpectedPermissions(['User.Read.All', 'Mail.Read'])).toEqual(['Mail.Read']);
    expect(permissionRefusal(['User.Read.All', 'Mail.Read'])).toBe('UNEXPECTED_PERMISSION');
  });
});
