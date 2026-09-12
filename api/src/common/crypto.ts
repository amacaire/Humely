import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12;

/** Derives a stable 32-byte key from SMTP_ENCRYPTION_KEY (or AUTH_SECRET as a dev fallback) so
 * secrets-at-rest don't depend on the operator remembering to set a second, separate env var. */
function getKey(): Buffer {
  const source = process.env.SMTP_ENCRYPTION_KEY ?? process.env.AUTH_SECRET ?? 'dev-secret-change-me';
  return scryptSync(source, 'phishaware-smtp-secrets', 32);
}

/** Encrypts a secret (e.g. an SMTP password) for storage. Format: iv:authTag:ciphertext, all hex. */
export function encryptSecret(plaintext: string): string {
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, getKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(payload: string): string {
  const [ivHex, authTagHex, dataHex] = payload.split(':');
  if (!ivHex || !authTagHex || !dataHex) {
    throw new Error('Malformed encrypted secret payload.');
  }
  const decipher = createDecipheriv(ALGORITHM, getKey(), Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}
