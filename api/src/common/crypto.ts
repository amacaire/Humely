import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { AUTH_SECRET } from './auth-secret';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/** Derives a stable 32-byte key from SMTP_ENCRYPTION_KEY (or the validated AUTH_SECRET, see auth-secret.ts,
 * when that second env var isn't set) so secrets-at-rest don't depend on the operator remembering to set a
 * second, separate one. `purpose` is mixed into the scrypt salt so different secret categories (SMTP
 * passwords, TOTP secrets, ...) derive cryptographically distinct keys from the same root secret — one
 * leaked key never directly decrypts the other category. Defaults to 'smtp' to keep every pre-existing
 * encrypted SMTP password readable without a migration. */
function getKey(purpose: string): Buffer {
  const source = process.env.SMTP_ENCRYPTION_KEY ?? AUTH_SECRET;
  return scryptSync(source, `phishaware-${purpose}-secrets`, 32);
}

/** Encrypts a secret (e.g. an SMTP password, a TOTP seed) for storage. Format:
 * iv:authTag:ciphertext, all hex. */
export function encryptSecret(plaintext: string, purpose = 'smtp'): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(purpose), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string, purpose = 'smtp'): string {
  const [ivHex, authTagHex, dataHex] = payload.split(':');
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error('Malformed encrypted secret payload.');
  }
  const decipher = createDecipheriv(ALGORITHM, getKey(purpose), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}
