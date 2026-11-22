import { describe, expect, it } from 'vitest';
import { format, translate } from './translate';

describe('format', () => {
  it('leaves a text without braces untouched, apostrophes included', () => {
    expect(format('L’équipe d\'Alice', undefined, 'fr')).toBe('L’équipe d\'Alice');
  });

  it('fills variables and leaves an unknown one visible', () => {
    expect(format('Bonjour {name}, {n} messages', { name: 'Léa', n: 3 }, 'fr')).toBe('Bonjour Léa, 3 messages');
    expect(format('Bonjour {name}', {}, 'fr')).toBe('Bonjour {name}');
  });

  it('picks the plural form of the language: French counts 0 and 1 as singular, English only 1', () => {
    const fr = '{count, plural, one {# collaborateur} other {# collaborateurs}}';
    const en = '{count, plural, one {# employee} other {# employees}}';
    expect(format(fr, { count: 0 }, 'fr')).toBe('0 collaborateur');
    expect(format(fr, { count: 2 }, 'fr')).toBe('2 collaborateurs');
    expect(format(en, { count: 0 }, 'en')).toBe('0 employees');
    expect(format(en, { count: 1 }, 'en')).toBe('1 employee');
  });

  it('supports an exact case and variables inside a plural branch', () => {
    const text = '{count, plural, =0 {Aucune campagne pour {org}} one {# campagne} other {# campagnes}}';
    expect(format(text, { count: 0, org: 'Acme' }, 'fr')).toBe('Aucune campagne pour Acme');
    expect(format(text, { count: 12, org: 'Acme' }, 'fr')).toBe('12 campagnes');
  });

  it('formats a large count with the language’s grouping', () => {
    expect(format('{count, plural, other {# lignes}}', { count: 12500 }, 'en')).toBe('12,500 lignes');
  });
});

describe('translate', () => {
  it('returns the French source for French, and for an English text that has no entry yet', () => {
    expect(translate('fr', 'Texte jamais traduit')).toBe('Texte jamais traduit');
    expect(translate('en', 'Texte jamais traduit')).toBe('Texte jamais traduit');
  });
});
