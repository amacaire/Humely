import { describe, expect, it } from 'vitest';
import { createColumnsBlock, createLeafBlock, emptyDocument, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';
import { allBlockIds, blockSummary, canDrop, cloneBlock, countBlocks, duplicateBlock, findBlock, flattenLayers, insertBlock, mapBlock, moveBlock, nudgeBlock, pasteBlock, removeBlock } from './doc-ops';

const text = (id: string, value = id): TemplateBlock => ({ ...createLeafBlock('TEXT', '#2563eb'), id, props: { ...(createLeafBlock('TEXT', '#2563eb') as { props: object }).props, text: value } }) as TemplateBlock;
const cols = (id: string, left: TemplateBlock[], right: TemplateBlock[]): TemplateBlock => ({ ...createColumnsBlock(2), id, props: { ...createColumnsBlock(2).props, columns: [left, right] } }) as TemplateBlock;
const doc = (blocks: TemplateBlock[]): TemplateBlockDocument => ({ ...emptyDocument(), blocks });
const ids = (d: TemplateBlockDocument) => d.blocks.map((b) => b.id);
const colIds = (d: TemplateBlockDocument, topId: string, c: number) => (d.blocks.find((b) => b.id === topId) as { props: { columns: { id: string }[][] } }).props.columns[c].map((l) => l.id);

describe('findBlock / mapBlock', () => {
  const d = doc([text('a'), cols('c', [text('l1'), text('l2')], [text('r1')]), text('z')]);
  it('locates top-level blocks and column leaves', () => {
    expect(findBlock(d, 'z')).toMatchObject({ parentId: null, index: 2 });
    expect(findBlock(d, 'l2')).toMatchObject({ parentId: 'c', columnIndex: 0, index: 1 });
    expect(findBlock(d, 'r1')).toMatchObject({ parentId: 'c', columnIndex: 1, index: 0 });
    expect(findBlock(d, 'nope')).toBeNull();
  });
  it('replaces a block wherever it is, without touching the input', () => {
    const before = JSON.stringify(d);
    const out = mapBlock(d, 'r1', (b) => ({ ...b, props: { ...b.props, text: 'changed' } }) as TemplateBlock);
    expect((findBlock(out, 'r1')!.block as { props: { text: string } }).props.text).toBe('changed');
    expect(JSON.stringify(d)).toBe(before);
    expect(mapBlock(d, 'nope', (b) => b)).toBe(d);
  });
});

describe('insert / remove', () => {
  it('inserts at an index of the top level or of a column, clamping a wild index', () => {
    const d = doc([text('a'), cols('c', [], []), text('z')]);
    expect(ids(insertBlock(d, text('n'), { parentId: null, columnIndex: 0, index: 1 }))).toEqual(['a', 'n', 'c', 'z']);
    expect(ids(insertBlock(d, text('n'), { parentId: null, columnIndex: 0, index: 99 }))).toEqual(['a', 'c', 'z', 'n']);
    expect(colIds(insertBlock(d, text('n'), { parentId: 'c', columnIndex: 1, index: 0 }), 'c', 1)).toEqual(['n']);
  });
  it('refuses to nest columns inside columns, and a column that does not exist', () => {
    const d = doc([cols('c', [], [])]);
    expect(canDrop(d, cols('x', [], []), { parentId: 'c', columnIndex: 0, index: 0 })).toBe(false);
    expect(insertBlock(d, cols('x', [], []), { parentId: 'c', columnIndex: 0, index: 0 })).toBe(d);
    expect(insertBlock(d, text('n'), { parentId: 'c', columnIndex: 5, index: 0 })).toBe(d);
    expect(insertBlock(d, text('n'), { parentId: 'text-not-columns', columnIndex: 0, index: 0 })).toBe(d);
  });
  it('removes a top-level block or a column leaf', () => {
    const d = doc([text('a'), cols('c', [text('l1'), text('l2')], [])]);
    expect(ids(removeBlock(d, 'a'))).toEqual(['c']);
    expect(colIds(removeBlock(d, 'l1'), 'c', 0)).toEqual(['l2']);
    expect(removeBlock(d, 'nope')).toBe(d);
  });
});

describe('moveBlock', () => {
  const d = doc([text('a'), text('b'), text('c'), text('d')]);
  it('reorders within the top level, counting the index BEFORE the move', () => {
    expect(ids(moveBlock(d, 'a', { parentId: null, columnIndex: 0, index: 3 }))).toEqual(['b', 'c', 'a', 'd']);
    expect(ids(moveBlock(d, 'd', { parentId: null, columnIndex: 0, index: 0 }))).toEqual(['d', 'a', 'b', 'c']);
    expect(ids(moveBlock(d, 'b', { parentId: null, columnIndex: 0, index: 4 }))).toEqual(['a', 'c', 'd', 'b']);
  });
  it('is a no-op when dropped where it already is', () => {
    expect(moveBlock(d, 'b', { parentId: null, columnIndex: 0, index: 1 })).toBe(d);
    expect(moveBlock(d, 'b', { parentId: null, columnIndex: 0, index: 2 })).toBe(d);
  });
  it('moves a block into a column and a leaf back out to the top level', () => {
    const withCols = doc([text('a'), cols('c', [text('l1')], [])]);
    const into = moveBlock(withCols, 'a', { parentId: 'c', columnIndex: 1, index: 0 });
    expect(ids(into)).toEqual(['c']);
    expect(colIds(into, 'c', 1)).toEqual(['a']);
    const out = moveBlock(into, 'l1', { parentId: null, columnIndex: 0, index: 0 });
    expect(ids(out)).toEqual(['l1', 'c']);
    expect(colIds(out, 'c', 0)).toEqual([]);
  });
  it('moves a leaf between two columns of the same block', () => {
    const w = doc([cols('c', [text('l1'), text('l2')], [text('r1')])]);
    const out = moveBlock(w, 'l1', { parentId: 'c', columnIndex: 1, index: 1 });
    expect(colIds(out, 'c', 0)).toEqual(['l2']);
    expect(colIds(out, 'c', 1)).toEqual(['r1', 'l1']);
  });
  it('never puts a columns block inside a column, nor a block inside itself', () => {
    const w = doc([cols('c1', [], []), cols('c2', [], [])]);
    expect(moveBlock(w, 'c1', { parentId: 'c2', columnIndex: 0, index: 0 })).toBe(w);
    expect(moveBlock(w, 'c1', { parentId: 'c1', columnIndex: 0, index: 0 })).toBe(w);
  });
  it('nudges up and down, and stops at the ends', () => {
    expect(ids(nudgeBlock(d, 'c', -1))).toEqual(['a', 'c', 'b', 'd']);
    expect(ids(nudgeBlock(d, 'b', 1))).toEqual(['a', 'c', 'b', 'd']);
    expect(nudgeBlock(d, 'a', -1)).toBe(d);
    expect(nudgeBlock(d, 'd', 1)).toBe(d);
  });
});

describe('clone / duplicate / paste', () => {
  it('gives a copy fresh ids all the way down, and never shares references', () => {
    const c = cols('c', [text('l1')], [text('r1')]);
    const copy = cloneBlock(c) as unknown as { id: string; props: { columns: { id: string }[][] } };
    expect(copy.id).not.toBe('c');
    expect(copy.props.columns[0][0].id).not.toBe('l1');
    expect(copy.props.columns[1][0].id).not.toBe('r1');
    copy.props.columns[0][0].id = 'mutated';
    expect((c as unknown as { props: { columns: { id: string }[][] } }).props.columns[0][0].id).toBe('l1');
  });
  it('duplicates right after the original, in its own column', () => {
    const d = doc([text('a'), cols('c', [text('l1')], [])]);
    const top = duplicateBlock(d, 'a')!;
    expect(ids(top.doc).length).toBe(3);
    expect(ids(top.doc)[1]).toBe(top.id);
    const leaf = duplicateBlock(d, 'l1')!;
    expect(colIds(leaf.doc, 'c', 0)).toEqual(['l1', leaf.id]);
    expect(duplicateBlock(d, 'nope')).toBeNull();
  });
  it('pastes after the selection (inside its column for a leaf), else at the end; columns go to the top level', () => {
    const d = doc([text('a'), cols('c', [text('l1')], []), text('z')]);
    const clip = text('clip');
    const afterTop = pasteBlock(d, clip, 'a');
    expect(ids(afterTop.doc)[1]).toBe(afterTop.id);
    const inColumn = pasteBlock(d, clip, 'l1');
    expect(colIds(inColumn.doc, 'c', 0)).toEqual(['l1', inColumn.id]);
    const atEnd = pasteBlock(d, clip, null);
    expect(ids(atEnd.doc).at(-1)).toBe(atEnd.id);
    const columnsFromLeaf = pasteBlock(d, cols('cc', [], []), 'l1');
    expect(ids(columnsFromLeaf.doc)).toEqual(['a', 'c', columnsFromLeaf.id, 'z']);
  });
});

describe('layers', () => {
  const d = doc([text('a', 'Bonjour le monde'), cols('c', [text('l1')], [text('r1')])]);
  it('flattens in reading order with the depth of column leaves', () => {
    const layers = flattenLayers(d);
    expect(layers.map((l) => [l.id, l.depth])).toEqual([['a', 0], ['c', 0], ['l1', 1], ['r1', 1]]);
    expect(layers[2].columnLabel).toBe('Colonne 1');
    expect(layers[3].columnLabel).toBe('Colonne 2');
  });
  it('summarises a block by kind and a hint of its content', () => {
    expect(blockSummary(d.blocks[0])).toBe('Paragraphe · Bonjour le monde');
    expect(blockSummary(text('x', '   '))).toBe('Paragraphe');
    expect(blockSummary(text('x', 'a'.repeat(80))).endsWith('…')).toBe(true);
  });
  it('counts and lists every block', () => {
    expect(countBlocks(d)).toBe(4);
    expect(allBlockIds(d)).toEqual(['a', 'c', 'l1', 'r1']);
  });
});
