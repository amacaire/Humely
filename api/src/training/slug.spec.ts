import { slugCandidate, slugify } from './slug';

describe('slugify', () => {
  it('removes accents, lowercases and hyphenates', () => {
    expect(slugify('Politique de sécurité informatique — ACME')).toBe('politique-de-securite-informatique-acme');
    expect(slugify('  Sécuriser ses mots de passe  ')).toBe('securiser-ses-mots-de-passe');
  });
  it('never returns an empty slug', () => {
    expect(slugify('!!!')).toBe('formation');
    expect(slugify('')).toBe('formation');
  });
  it('is bounded and never ends with a hyphen', () => {
    const slug = slugify(`${'a'.repeat(139)} b`);
    expect(slug.length).toBeLessThanOrEqual(140);
    expect(slug.endsWith('-')).toBe(false);
  });
  it('never yields anything but [a-z0-9-]', () => {
    expect(slugify('Ré<script>alert(1)</script>ponse / ../etc')).toMatch(/^[a-z0-9-]+$/);
  });
});

describe('slugCandidate', () => {
  it('suffixes from the second attempt', () => {
    expect([0, 1, 2].map((n) => slugCandidate('phishing', n))).toEqual(['phishing', 'phishing-2', 'phishing-3']);
  });
});
