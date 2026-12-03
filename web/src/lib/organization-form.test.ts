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

describe('owner e-mail, countries, and what a model brings', () => {
  it('accepts an empty owner (the invitation is optional) and one plain address, nothing else', async () => {
    const { ownerEmailError, ownerEmailValid } = await import('./organization-form');
    expect(ownerEmailError('')).toBeNull();
    expect(ownerEmailError('   ')).toBeNull();
    expect(ownerEmailError('direction@client.fr')).toBeNull();
    expect(ownerEmailError(' Direction@Client.FR ')).toBeNull();
    for (const bad of ['direction', 'a@b', 'a@b.c', 'a b@client.fr', 'a@client.fr, b@client.fr', 'Jane <a@client.fr>']) expect(ownerEmailValid(bad)).toBe(false);
  });
  it('finds a country by what is typed, accents and case aside', async () => {
    const { filterCountries } = await import('./organization-form');
    const list = [{ label: 'France' }, { label: 'Côte d’Ivoire' }, { label: 'États-Unis' }, { label: 'Allemagne' }];
    expect(filterCountries(list, 'cote').map((c) => c.label)).toEqual(['Côte d’Ivoire']);
    expect(filterCountries(list, 'ETATS').map((c) => c.label)).toEqual(['États-Unis']);
    expect(filterCountries(list, '  ')).toHaveLength(4);
    expect(filterCountries(list, 'zzz')).toEqual([]);
  });
  it('never lists an employee, an access or a contact among what is copied', async () => {
    const { TEMPLATE_COPIED, TEMPLATE_NEVER } = await import('./organization-form');
    for (const never of ['Employés', 'Accès et membres', 'Contacts', 'Réglages d’envoi (SMTP)']) { expect(TEMPLATE_NEVER).toContain(never); expect(TEMPLATE_COPIED).not.toContain(never); }
    expect(TEMPLATE_COPIED).toContain('Assistant Humely');
  });
});
