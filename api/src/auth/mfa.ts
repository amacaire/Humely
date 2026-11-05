import { randomBytes } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { generateSecret, generateURI, verify } from 'otplib';
import { decryptSecret as decrypt, encryptSecret as encrypt } from '../common/crypto';

const MFA_PURPOSE = 'mfa';

/** AES-256-GCM via the shared secrets-at-rest helper (common/crypto.ts, already used for SMTP
 * passwords) with a distinct 'mfa' purpose — a separate derived key from the same root secret, so
 * a TOTP secret is never bcrypt-hashed (unlike a password, it must be read back in full to compute
 * the expected code) but also never shares a key with an unrelated secret category. */
export function encryptTotpSecret(plain: string): string {
  return encrypt(plain, MFA_PURPOSE);
}

export function decryptTotpSecret(stored: string): string {
  return decrypt(stored, MFA_PURPOSE);
}

export function generateTotpSecret(): string {
  return generateSecret();
}

export function generateTotpUri(secret: string, accountLabel: string): string {
  return generateURI({ issuer: 'Humely', label: accountLabel, secret });
}

/** otplib's default verification window (a small number of time-steps either side of "now") —
 * deliberately not widened, to keep the tolerance for clock drift from also becoming a bigger
 * replay/guessing window. */
export async function verifyTotpCode(secret: string, code: string): Promise<boolean> {
  if (!/^\d{6}$/.test(code)) return false;
  try {
    const result = await verify({ secret, token: code });
    return result.valid;
  } catch {
    return false;
  }
}

const BACKUP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O/1/I — avoids transcription errors

function randomBackupCode(): string {
  const bytes = randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i += 1) {
    code += BACKUP_CODE_ALPHABET[bytes[i] % BACKUP_CODE_ALPHABET.length];
  }
  return `${code.slice(0, 4)}-${code.slice(4)}`;
}

/** Returns the plaintext codes (shown to the user exactly once) alongside their bcrypt hashes
 * (the only thing ever persisted) — same one-way-storage principle as passwords. */
export async function generateBackupCodes(count = 10): Promise<{ plain: string[]; hashed: string[] }> {
  const plain = Array.from({ length: count }, randomBackupCode);
  const hashed = await Promise.all(plain.map((code) => bcrypt.hash(code, 10)));
  return { plain, hashed };
}

/** Consumes a matching backup code if one exists — returns the remaining hashed list (with the
 * matched one removed) so the caller can persist it, or null if no code in the set matched.
 * Single-use: a consumed code can never be reused even if guessed a second time. */
export async function consumeBackupCode(code: string, hashedCodes: string[]): Promise<string[] | null> {
  const normalized = code.trim().toUpperCase();
  for (let i = 0; i < hashedCodes.length; i += 1) {
    if (await bcrypt.compare(normalized, hashedCodes[i])) {
      return [...hashedCodes.slice(0, i), ...hashedCodes.slice(i + 1)];
    }
  }
  return null;
}
