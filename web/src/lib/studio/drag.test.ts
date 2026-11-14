import { describe, expect, it } from 'vitest';
import { createColumnsBlock, createLeafBlock, emptyDocument, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';
import { columnDomId, domId, resolveDrop, resolveLayerDrop, type Rects } from './drag';

const t = (id: string): TemplateBlock => ({ ...createLeafBlock('TEXT', '#000'), id });
const cols = (id: string, left: TemplateBlock[], right: TemplateBlock[]): TemplateBlock => ({ ...createColumnsBlock(2), id, props: { ...createColumnsBlock(2).props, columns: [left, right] } }) as TemplateBlock;
const doc = (blocks: TemplateBlock[]): TemplateBlockDocument => ({ ...emptyDocument(), blocks });
const TEXT = { type: 'TEXT' } as const;
const COLS = { type: 'COLUMNS' } as const;

describe('ids', () => {
  it('mirror the server: a safe subset, prefixed', () => {
    expect(domId('blk_ab-1')).toBe('b-blk_ab-1');
    expect(domId('x" onmouseover="y')).toBe('b-xonmouseovery');
    expect(columnDomId('c1', 1)).toBe('bc-c1-1');
  });
});

describe('resolveDrop — top level', () => {
  const d = doc([t('a'), t('b'), t('c')]);
  const rects: Rects = { [domId('a')]: [20, 0, 400, 100], [domId('b')]: [20, 100, 400, 100], [domId('c')]: [20, 200, 400, 100] };
  it('drops before the first block whose middle is below the pointer', () => {
    expect(resolveDrop(d, rects, 100, 10, TEXT)!.target.index).toBe(0);
    expect(resolveDrop(d, rects, 100, 160, TEXT)!.target.index).toBe(2);
    expect(resolveDrop(d, rects, 100, 99, TEXT)!.target.index).toBe(1);
  });
  it('drops at the end below the last block, with a line at its bottom edge', () => {
    const r = resolveDrop(d, rects, 100, 290, TEXT)!;
    expect(r.target.index).toBe(3);
    expect(r.indicator.y).toBeCloseTo(300 - 1.5);
    expect(r.indicator.w).toBe(400);
  });
  it('ignores the moved block when working out its own neighbours', () => {
    // Moving "b": dropping around its own slot lands on the index that means "where it already is".
    const r = resolveDrop(d, rects, 100, 150, TEXT, 'b')!;
    expect(r.target.index).toBe(2); // before "c" — the full-list index
  });
  it('offers an empty slot when the page has no block yet', () => {
    const r = resolveDrop(doc([]), {}, 50, 50, TEXT)!;
    expect(r.target).toEqual({ parentId: null, columnIndex: 0, index: 0 });
    expect(r.indicator.kind).toBe('slot');
  });
});

describe('resolveDrop — columns', () => {
  const d = doc([t('a'), cols('c', [t('l1'), t('l2')], [])]);
  const rects: Rects = {
    [domId('a')]: [0, 0, 400, 60],
    [domId('c')]: [0, 60, 400, 200],
    [columnDomId('c', 0)]: [0, 60, 200, 200], [columnDomId('c', 1)]: [200, 60, 200, 200],
    [domId('l1')]: [0, 60, 200, 80], [domId('l2')]: [0, 140, 200, 80],
  };
  it('inserts among a column\'s leaves when the pointer is inside that column', () => {
    expect(resolveDrop(d, rects, 100, 150, TEXT)!.target).toEqual({ parentId: 'c', columnIndex: 0, index: 1 });
    expect(resolveDrop(d, rects, 100, 70, TEXT)!.target).toEqual({ parentId: 'c', columnIndex: 0, index: 0 });
    expect(resolveDrop(d, rects, 100, 250, TEXT)!.target).toEqual({ parentId: 'c', columnIndex: 0, index: 2 });
  });
  it('offers the whole empty column as a slot', () => {
    const r = resolveDrop(d, rects, 300, 100, TEXT)!;
    expect(r.target).toEqual({ parentId: 'c', columnIndex: 1, index: 0 });
    expect(r.indicator.kind).toBe('slot');
  });
  it('never drops a columns block inside a column: it falls back to the top level', () => {
    const r = resolveDrop(d, rects, 100, 150, COLS)!;
    expect(r.target.parentId).toBeNull();
  });
  it('does not treat the columns block being moved as a target for its own children', () => {
    const r = resolveDrop(d, rects, 100, 150, COLS, 'c')!;
    expect(r.target.parentId).toBeNull();
  });
});

describe('resolveLayerDrop', () => {
  const rows = [
    { id: 'a', parentId: null, columnIndex: 0, index: 0, rect: [0, 0, 200, 30] as [number, number, number, number] },
    { id: 'c', parentId: null, columnIndex: 0, index: 1, rect: [0, 30, 200, 30] as [number, number, number, number] },
    { id: 'l1', parentId: 'c', columnIndex: 0, index: 0, rect: [0, 60, 200, 30] as [number, number, number, number] },
  ];
  it('drops before or after the row, by its upper or lower half', () => {
    expect(resolveLayerDrop(rows, 10, 5, TEXT)!.target).toEqual({ parentId: null, columnIndex: 0, index: 0 });
    expect(resolveLayerDrop(rows, 10, 25, TEXT)!.target).toEqual({ parentId: null, columnIndex: 0, index: 1 });
  });
  it('next to a column leaf, joins that column — unless it is a columns block', () => {
    expect(resolveLayerDrop(rows, 10, 85, TEXT)!.target).toEqual({ parentId: 'c', columnIndex: 0, index: 1 });
    expect(resolveLayerDrop(rows, 10, 85, COLS)).toBeNull();
  });
  it('returns nothing off the list', () => {
    expect(resolveLayerDrop(rows, 500, 5, TEXT)).toBeNull();
  });
});
