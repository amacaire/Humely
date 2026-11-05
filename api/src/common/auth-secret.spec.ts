import { MIN_AUTH_SECRET_LENGTH, validateAuthSecret } from './auth-secret';

describe('validateAuthSecret', () => {
  it('accepts a secret at or above the minimum length', () => {
    const secret = 'a'.repeat(MIN_AUTH_SECRET_LENGTH);
    expect(validateAuthSecret(secret)).toBe(secret);
    expect(validateAuthSecret('a'.repeat(MIN_AUTH_SECRET_LENGTH + 10))).toHaveLength(MIN_AUTH_SECRET_LENGTH + 10);
  });

  it('rejects a missing secret', () => {
    expect(() => validateAuthSecret(undefined)).toThrow(/manquant/);
    expect(() => validateAuthSecret('')).toThrow(/manquant/);
  });

  it('rejects a secret shorter than the minimum length', () => {
    expect(() => validateAuthSecret('a'.repeat(MIN_AUTH_SECRET_LENGTH - 1))).toThrow(/trop court/);
  });

  it('rejects the old hardcoded placeholder values outright — they are not valid secrets', () => {
    expect(() => validateAuthSecret('dev-secret-change-me')).toThrow(/trop court/);
    expect(() => validateAuthSecret('change-me-in-production')).toThrow(/trop court/);
  });
});
