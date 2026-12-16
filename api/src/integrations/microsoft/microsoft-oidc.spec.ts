import { adminSignInUrl, checkIdToken, consentRoleHolders, oidcFlowSecrets } from './microsoft-oidc';
import { createHash } from 'node:crypto';

const TENANT = '11111111-2222-4333-8444-555555555555';
const OTHER_TENANT = '99999999-2222-4333-8444-555555555555';
const CLIENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';
const USER = '00000000-0000-4000-a000-000000000001';
const NOW = 1_800_000_000;
const KEY = 'test-key-0123456789abcdef0123456789abcdef';
const GA = '62e90394-69f5-4237-9190-012177145e10';
const PRA = 'e8611ab8-c189-46e8-94e1-60213ab1f814';
const USER_ADMIN = 'fe930be7-5e62-47db-91af-98c3a49a38b1';

const token = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;
const good = (over: Record<string, unknown> = {}) => token({ iss: `https://login.microsoftonline.com/${TENANT}/v2.0`, aud: CLIENT, tid: TENANT, oid: USER, nonce: 'n-1', exp: NOW + 600, nbf: NOW - 10, ...over });
const expected = { clientId: CLIENT, tenantId: TENANT, nonce: 'n-1', nowSeconds: NOW };

describe('oidcFlowSecrets', () => {
  it('derives a valid PKCE pair and a nonce, stable for one state and key', () => {
    const a = oidcFlowSecrets('state-1', KEY);
    expect(a).toEqual(oidcFlowSecrets('state-1', KEY));
    expect(a.codeVerifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(a.codeChallenge).toBe(createHash('sha256').update(a.codeVerifier).digest('base64url'));
    expect(a.nonce).not.toBe(a.codeVerifier);
  });
  it('cannot be recomputed from the state alone: another key or another state gives other secrets', () => {
    expect(oidcFlowSecrets('state-1', `${KEY}x`).codeVerifier).not.toBe(oidcFlowSecrets('state-1', KEY).codeVerifier);
    expect(oidcFlowSecrets('state-2', KEY).nonce).not.toBe(oidcFlowSecrets('state-1', KEY).nonce);
  });
});

describe('adminSignInUrl', () => {
  it('asks the tenant being connected for a code, with PKCE S256 and the nonce, and never for a token in the URL', () => {
    const secrets = oidcFlowSecrets('s', KEY);
    const url = new URL(adminSignInUrl({ clientId: CLIENT, redirectUri: 'https://api.example/cb', tenantId: TENANT, state: 's', secrets }));
    expect(url.origin + url.pathname).toBe(`https://login.microsoftonline.com/${TENANT}/oauth2/v2.0/authorize`);
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ response_type: 'code', scope: 'openid profile', state: 's', nonce: secrets.nonce, code_challenge: secrets.codeChallenge, code_challenge_method: 'S256' });
  });
});

describe('checkIdToken', () => {
  it('accepts the token of this sign-in and returns the signed-in object id', () => {
    expect(checkIdToken(good(), expected)).toEqual({ ok: true, objectId: USER });
  });
  it.each([
    ['another tenant (a guest or an account of the attacker\'s own tenant)', { tid: OTHER_TENANT, iss: `https://login.microsoftonline.com/${OTHER_TENANT}/v2.0` }, 'TENANT'],
    ['an issuer that is not Microsoft for this tenant', { iss: `https://evil.example/${TENANT}/v2.0` }, 'ISSUER'],
    ['a token issued to another application', { aud: 'ffffffff-bbbb-4ccc-8ddd-eeeeeeeeeeee' }, 'AUDIENCE'],
    ['a nonce from another sign-in (replay)', { nonce: 'n-2' }, 'NONCE'],
    ['no nonce', { nonce: undefined }, 'NONCE'],
    ['an expired token', { exp: NOW - 301 }, 'EXPIRED'],
    ['a token not valid yet', { nbf: NOW + 301 }, 'NOT_YET_VALID'],
    ['no object id', { oid: undefined }, 'SUBJECT'],
  ])('refuses %s', (_label, over, reason) => {
    expect(checkIdToken(good(over), expected)).toEqual({ ok: false, reason });
  });
  it('tolerates five minutes of clock difference, not more', () => {
    expect(checkIdToken(good({ exp: NOW - 299 }), expected).ok).toBe(true);
    expect(checkIdToken(good({ nbf: NOW + 299 }), expected).ok).toBe(true);
  });
  it('refuses what is not a JWT', () => {
    expect(checkIdToken('not-a-token', expected)).toEqual({ ok: false, reason: 'MALFORMED' });
    expect(checkIdToken('a.!!!.c', expected)).toEqual({ ok: false, reason: 'MALFORMED' });
    expect(checkIdToken(`a.${Buffer.from('null').toString('base64url')}.c`, expected)).toEqual({ ok: false, reason: 'MALFORMED' });
  });
});

describe('consentRoleHolders', () => {
  it('keeps tenant-wide Global and Privileged Role Administrators, users directly and groups to expand', () => {
    const holders = consentRoleHolders([
      { principalId: USER, roleDefinitionId: GA, directoryScopeId: '/', principal: { '@odata.type': '#microsoft.graph.user' } },
      { principalId: 'B0000000-0000-4000-a000-000000000002', roleDefinitionId: PRA, directoryScopeId: '/', principal: { '@odata.type': '#microsoft.graph.user' } },
      { principalId: 'g0', roleDefinitionId: GA, directoryScopeId: '/', principal: { '@odata.type': '#microsoft.graph.group' } },
    ]);
    expect([...holders.principals]).toEqual([USER, 'b0000000-0000-4000-a000-000000000002']);
    expect(holders.groups).toEqual(['g0']);
  });
  it('ignores roles that cannot consent, and roles scoped to an administrative unit', () => {
    const holders = consentRoleHolders([
      { principalId: USER, roleDefinitionId: USER_ADMIN, directoryScopeId: '/' },
      { principalId: USER, roleDefinitionId: GA, directoryScopeId: '/administrativeUnits/x' },
      { principalId: undefined, roleDefinitionId: GA },
    ]);
    expect(holders.principals.size).toBe(0);
    expect(holders.groups).toEqual([]);
  });
});
