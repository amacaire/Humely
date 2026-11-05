import { describe, expect, it } from 'vitest';
import { ORGANIZATION_NAME_MAX, defaultLocation, normalizeOrganizationName, organizationNameError, timezoneAfterCountry, timezoneError } from './organization-form';

describe('organizationNameError', () => {
  it('asks for a name, and for at least two characters', () => {
    expect(organizationNameError('')).toMatch(/Donnez un nom/);
    expect(organizationNameError('   \n ')).toMatch(/Donnez un nom/);
    expect(organizationNameError('x')).toMatch(/au moins 2/);
    expect(organizationNameError(' a ')).toMatch(/au moins 2/);
  });
  it('accepts a normal name, spaces and accents included', () => {
    expect(organizationNameError('Client Acme SAS')).toBeNull();
    expect(organizationNameError('Société Générale — Agence Lyon')).toBeNull();
    expect(organizationNameError('ab')).toBeNull();
  });
  it('counts the name as it will be sent: inner spaces collapsed', () => {
    expect(normalizeOrganizationName('  Client    Acme \n SAS ')).toBe('Client Acme SAS');
    expect(organizationNameError('a' + ' '.repeat(50) + 'b')).toBeNull();
  });
  it('refuses a name past the maximum', () => {
    expect(organizationNameError('a'.repeat(ORGANIZATION_NAME_MAX))).toBeNull();
    expect(organizationNameError('a'.repeat(ORGANIZATION_NAME_MAX + 1))).toMatch(/ne doit pas dépasser/);
  });
});

describe('defaultLocation', () => {
  it('uses the browser zone when it belongs to a known country — a coherent pair', () => {
    expect(defaultLocation('Europe/Brussels')).toEqual({ country: 'BE', timezone: 'Europe/Brussels' });
    expect(defaultLocation('Indian/Reunion')).toEqual({ country: 'RE', timezone: 'Indian/Reunion' });
  });
  it('falls back to France / Paris — never "France + UTC" or a foreign zone under France', () => {
    expect(defaultLocation('UTC')).toEqual({ country: 'FR', timezone: 'Europe/Paris' });
    expect(defaultLocation('America/Chicago')).toEqual({ country: 'FR', timezone: 'Europe/Paris' });
    expect(defaultLocation(null)).toEqual({ country: 'FR', timezone: 'Europe/Paris' });
    expect(defaultLocation('Not/AZone')).toEqual({ country: 'FR', timezone: 'Europe/Paris' });
  });
});

describe('timezoneAfterCountry', () => {
  it('follows the country until the person chose a zone', () => {
    expect(timezoneAfterCountry('BE', 'Europe/Paris', false)).toBe('Europe/Brussels');
    expect(timezoneAfterCountry('BE', 'Europe/Paris', true)).toBe('Europe/Paris');
  });
  it('keeps the current zone for a country with no default', () => {
    expect(timezoneAfterCountry('AD', 'Europe/Paris', false)).toBe('Europe/Paris');
  });
});

describe('timezoneError', () => {
  it('accepts an IANA zone and refuses the rest', () => {
    expect(timezoneError('Europe/Paris')).toBeNull();
    expect(timezoneError('Paris')).toMatch(/fuseau/);
    expect(timezoneError('')).toMatch(/fuseau/);
  });
});
