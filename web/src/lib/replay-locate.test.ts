import { describe, expect, it } from 'vitest';
import { locateInTexts } from './replay-locate';

const slice = (texts: string[], span: NonNullable<ReturnType<typeof locateInTexts>>) =>
  texts.map((t, i) => (i < span.start.node || i > span.end.node ? '' : t.slice(i === span.start.node ? span.start.offset : 0, i === span.end.node ? span.end.offset : t.length))).join('');

describe('locating a clue in the nodes of the real message', () => {
  it('finds a phrase in one node, whatever the case and the spacing', () => {
    const texts = ['Bonjour Alex,', 'Pour consulter le détail et  CONFIRMER les\n nouveaux éléments, une nouvelle authentification'];
    const span = locateInTexts(texts, 'confirmer les nouveaux éléments');
    expect(span && slice(texts, span)).toBe('CONFIRMER les\n nouveaux éléments');
    expect(span?.start.node).toBe(1);
  });

  it('finds a phrase cut by an inline tag, across several nodes', () => {
    const texts = ['Pour ', 'confirmer', ' les nouveaux ', 'éléments', ' maintenant'];
    const span = locateInTexts(texts, 'Confirmer les nouveaux éléments');
    expect(span).toEqual({ start: { node: 1, offset: 0 }, end: { node: 3, offset: 8 } });
  });

  it('finds a phrase that crosses table cells', () => {
    const texts = ['Montant', '+ 18 500 € (révisé)'];
    const span = locateInTexts(texts, 'Montant + 18 500 €');
    expect(span).toEqual({ start: { node: 0, offset: 0 }, end: { node: 1, offset: 10 } });
  });

  it('says nothing when the phrase is not in the message, or empty', () => {
    expect(locateInTexts(['Bonjour'], 'absent')).toBeNull();
    expect(locateInTexts(['Bonjour'], '   ')).toBeNull();
    expect(locateInTexts([], 'x')).toBeNull();
  });

  it('keeps the first occurrence', () => {
    const texts = ['urgent', ' puis encore urgent'];
    expect(locateInTexts(texts, 'urgent')?.start).toEqual({ node: 0, offset: 0 });
  });
});
