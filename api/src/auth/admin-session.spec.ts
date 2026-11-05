import { ADMIN_SESSION_CLAIM, adminRequiresMfa, adminSessionTtl, decideAdminLogin, isAdminSession } from './admin-session';

const base = { passwordOk: true, isActive: true, isPlatformAdmin: true, mfaEnabled: false, mfaRequired: false };

describe('decideAdminLogin', () => {
  it('grants an active platform admin with the right password', () => {
    expect(decideAdminLogin(base)).toBe('GRANTED');
  });

  it('denies, with one same answer, a wrong password, an inactive account or a non-admin account', () => {
    expect(decideAdminLogin({ ...base, passwordOk: false })).toBe('DENIED');
    expect(decideAdminLogin({ ...base, isActive: false })).toBe('DENIED');
    expect(decideAdminLogin({ ...base, isPlatformAdmin: false })).toBe('DENIED');
    // A non-admin is denied before any MFA step: the second factor never reveals that the account exists.
    expect(decideAdminLogin({ ...base, isPlatformAdmin: false, mfaEnabled: true })).toBe('DENIED');
  });

  it('always asks for the second factor when the account has MFA, required or not', () => {
    expect(decideAdminLogin({ ...base, mfaEnabled: true })).toBe('MFA_REQUIRED');
    expect(decideAdminLogin({ ...base, mfaEnabled: true, mfaRequired: true })).toBe('MFA_REQUIRED');
  });

  it('refuses an admin session without MFA once MFA is required (no bypass, no enrolment from the admin sign-in)', () => {
    expect(decideAdminLogin({ ...base, mfaRequired: true })).toBe('MFA_SETUP_REQUIRED');
  });
});

describe('admin session settings', () => {
  it('reads the lifetime in minutes or hours, within 5 min – 12 h, else 4 h', () => {
    expect(adminSessionTtl(undefined)).toBe('4h');
    expect(adminSessionTtl('30m')).toBe('30m');
    expect(adminSessionTtl('8h')).toBe('8h');
    expect(adminSessionTtl('2m')).toBe('4h');
    expect(adminSessionTtl('24h')).toBe('4h');
    expect(adminSessionTtl('7d')).toBe('4h');
    expect(adminSessionTtl('abc')).toBe('4h');
  });

  it('requires MFA only when explicitly set to true', () => {
    expect(adminRequiresMfa(undefined)).toBe(false);
    expect(adminRequiresMfa('false')).toBe(false);
    expect(adminRequiresMfa('1')).toBe(false);
    expect(adminRequiresMfa('true')).toBe(true);
    expect(adminRequiresMfa(' TRUE ')).toBe(true);
  });

  it('recognises an admin session only by the signed claim set to true', () => {
    expect(isAdminSession({ [ADMIN_SESSION_CLAIM]: true })).toBe(true);
    expect(isAdminSession({ [ADMIN_SESSION_CLAIM]: 'true' })).toBe(false);
    expect(isAdminSession({ isPlatformAdmin: true })).toBe(false);
    expect(isAdminSession(null)).toBe(false);
  });
});
