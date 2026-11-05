import { adminConsentUrl, hashOAuthState, isAllowedGraphNextLink, isTenantId, newOAuthState } from './microsoft-oauth';

const TENANT = '72f988bf-86f1-41af-91ab-2d7cd011db47';
const config = { clientId: 'app-id', clientSecret: 'secret', redirectUri: 'https://api.example.test/cb', webUrl: 'https://app.example.test' };

describe('Microsoft OAuth helpers', () => {
  it('generates long, unique, URL-safe states', () => {
    const a = newOAuthState();
    const b = newOAuthState();
    expect(a).not.toEqual(b);
    expect(a.length).toBeGreaterThanOrEqual(40);
    expect(a).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it('hashes a state deterministically and never stores it in clear', () => {
    const state = newOAuthState();
    expect(hashOAuthState(state)).toEqual(hashOAuthState(state));
    expect(hashOAuthState(state)).not.toContain(state);
    expect(hashOAuthState(state)).toHaveLength(64);
  });

  it('accepts only GUIDs as tenant identifiers', () => {
    expect(isTenantId('72f988bf-86f1-41af-91ab-2d7cd011db47')).toBe(true);
    expect(isTenantId('contoso.onmicrosoft.com')).toBe(false);
    expect(isTenantId('../../evil')).toBe(false);
    expect(isTenantId(undefined)).toBe(false);
    expect(isTenantId('72f988bf-86f1-41af-91ab-2d7cd011db47/extra')).toBe(false);
  });

  it('builds a multi-tenant admin-consent URL carrying the state', () => {
    const url = new URL(adminConsentUrl(config, 'state-123', TENANT));
    expect(url.origin).toBe('https://login.microsoftonline.com');
    expect(url.pathname).toBe(`/${TENANT}/adminconsent`);
    expect(url.searchParams.get('client_id')).toBe('app-id');
    expect(url.searchParams.get('redirect_uri')).toBe(config.redirectUri);
    expect(url.searchParams.get('state')).toBe('state-123');
  });

  it('follows only https Microsoft Graph user pages', () => {
    expect(isAllowedGraphNextLink('https://graph.microsoft.com/v1.0/users?$skiptoken=abc')).toBe(true);
    expect(isAllowedGraphNextLink('https://evil.example.test/v1.0/users?$skiptoken=abc')).toBe(false);
    expect(isAllowedGraphNextLink('http://graph.microsoft.com/v1.0/users')).toBe(false);
    expect(isAllowedGraphNextLink('https://graph.microsoft.com/v1.0/groups')).toBe(false);
    expect(isAllowedGraphNextLink('not a url')).toBe(false);
  });
});
