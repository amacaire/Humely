import { decryptSecret, encryptSecret } from './crypto';

describe('secrets at rest', () => {
  it('round-trips, and keeps each purpose apart', () => {
    const smtp = encryptSecret('mot-de-passe-smtp');
    expect(decryptSecret(smtp)).toBe('mot-de-passe-smtp');
    const totp = encryptSecret('seed', 'totp');
    expect(decryptSecret(totp, 'totp')).toBe('seed');
    // A key derived for another purpose never opens it (GCM authentication fails).
    expect(() => decryptSecret(totp, 'smtp')).toThrow();
  });

  it('derives its key once: decrypting for every e-mail of a campaign no longer costs a scrypt each time', () => {
    const payload = encryptSecret('x');
    decryptSecret(payload);
    const start = performance.now();
    for (let i = 0; i < 200; i += 1) decryptSecret(payload);
    // One scrypt alone takes tens of milliseconds; 200 cached decryptions take a few.
    expect(performance.now() - start).toBeLessThan(200);
  });

  it('derives a new key when the root secret changes', () => {
    const before = process.env.SMTP_ENCRYPTION_KEY;
    try {
      process.env.SMTP_ENCRYPTION_KEY = 'first-root-secret-for-this-test-0001';
      const payload = encryptSecret('secret');
      process.env.SMTP_ENCRYPTION_KEY = 'second-root-secret-for-this-test-0002';
      expect(() => decryptSecret(payload)).toThrow();
      process.env.SMTP_ENCRYPTION_KEY = 'first-root-secret-for-this-test-0001';
      expect(decryptSecret(payload)).toBe('secret');
    } finally {
      if (before === undefined) delete process.env.SMTP_ENCRYPTION_KEY;
      else process.env.SMTP_ENCRYPTION_KEY = before;
    }
  });
});
