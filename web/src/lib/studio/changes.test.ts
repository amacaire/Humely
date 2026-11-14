import { describe, expect, it } from 'vitest';
import { createColumnsBlock, createLeafBlock, emptyDocument, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';
import { describeChanges } from './changes';

const text = (id: string, over: Record<string, unknown> = {}): TemplateBlock => { const b = createLeafBlock('HEADING', '#000'); return { ...b, id, props: { ...b.props, text: 'Titre', ...over } } as TemplateBlock; };
const doc = (blocks: TemplateBlock[], tokens = {}): TemplateBlockDocument => ({ ...emptyDocument(), blocks, designTokens: { ...emptyDocument().designTokens, ...tokens } });

describe('describeChanges', () => {
  it('says nothing when nothing changed', () => {
    const d = doc([text('a')]);
    expect(describeChanges(d, structuredClone(d))).toEqual([]);
  });
  it('lists the page-level changes and the block-level ones, with their old and new values', () => {
    const before = doc([text('a', { color: '#111111', fontSize: 24 })]);
    const after = doc([text('a', { color: '#0f172a', fontSize: 30 })], { primaryColor: '#7c3aed' });
    const c = describeChanges(before, after);
    expect(c).toContainEqual({ scope: 'Page', what: 'couleur principale', from: '#2563eb', to: '#7c3aed' });
    expect(c).toContainEqual({ scope: 'Titre', what: 'couleur', from: '#111111', to: '#0f172a' });
    expect(c).toContainEqual({ scope: 'Titre', what: 'taille', from: '24', to: '30' });
  });
  it('sees container changes and shortens a long text', () => {
    const before = doc([text('a')]);
    const long = 'x'.repeat(100);
    const after = doc([{ ...text('a', { text: long }), container: { backgroundColor: null, paddingTop: 24, paddingBottom: 8, paddingX: 0 } } as TemplateBlock]);
    const c = describeChanges(before, after);
    expect(c.find((x) => x.what === 'marge haute')).toMatchObject({ from: '8', to: '24' });
    expect(c.find((x) => x.what === 'texte')!.to.endsWith('…')).toBe(true);
  });
  it('reaches blocks inside columns', () => {
    const cols = (leaf: TemplateBlock): TemplateBlock => ({ ...createColumnsBlock(2), id: 'c', props: { ...createColumnsBlock(2).props, columns: [[leaf], []] } }) as TemplateBlock;
    const c = describeChanges(doc([cols(text('l', { color: '#111111' }))]), doc([cols(text('l', { color: '#ffffff' }))]));
    expect(c).toHaveLength(1);
    expect(c[0]).toMatchObject({ what: 'couleur', from: '#111111', to: '#ffffff' });
  });
  it('shows booleans and removed values readably', () => {
    const c = describeChanges(doc([text('a', { bold: false })]), doc([text('a', { bold: true })]));
    expect(c[0]).toMatchObject({ what: 'gras', from: 'non', to: 'oui' });
  });
});
