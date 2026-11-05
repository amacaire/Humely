// Pure (Jest-testable): the keys of the public partner API. A key is a long random secret shown ONCE; only its SHA-256 is stored, so a leaked
// database never leaks a usable key. A key acts as its account (with that account's rights, re-read on each call) and only for its scopes.

import { createHash, randomBytes } from 'node:crypto';

export const KEY_PREFIX = 'hk_live_';
export const MAX_KEYS_PER_ACCOUNT = 10;

/** What a key may do. Narrow by default: a key for the CRM that only creates clients cannot import employees. */
export const PARTNER_SCOPES = ['organizations:read', 'organizations:create', 'members:invite', 'employees:import'] as const;
export type PartnerScope = (typeof PARTNER_SCOPES)[number];
export const SCOPE_LABELS: Record<PartnerScope, string> = {
  'organizations:read': 'Lire la liste de vos clients',
  'organizations:create': 'Créer un client',
  'members:invite': 'Inviter des personnes chez un client',
  'employees:import': 'Importer des collaborateurs chez un client',
};

export const cleanScopes = (input: unknown): PartnerScope[] => (Array.isArray(input) ? PARTNER_SCOPES.filter((s) => input.includes(s)) : []);
export const hasScope = (scopes: unknown, wanted: PartnerScope): boolean => Array.isArray(scopes) && scopes.includes(wanted);

export const hashKey = (key: string): string => createHash('sha256').update(key).digest('hex');

export function generateApiKey(): { key: string; prefix: string; hash: string } {
  const key = `${KEY_PREFIX}${randomBytes(24).toString('hex')}`;
  return { key, prefix: key.slice(0, KEY_PREFIX.length + 4), hash: hashKey(key) };
}

/** A well-formed key, so a malformed header never reaches the database. */
export const looksLikeKey = (token: string): boolean => /^hk_live_[0-9a-f]{48}$/.test(token);

/** The key of an `Authorization: Bearer …` header, or null. */
export function bearerKey(header: string | undefined): string | null {
  const match = /^Bearer\s+(\S+)$/i.exec(header ?? '');
  return match && looksLikeKey(match[1]) ? match[1] : null;
}

export function keyUsable(key: { revokedAt: Date | null; expiresAt: Date | null }, now: Date = new Date()): boolean {
  return !key.revokedAt && (!key.expiresAt || key.expiresAt.getTime() > now.getTime());
}

/** Idempotency-Key header: printable, short. */
export const cleanIdempotencyKey = (value: unknown): string | null => (typeof value === 'string' && /^[A-Za-z0-9._:-]{8,120}$/.test(value) ? value : null);
