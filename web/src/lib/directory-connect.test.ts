import { describe, expect, it } from 'vitest';
import { checkDomain, checkTenantId, connectFailure, journeyStatuses, normalizeDomain, normalizeTenantId, readDirectoryReturn, withoutDirectoryReturn } from './directory-connect';

const GUID = '0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1f0';

describe('checkTenantId', () => {
  it('accepts an identifier and strips what a copy-paste adds around it', () => {
    expect(checkTenantId(GUID)).toEqual({ state: 'valid', value: GUID });
    expect(checkTenantId(`  {${GUID}} `)).toEqual({ state: 'valid', value: GUID });
    expect(normalizeTenantId(`"${GUID}"`)).toBe(GUID);
  });
  it('does not scold while the identifier is still being typed', () => {
    expect(checkTenantId('')).toEqual({ state: 'empty' });
    expect(checkTenantId('0f1e2d3c-4b5a')).toEqual({ state: 'partial', length: 13 });
  });
  it('names the usual confusions', () => {
    expect(checkTenantId('alice@contoso.com')).toEqual({ state: 'email' });
    expect(checkTenantId('contoso.onmicrosoft.com')).toEqual({ state: 'domain' });
    expect(checkTenantId('not an id !')).toEqual({ state: 'invalid' });
  });
  it('refuses a too long or wrong-shaped identifier', () => {
    expect(checkTenantId(`${GUID}0`).state).toBe('invalid');
    expect(checkTenantId('0f1e2d3c-4b5a-6978-8796-a5b4c3d2e1fZ').state).toBe('invalid');
  });
});

describe('checkDomain', () => {
  it('normalises like the API', () => {
    expect(normalizeDomain(' https://@Entreprise.fr/ ')).toBe('entreprise.fr');
    expect(checkDomain('@Entreprise.FR')).toEqual({ state: 'valid', value: 'entreprise.fr' });
  });
  it('offers the domain of a mail address', () => {
    expect(checkDomain('alice@entreprise.fr')).toEqual({ state: 'email', suggestion: 'entreprise.fr' });
    expect(checkDomain('alice@')).toEqual({ state: 'email', suggestion: null });
  });
  it('refuses what is not a domain', () => {
    expect(checkDomain('')).toEqual({ state: 'empty' });
    expect(checkDomain('entreprise').state).toBe('invalid');
    expect(checkDomain('-bad.fr').state).toBe('invalid');
  });
});

describe('journeyStatuses', () => {
  it('moves from identifying to authorising, and is complete only once back', () => {
    expect(journeyStatuses({ identifierValid: false })).toEqual(['current', 'todo', 'todo']);
    expect(journeyStatuses({ identifierValid: true })).toEqual(['done', 'current', 'todo']);
    expect(journeyStatuses({ identifierValid: false, done: true })).toEqual(['done', 'done', 'done']);
  });
});

describe('connectFailure', () => {
  it('sorts the stable API codes, and never guesses an unknown one', () => {
    expect(connectFailure('CONSENT_DENIED')).toBe('denied');
    expect(connectFailure('PERMISSION_DENIED')).toBe('rights');
    expect(connectFailure('GOOGLE_UNAVAILABLE')).toBe('unavailable');
    expect(connectFailure('TENANT_ALREADY_LINKED')).toBe('already');
    expect(connectFailure('STATE_EXPIRED')).toBe('expired');
    expect(connectFailure('API_DISABLED')).toBe('setup');
    expect(connectFailure('SOMETHING_NEW')).toBe('other');
    expect(connectFailure(null)).toBe('other');
  });
});

describe('readDirectoryReturn', () => {
  it('reads a success, a renewal and an error', () => {
    expect(readDirectoryReturn('?directory=1&microsoft=connected')).toEqual({ provider: 'microsoft', outcome: 'connected' });
    expect(readDirectoryReturn('?directory=1&google=renewed')).toEqual({ provider: 'google', outcome: 'renewed' });
    expect(readDirectoryReturn('?directory=1&google_error=SCOPE_MISSING')).toEqual({ provider: 'google', outcome: 'error', code: 'SCOPE_MISSING' });
    expect(readDirectoryReturn('?directory=1&microsoft_error=CONSENT_DENIED')).toEqual({ provider: 'microsoft', outcome: 'error', code: 'CONSENT_DENIED' });
  });
  it('ignores a page that was not opened by a return', () => {
    expect(readDirectoryReturn('')).toBeNull();
    expect(readDirectoryReturn('?microsoft=connected')).toBeNull();
    expect(readDirectoryReturn('?directory=1')).toBeNull();
  });
  it('cleans the address and keeps the other parameters', () => {
    expect(withoutDirectoryReturn('?directory=1&microsoft=connected&q=ana')).toBe('?q=ana');
    expect(withoutDirectoryReturn('?directory=1&google_error=X')).toBe('');
  });
});
