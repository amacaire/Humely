import { KEY_PREFIX, bearerKey, cleanIdempotencyKey, cleanScopes, generateApiKey, hasScope, hashKey, keyUsable, looksLikeKey } from './partner-keys';

describe('partner API keys', () => {
  it('makes a long random key, stores only its hash and a short recognisable prefix', () => {
    const a = generateApiKey(); const b = generateApiKey();
    expect(a.key.startsWith(KEY_PREFIX)).toBe(true);
    expect(looksLikeKey(a.key)).toBe(true);
    expect(a.key).not.toBe(b.key);
    expect(a.hash).toBe(hashKey(a.key));
    expect(a.hash).toHaveLength(64);
    expect(a.key).not.toContain(a.hash);
    expect(a.prefix).toHaveLength(KEY_PREFIX.length + 4);
    expect(a.key.startsWith(a.prefix)).toBe(true);
  });
  it('reads the key of a Bearer header, and nothing malformed', () => {
    const { key } = generateApiKey();
    expect(bearerKey(`Bearer ${key}`)).toBe(key);
    expect(bearerKey(`bearer ${key}`)).toBe(key);
    expect(bearerKey(`Basic ${key}`)).toBeNull();
    expect(bearerKey('Bearer hk_live_short')).toBeNull();
    expect(bearerKey(`Bearer ${key}'; drop table`)).toBeNull();
    expect(bearerKey(undefined)).toBeNull();
  });
  it('keeps only known scopes, once each, and answers a scope question strictly', () => {
    expect(cleanScopes(['members:invite', 'root', 'members:invite', 3])).toEqual(['members:invite']);
    expect(cleanScopes('x')).toEqual([]);
    expect(hasScope(['organizations:read'], 'organizations:create')).toBe(false);
    expect(hasScope(['organizations:create'], 'organizations:create')).toBe(true);
    expect(hasScope(null, 'organizations:read')).toBe(false);
  });
  it('refuses a revoked or expired key', () => {
    const now = new Date('2026-11-05T10:00:00Z');
    expect(keyUsable({ revokedAt: null, expiresAt: null }, now)).toBe(true);
    expect(keyUsable({ revokedAt: new Date(), expiresAt: null }, now)).toBe(false);
    expect(keyUsable({ revokedAt: null, expiresAt: new Date('2026-11-05T09:59:59Z') }, now)).toBe(false);
    expect(keyUsable({ revokedAt: null, expiresAt: new Date('2026-12-01T00:00:00Z') }, now)).toBe(true);
  });
  it('accepts a sane Idempotency-Key only', () => {
    expect(cleanIdempotencyKey('psa-ticket-12345')).toBe('psa-ticket-12345');
    expect(cleanIdempotencyKey('short')).toBeNull();
    expect(cleanIdempotencyKey('has space in it')).toBeNull();
    expect(cleanIdempotencyKey(undefined)).toBeNull();
  });
});
