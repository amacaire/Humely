import { describe, expect, it } from 'vitest';
import { insertLink, insertVariable, toggleWrap } from './rich-text';

describe('rich-text edits', () => {
  it('wraps a selection in bold and keeps it selected', () => {
    expect(toggleWrap('Un mot ici', 3, 6, '**')).toEqual({ value: 'Un **mot** ici', start: 5, end: 8 });
  });
  it('unwraps when the selection is already wrapped (markers around, or inside)', () => {
    expect(toggleWrap('Un **mot** ici', 5, 8, '**')).toEqual({ value: 'Un mot ici', start: 3, end: 6 });
    expect(toggleWrap('Un **mot** ici', 3, 10, '**')).toEqual({ value: 'Un mot ici', start: 3, end: 6 });
  });
  it('does not mistake bold for italic', () => {
    expect(toggleWrap('Un **mot** ici', 5, 8, '*').value).toBe('Un ***mot*** ici');
  });
  it('with no selection, leaves the caret between the markers', () => {
    expect(toggleWrap('ab', 1, 1, '*')).toEqual({ value: 'a**b', start: 2, end: 2 });
  });
  it('builds a link from the selection, and from a default label', () => {
    expect(insertLink('Voir le site', 5, 12, 'https://exemple.fr')).toEqual({ value: 'Voir [le site](https://exemple.fr)', start: 6, end: 13 });
    expect(insertLink('', 0, 0, ' {{link}} ').value).toBe('[lien]({{link}})');
    expect(insertLink('[a]\nb', 0, 5, 'https://x.fr').value).toBe('[a  b](https://x.fr)');
  });
  it('inserts a variable at the caret, replacing a selection', () => {
    expect(insertVariable('Bonjour , ok', 8, 8, 'first_name')).toEqual({ value: 'Bonjour {{first_name}}, ok', start: 26 - 4, end: 26 - 4 });
    expect(insertVariable('Bonjour XXX', 8, 11, 'last_name').value).toBe('Bonjour {{last_name}}');
  });
});
