import { describe, expect, it } from 'vitest';
import { PublicApiError } from './api';
import { addressProblem, cleanAddress, failureOf, organisationHint, resendWait } from './link-request';

describe('cleanAddress', () => {
  it('removes what a copy-paste adds around or inside an address', () => {
    expect(cleanAddress('  camille@example.com ')).toBe('camille@example.com');
    expect(cleanAddress('<camille@example.com>')).toBe('camille@example.com');
    expect(cleanAddress('mailto:camille@example.com')).toBe('camille@example.com');
    expect(cleanAddress('camille@exam​ple.com')).toBe('camille@example.com');
    expect(cleanAddress('camille @ example.com')).toBe('camille@example.com');
  });
});

describe('addressProblem', () => {
  it('lets a plain address through, with or without subdomains, plus signs and accents in the name', () => {
    for (const ok of ['a@b.fr', 'camille.dupont@entreprise.fr', 'c+tag@mail.example.co.uk', 'élodie@example.com', ' camille@example.com ']) expect(addressProblem(ok)).toBeNull();
  });
  it('says "empty" for nothing, "incomplete" for what is plainly a typo', () => {
    expect(addressProblem('')).toBe('empty');
    expect(addressProblem('   ')).toBe('empty');
    for (const bad of ['camille', 'camille@', '@example.com', 'camille@example', 'camille@@example.com', 'camille@example.', 'camille@.com']) expect(addressProblem(bad)).toBe('incomplete');
  });
});

describe('failureOf', () => {
  it('tells an invalid address, a throttle and anything else apart', () => {
    expect(failureOf(new PublicApiError('x', 400))).toBe('invalid');
    expect(failureOf(new PublicApiError('x', 429))).toBe('rate');
    expect(failureOf(new PublicApiError('x', 500))).toBe('unavailable');
    expect(failureOf(new TypeError('Failed to fetch'))).toBe('unavailable');
  });
});

describe('resendWait', () => {
  it('counts down from the delay and stops at zero', () => {
    expect(resendWait(0, 0, 30)).toBe(30);
    expect(resendWait(0, 1_000, 30)).toBe(29);
    expect(resendWait(0, 29_500, 30)).toBe(1);
    expect(resendWait(0, 30_000, 30)).toBe(0);
    expect(resendWait(0, 90_000, 30)).toBe(0);
  });
});

describe('organisationHint', () => {
  it('keeps a slug and drops everything else', () => {
    expect(organisationHint('humely-demo')).toBe('humely-demo');
    for (const bad of [null, undefined, '', 'Humely Demo', 'a/b', '<x>', '-a']) expect(organisationHint(bad)).toBeNull();
  });
});
