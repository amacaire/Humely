import { describe, expect, it } from 'vitest';
import { emptyDocument, createLeafBlock } from '../template-blocks';
import { documentStrings, fillSample, isKnownVariable, STUDIO_VARIABLES, unknownVariablesIn, variablesIn } from './variables';

describe('studio variables', () => {
  it('lists the variables the server renders, each with a description and a sample', () => {
    expect(STUDIO_VARIABLES.map((v) => v.key)).toEqual(['first_name', 'last_name', 'email', 'company_name', 'campaign_name', 'campaign_date', 'link', 'date', 'date_time']);
    for (const v of STUDIO_VARIABLES) { expect(v.description.length).toBeGreaterThan(10); expect(v.sample).not.toBe(''); }
    expect(isKnownVariable('first_name')).toBe(true);
    expect(isKnownVariable('password')).toBe(false);
  });

  it('finds variables once each, with or without inner spaces', () => {
    expect(variablesIn('Bonjour {{first_name}} {{ first_name }}, {{link}}')).toEqual(['first_name', 'link']);
  });

  it('flags unknown and malformed placeholders, not the known ones', () => {
    expect(unknownVariablesIn('{{first_name}} {{prenom}} {{first-name}} {{ }} {{12}}')).toEqual(['{{prenom}}', '{{first-name}}', '{{}}', '{{12}}']);
    expect(unknownVariablesIn('Aucune variable ici')).toEqual([]);
  });

  it('fills the preview with test data and leaves unknown placeholders visible', () => {
    expect(fillSample('Bonjour {{first_name}} {{inconnue}}')).toBe('Bonjour Jean {{inconnue}}');
    expect(fillSample('{{first_name}}', { first_name: 'Zoé' })).toBe('Zoé');
  });

  it('collects every string of a document that can carry a variable, with its block', () => {
    const doc = emptyDocument();
    const text = createLeafBlock('TEXT', '#2563eb');
    const list = createLeafBlock('LIST', '#2563eb');
    if (text.type === 'TEXT') text.props.text = 'Salut {{prenom}}';
    if (list.type === 'LIST') list.props.items = ['a {{first_name}}', 'b'];
    doc.blocks = [text, list];
    doc.preheader = 'Aperçu {{company_name}}';
    const strings = documentStrings(doc, ['Objet {{x}}']);
    expect(strings.map((s) => s.text)).toEqual(expect.arrayContaining(['Objet {{x}}', 'Aperçu {{company_name}}', 'Salut {{prenom}}', 'a {{first_name}}']));
    expect(strings.find((s) => s.text === 'Salut {{prenom}}')?.blockId).toBe(text.id);
    expect(strings.find((s) => s.text === 'Aperçu {{company_name}}')?.blockId).toBeUndefined();
  });
});
