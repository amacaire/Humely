import { isSessionRevoked } from './session-revocation';

describe('isSessionRevoked', () => {
  const at = new Date('2026-10-24T10:00:00.700Z');
  const sec = Math.floor(at.getTime() / 1000);
  it('refuses a session opened before the revocation', () => {
    expect(isSessionRevoked(sec - 1, at)).toBe(true);
    expect(isSessionRevoked(sec - 86_400, at)).toBe(true);
  });
  it('keeps a session opened in the same second or after (never refused by rounding)', () => {
    expect(isSessionRevoked(sec, at)).toBe(false);
    expect(isSessionRevoked(sec + 5, at)).toBe(false);
  });
  it('changes nothing for an account never revoked, or a token without iat', () => {
    expect(isSessionRevoked(sec - 1000, null)).toBe(false);
    expect(isSessionRevoked(undefined, at)).toBe(false);
  });
});
