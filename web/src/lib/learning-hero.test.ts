import { describe, expect, it } from 'vitest';
import { splitHeadline } from './learning-hero';
import { LOCALES, UI } from './learning-i18n';

describe('splitHeadline', () => {
  it('splits around the emphasised phrase', () => {
    expect(splitHeadline('C’était une simulation de phishing', 'simulation de phishing')).toEqual(['C’était une ', 'simulation de phishing', '']);
  });
  it('leaves the text whole when the phrase is absent or empty', () => {
    expect(splitHeadline('Bonjour', 'phishing')).toEqual(['Bonjour', '', '']);
    expect(splitHeadline('Bonjour', '')).toEqual(['Bonjour', '', '']);
  });
});

describe('the headline of the reveal page, in every language and for every path', () => {
  for (const locale of LOCALES) {
    for (const path of ['DETECTED', 'CREDENTIAL', 'CLICKED', 'VIEWED'] as const) {
      it(`${locale}/${path}: the emphasised phrase is in the sentence`, () => {
        const { text, highlight, lead } = UI[locale].hero[path];
        expect(text).toContain(highlight);
        if (lead) expect(lead).toMatch(/[!]$/);
      });
    }
  }
  it('only a detection is congratulated; nobody who clicked is told off', () => {
    expect(UI.fr.hero.DETECTED.lead).toMatch(/Bien joué/);
    for (const path of ['CREDENTIAL', 'CLICKED', 'VIEWED'] as const) expect(UI.fr.hero[path].lead ?? '').not.toMatch(/Bien joué|Perdu|Raté/);
  });
  it('a lead-in never breaks away from its exclamation mark (no-break space in French)', () => {
    expect(UI.fr.hero.CLICKED.lead).toBe('Oups !');
  });
});
