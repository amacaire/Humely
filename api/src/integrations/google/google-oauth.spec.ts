import { authorizationUrl, checkWorkspaceAccount, directoryQuery, hasScope, idTokenClaims, isCustomerId, isGoogleUserId, isPageToken, isWorkspaceDomain, normalizeDomain, pkceChallenge, pkceVerifier } from './google-oauth';
import { DIRECTORY_SCOPE, GOOGLE_ENDPOINTS, googleEndpoints, googleWorkspaceConfig } from './google.config';

const config = { clientId: 'cid.apps.googleusercontent.com', clientSecret: 's', redirectUri: 'https://api.humely.test/api/v1/integrations/google-workspace/callback', webUrl: 'https://app', endpoints: GOOGLE_ENDPOINTS };
const idToken = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.sig`;

describe('google-oauth — domain typed by the administrator', () => {
  it('normalises what people paste', () => {
    expect(normalizeDomain('  Entreprise.FR ')).toBe('entreprise.fr');
    expect(normalizeDomain('@entreprise.fr')).toBe('entreprise.fr');
    expect(normalizeDomain('https://entreprise.fr/')).toBe('entreprise.fr');
  });
  it('accepts real domains only', () => {
    for (const ok of ['entreprise.fr', 'mail.groupe-exemple.co.uk', 'xn--bcher-kva.de']) expect(isWorkspaceDomain(ok)).toBe(true);
    for (const bad of ['', 'localhost', 'entreprise', '-x.fr', 'x-.fr', '1.2.3.4', 'a..fr', 'entre prise.fr', 'evil.com/x', `${'a'.repeat(64)}.fr`, 42]) expect(isWorkspaceDomain(bad)).toBe(false);
  });
});

describe('google-oauth — consent URL and PKCE', () => {
  it('asks for the directory read scope only (plus openid email), offline, with PKCE and the domain hint', () => {
    const url = new URL(authorizationUrl(config, { state: 'st', domain: 'entreprise.fr', codeChallenge: 'ch' }));
    expect(`${url.origin}${url.pathname}`).toBe(GOOGLE_ENDPOINTS.authorize);
    const scopes = url.searchParams.get('scope')!.split(' ');
    expect(scopes.sort()).toEqual(['email', 'openid', DIRECTORY_SCOPE].sort());
    expect(scopes.filter((s) => s.startsWith('https://')).every((s) => s.endsWith('.readonly'))).toBe(true);
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('prompt')).toContain('consent');
    expect(url.searchParams.get('include_granted_scopes')).toBe('false');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(url.searchParams.get('hd')).toBe('entreprise.fr');
    expect(url.searchParams.get('state')).toBe('st');
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
  });
  it('derives a stable, secret-bound, RFC-sized verifier and its S256 challenge', () => {
    const v = pkceVerifier('state-1', 'secret');
    expect(v).toHaveLength(43);
    expect(v).toBe(pkceVerifier('state-1', 'secret'));
    expect(v).not.toBe(pkceVerifier('state-2', 'secret'));
    expect(v).not.toBe(pkceVerifier('state-1', 'other-secret'));
    // RFC 7636 appendix B test vector.
    expect(pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });
  it('checks the granted scopes one by one (granular consent)', () => {
    expect(hasScope(`openid ${DIRECTORY_SCOPE} email`, DIRECTORY_SCOPE)).toBe(true);
    expect(hasScope('openid email', DIRECTORY_SCOPE)).toBe(false);
    expect(hasScope(`${DIRECTORY_SCOPE}x`, DIRECTORY_SCOPE)).toBe(false);
    expect(hasScope(undefined, DIRECTORY_SCOPE)).toBe(false);
  });
});

describe('google-oauth — which Workspace consented', () => {
  it('reads the ID token claims, and survives garbage', () => {
    expect(idTokenClaims(idToken({ email: 'Admin@Entreprise.fr', email_verified: true, hd: 'Entreprise.fr', sub: '1' }))).toEqual({ email: 'admin@entreprise.fr', emailVerified: true, hd: 'entreprise.fr', sub: '1' });
    expect(idTokenClaims('not-a-jwt')).toEqual({ email: null, emailVerified: false, hd: null, sub: null });
    expect(idTokenClaims('a.%%%.b').hd).toBeNull();
    expect(idTokenClaims(null).email).toBeNull();
  });
  it('refuses a personal Google account and the wrong Workspace, accepts the primary or a secondary domain of the admin', () => {
    expect(checkWorkspaceAccount('entreprise.fr', { email: 'x@gmail.com', emailVerified: true, hd: null, sub: '1' })).toBe('WORKSPACE_REQUIRED');
    expect(checkWorkspaceAccount('entreprise.fr', { email: 'a@autre.fr', emailVerified: true, hd: 'autre.fr', sub: '1' })).toBe('DOMAIN_MISMATCH');
    expect(checkWorkspaceAccount('entreprise.fr', { email: 'a@entreprise.fr', emailVerified: true, hd: 'entreprise.fr', sub: '1' })).toBe('OK');
    expect(checkWorkspaceAccount('filiale.fr', { email: 'a@filiale.fr', emailVerified: true, hd: 'entreprise.fr', sub: '1' })).toBe('OK');
    expect(checkWorkspaceAccount('filiale.fr', { email: 'a@filiale.fr', emailVerified: false, hd: 'entreprise.fr', sub: '1' })).toBe('DOMAIN_MISMATCH');
  });
});

describe('google-oauth — identifiers and search', () => {
  it('validates ids, customer ids and page tokens before they reach a URL', () => {
    expect(isGoogleUserId('114350823574281234567')).toBe(true);
    for (const bad of ['', 'abc', '1 2', "1' or '1", '1'.repeat(33), null]) expect(isGoogleUserId(bad)).toBe(false);
    expect(isCustomerId('C03az79cb')).toBe(true);
    expect(isCustomerId('C03/../x')).toBe(false);
    expect(isPageToken('Q2hRSWNtOWpZVzR1YzI5c2FXUT0=')).toBe(true);
    expect(isPageToken('a b')).toBe(false);
    expect(isPageToken('x'.repeat(2049))).toBe(false);
  });
  it('turns the search box into a Directory API query whose structure cannot be changed', () => {
    expect(directoryQuery('Jean')).toBe('name:Jean*');
    expect(directoryQuery('jean dup')).toBe('name:jean* name:dup*');
    expect(directoryQuery('jean.dupont@entreprise.fr')).toBe('email:jean.dupont@entreprise.fr*');
    expect(directoryQuery('j.dupont')).toBe('email:j.dupont*');
    expect(directoryQuery("O'Brien")).toBe('name:O* name:Brien*');
    expect(directoryQuery("x' isAdmin=true")).toBe('name:x* name:isAdmin* name:true*');
    expect(directoryQuery('Élodie')).toBe('name:Élodie*');
    expect(directoryQuery('   ')).toBeNull();
    expect(directoryQuery('***')).toBeNull();
    expect(directoryQuery(undefined)).toBeNull();
  });
});

describe('google.config', () => {
  it('is disabled without a client id and secret', () => {
    expect(googleWorkspaceConfig({})).toBeNull();
    expect(googleWorkspaceConfig({ GOOGLE_WORKSPACE_CLIENT_ID: 'x' })).toBeNull();
    expect(googleWorkspaceConfig({ GOOGLE_WORKSPACE_CLIENT_ID: 'x', GOOGLE_WORKSPACE_CLIENT_SECRET: 'y', API_URL: 'https://api.h' })?.redirectUri).toBe('https://api.h/api/v1/integrations/google-workspace/callback');
  });
  it('only lets tests point at a loopback mock, never in production', () => {
    expect(googleEndpoints({ GOOGLE_WORKSPACE_TEST_BASE_URL: 'http://127.0.0.1:4630' }).token).toBe('http://127.0.0.1:4630/token');
    expect(googleEndpoints({ GOOGLE_WORKSPACE_TEST_BASE_URL: 'http://127.0.0.1:4630', NODE_ENV: 'production' })).toEqual(GOOGLE_ENDPOINTS);
    expect(googleEndpoints({ GOOGLE_WORKSPACE_TEST_BASE_URL: 'https://evil.example' })).toEqual(GOOGLE_ENDPOINTS);
  });
});
