import { describe, expect, it } from 'vitest';
import { dnsRequestText, parseDomainInput, senderCheck } from './sending-domain';

describe('parseDomainInput', () => {
  it('accepts a domain, and forgives capitals, https and a path while saying so', () => {
    expect(parseDomainInput('exemple.fr')).toEqual({ value: 'exemple.fr', error: null, fixed: null });
    expect(parseDomainInput('  HTTPS://Exemple.FR/accueil ')).toEqual({ value: 'exemple.fr', error: null, fixed: 'exemple.fr' });
    expect(parseDomainInput('mail.exemple.co.uk').error).toBeNull();
  });
  it('explains an e-mail address and offers its domain', () => {
    const r = parseDomainInput('marie@exemple.fr');
    expect(r.error).toContain('pas une adresse e-mail');
    expect(r.value).toBe('exemple.fr');
  });
  it('explains a missing extension, spaces and forbidden characters', () => {
    expect(parseDomainInput('exemple').error).toContain('extension');
    expect(parseDomainInput('mon exemple.fr').error).toContain('espace');
    expect(parseDomainInput('exem_ple.fr').error).toContain('lettres');
    expect(parseDomainInput('-exemple.fr').error).toContain('lettres');
    expect(parseDomainInput('exemple.f1').error).toContain('extension');
  });
  it('says nothing about an empty field', () => expect(parseDomainInput('  ')).toEqual({ value: '', error: null, fixed: null }));
});

describe('senderCheck', () => {
  const verified = { domain: 'exemple.fr', status: 'VERIFIED' };
  it('matches the verified domain and its subdomains', () => {
    expect(senderCheck('simulation@exemple.fr', verified)).toBe('match');
    expect(senderCheck('a@mail.exemple.fr', verified)).toBe('match');
  });
  it('does not take a look-alike for a subdomain', () => expect(senderCheck('a@evilexemple.fr', verified)).toBe('mismatch'));
  it('tells apart: no sender, no domain, a domain not yet proved, another domain', () => {
    expect(senderCheck('', verified)).toBe('no-sender');
    expect(senderCheck('a@exemple.fr', null)).toBe('no-domain');
    expect(senderCheck('a@exemple.fr', { domain: 'exemple.fr', status: 'NOT_CONFIGURED' })).toBe('no-domain');
    expect(senderCheck('a@exemple.fr', { domain: 'exemple.fr', status: 'PENDING' })).toBe('unverified');
    expect(senderCheck('toto@gmail.com', verified)).toBe('mismatch');
  });
});

describe('dnsRequestText', () => {
  it('hands over the three facts of the record', () => {
    const text = dnsRequestText('exemple.fr', { name: '_phishaware-verification.exemple.fr', value: 'abc123' });
    expect(text).toContain('Nom : _phishaware-verification.exemple.fr');
    expect(text).toContain('Valeur : abc123');
    expect(text).toContain('TXT');
  });
});
