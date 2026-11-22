import { describe, expect, it } from 'vitest';
import { emptyDocument, createLeafBlock, createColumnsBlock, type TemplateBlockDocument } from '../template-blocks';
import { withImagePlaceholders } from './placeholders';

const PLACEHOLDER = 'data:image/png;base64,AAAA';
const docWith = (...blocks: TemplateBlockDocument['blocks']): TemplateBlockDocument => ({ ...emptyDocument(), blocks });

describe('withImagePlaceholders', () => {
  it('gives an empty image a stand-in, and leaves the original document untouched', () => {
    const image = createLeafBlock('IMAGE', '#2563eb');
    const doc = docWith(image);
    const out = withImagePlaceholders(doc, PLACEHOLDER);
    expect(out.blocks[0].type === 'IMAGE' && out.blocks[0].props.src).toBe(PLACEHOLDER);
    expect(image.type === 'IMAGE' && image.props.src).toBe('');
  });
  it('reaches an image inside a column', () => {
    const columns = createColumnsBlock(2);
    columns.props.columns[1].push(createLeafBlock('IMAGE', '#2563eb') as never);
    const out = withImagePlaceholders(docWith(columns), PLACEHOLDER);
    const inner = out.blocks[0].type === 'COLUMNS' ? out.blocks[0].props.columns[1][0] : null;
    expect(inner?.type === 'IMAGE' && inner.props.src).toBe(PLACEHOLDER);
  });
  it('keeps an image that already has a picture, and returns the same object when nothing changes', () => {
    const image = createLeafBlock('IMAGE', '#2563eb');
    if (image.type === 'IMAGE') image.props.src = 'https://example.com/a.png';
    const doc = docWith(image, createLeafBlock('TEXT', '#2563eb'));
    expect(withImagePlaceholders(doc, PLACEHOLDER)).toBe(doc);
  });
});
