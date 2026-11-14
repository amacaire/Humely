import { describe, expect, it } from 'vitest';
import { createColumnsBlock, createLeafBlock, emptyDocument, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';
import { describeDiff, diffDocuments } from './diff';

const text = (id: string, value: string): TemplateBlock => ({ ...createLeafBlock('TEXT', '#000'), id, props: { ...(createLeafBlock('TEXT', '#000') as { props: object }).props, text: value } }) as TemplateBlock;
const doc = (blocks: TemplateBlock[], tokens = {}): TemplateBlockDocument => ({ ...emptyDocument(), blocks, designTokens: { ...emptyDocument().designTokens, ...tokens } });

describe('diffDocuments', () => {
  it('reports identical documents as identical', () => {
    const d = doc([text('a', 'x')]);
    expect(diffDocuments(d, structuredClone(d)).identical).toBe(true);
    expect(describeDiff(diffDocuments(d, d))).toBe('Identique à la version actuelle.');
  });
  it('matches blocks by id: added, removed, changed', () => {
    const from = doc([text('a', 'un'), text('b', 'deux')]);
    const to = doc([text('a', 'un modifié'), text('c', 'trois')]);
    const d = diffDocuments(from, to);
    expect(d.added).toHaveLength(1);
    expect(d.removed).toHaveLength(1);
    expect(d.changed).toHaveLength(1);
    expect(describeDiff(d)).toBe('1 bloc ajouté · 1 retiré · 1 modifié');
  });
  it('sees the look and the preheader change on their own', () => {
    const base = doc([text('a', 'x')]);
    expect(diffDocuments(base, doc([text('a', 'x')], { primaryColor: '#000000' })).lookChanged).toBe(true);
    expect(diffDocuments(base, { ...base, preheader: 'Bonjour' }).preheaderChanged).toBe(true);
  });
  it('compares the leaves inside columns as blocks of their own', () => {
    const cols = (leaf: TemplateBlock): TemplateBlock => ({ ...createColumnsBlock(2), id: 'c', props: { ...createColumnsBlock(2).props, columns: [[leaf], []] } }) as TemplateBlock;
    const d = diffDocuments(doc([cols(text('l', 'avant'))]), doc([cols(text('l', 'après'))]));
    expect(d.changed).toHaveLength(1);
    expect(d.added).toHaveLength(0);
  });
});
