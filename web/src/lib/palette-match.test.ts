import { describe, expect, it } from 'vitest';
import { fold, highlightRanges, pageScore, tokensOf } from './palette-match';

const marked = (text: string, query: string) => highlightRanges(text, query).map(([a, b]) => text.slice(a, b));

describe('global search matching', () => {
  it('folds accents, case and the punctuation inside words', () => {
    expect(fold('Modèles d’e-mails')).toBe('modeles demails');
    expect(tokensOf('  Modèles   EMAIL ')).toEqual(['modeles', 'email']);
  });

  it('needs every word typed, wherever it is', () => {
    const page = { label: 'Modèles de campagnes', area: 'Simulateur', keywords: 'scénarios' };
    expect(pageScore(tokensOf('modele campagne'), page)).not.toBeNull();
    expect(pageScore(tokensOf('campagne academie'), page)).toBeNull();
    expect(pageScore(tokensOf('simulateur'), page)).not.toBeNull();
    expect(pageScore(tokensOf('scenarios'), page)).not.toBeNull();
    expect(pageScore([], page)).toBe(0);
  });

  it('ranks a title word starting with the query before the same text inside a word, the area and the keywords', () => {
    const tokens = tokensOf('camp');
    const title = pageScore(tokens, { label: 'Campagnes' })!;
    const inside = pageScore(tokens, { label: 'Modèles de campagnes' })!;
    const insideWord = pageScore(tokens, { label: 'Décamper' })!;
    const area = pageScore(tokens, { label: 'Pages', area: 'Campagnes' })!;
    const keywords = pageScore(tokens, { label: 'Pages', keywords: 'campagne' })!;
    expect(title).toBe(0);
    expect(inside).toBe(0); // "campagnes" starts a word of the title
    expect(insideWord).toBe(1);
    expect(area).toBe(2);
    expect(keywords).toBe(4);
    expect([title, insideWord, area, keywords]).toEqual([...[title, insideWord, area, keywords]].sort((a, b) => a - b));
  });

  it('counts the word after an elision or a hyphen as starting a word', () => {
    expect(pageScore(tokensOf('email'), { label: 'Modèles d’e-mails' })).toBe(0);
    expect(pageScore(tokensOf('mail'), { label: 'Modèles d’e-mails' })).toBe(0);
    expect(pageScore(tokensOf('mails'), { label: 'Hommails' })).toBe(1);
  });

  it('emphasises the letters typed, on the original text, accents included', () => {
    expect(marked('Modèles de campagnes', 'modeles')).toEqual(['Modèles']);
    expect(marked('Modèles de campagnes', 'camp')).toEqual(['camp']);
    expect(marked('Modèles d’e-mails', 'email')).toEqual(['e-mail']);
    expect(marked('Modèles de campagnes', 'mod camp')).toEqual(['Mod', 'camp']);
    expect(marked('Campagnes', '')).toEqual([]);
    expect(marked('Campagnes', 'zzz')).toEqual([]);
  });

  it('prefers the start of a word to an earlier match inside another', () => {
    expect(highlightRanges('Décamper campagne', 'camp')).toEqual([[9, 13]]);
  });

  it('merges overlapping stretches', () => {
    expect(marked('Résultats de simulation', 'resul result')).toEqual(['Résult']);
  });
});
