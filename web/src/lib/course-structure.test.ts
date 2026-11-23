import { describe, expect, it } from 'vitest';
import { flattenCourseItems, type CourseDocument, type CourseItem } from './course-content';
import { insertItemAt, moveItemBy, removeItemFrom, reorderItems, sectionIdOf } from './course-structure';

const point = (id: string): CourseItem => ({ id, type: 'KEY_POINT', title: id, body: 'x' });
const doc = (sections: string[][]): CourseDocument => ({ version: 1, objectives: [], sections: sections.map((ids, i) => ({ id: `s${i}`, title: '', items: ids.map(point) })) });
const order = (d: CourseDocument) => flattenCourseItems(d).map((f) => f.item.id).join('');
const shape = (d: CourseDocument) => d.sections.map((s) => s.items.map((i) => i.id).join('')).join('|');

describe('reorderItems', () => {
  it('moves a content to a place in the flat sequence', () => {
    expect(order(reorderItems(doc([['a', 'b', 'c', 'd']]), 'a', 2))).toBe('bcad');
    expect(order(reorderItems(doc([['a', 'b', 'c', 'd']]), 'd', 0))).toBe('dabc');
  });

  it('returns the very same document when nothing changes, so no save is triggered', () => {
    const d = doc([['a', 'b']]);
    expect(reorderItems(d, 'a', 0)).toBe(d);
    expect(reorderItems(d, 'zzz', 1)).toBe(d);
  });

  it('keeps each section its size, handing a neighbour over when a content crosses a boundary', () => {
    const d = doc([['a', 'b'], ['c', 'd']]);
    const moved = reorderItems(d, 'a', 2);
    expect(shape(moved)).toBe('bc|ad');
    expect(moved.sections.map((s) => s.id)).toEqual(['s0', 's1']);
  });

  it('clamps a target outside the sequence', () => {
    expect(order(reorderItems(doc([['a', 'b', 'c']]), 'a', 99))).toBe('bca');
    expect(order(reorderItems(doc([['a', 'b', 'c']]), 'c', -5))).toBe('cab');
  });

  it('never mutates the document it was given', () => {
    const d = doc([['a', 'b', 'c']]);
    reorderItems(d, 'a', 2);
    expect(order(d)).toBe('abc');
  });
});

describe('moveItemBy', () => {
  it('moves one place up or down, and stays put at either end', () => {
    const d = doc([['a', 'b', 'c']]);
    expect(order(moveItemBy(d, 'b', -1))).toBe('bac');
    expect(order(moveItemBy(d, 'b', 1))).toBe('acb');
    expect(moveItemBy(d, 'a', -1)).toBe(d);
    expect(moveItemBy(d, 'c', 1)).toBe(d);
  });
});

describe('removeItemFrom', () => {
  it('removes the content and names the one that takes its place', () => {
    const { doc: next, neighborId } = removeItemFrom(doc([['a', 'b', 'c']]), 'b');
    expect(order(next)).toBe('ac');
    expect(neighborId).toBe('c');
  });

  it('falls back to the previous content at the end, and to nothing when the course is empty', () => {
    expect(removeItemFrom(doc([['a', 'b']]), 'b').neighborId).toBe('a');
    const last = removeItemFrom(doc([['a']]), 'a');
    expect(last.neighborId).toBeNull();
    expect(order(last.doc)).toBe('');
  });

  it('leaves the document alone for an unknown id', () => {
    const d = doc([['a']]);
    expect(removeItemFrom(d, 'nope')).toEqual({ doc: d, neighborId: null });
  });

  it('works across sections', () => {
    expect(shape(removeItemFrom(doc([['a'], ['b', 'c']]), 'b').doc)).toBe('a|c');
  });
});

describe('sectionIdOf', () => {
  it('finds the section of a content', () => {
    expect(sectionIdOf(doc([['a'], ['b']]), 'b')).toBe('s1');
    expect(sectionIdOf(doc([['a']]), 'x')).toBeNull();
  });
});

describe('insertItemAt', () => {
  it('inserts at the start, in the middle and at the end of the flat sequence', () => {
    const d = doc([['a', 'b', 'c']]);
    expect(order(insertItemAt(d, point('x'), 0))).toBe('xabc');
    expect(order(insertItemAt(d, point('x'), 1))).toBe('axbc');
    expect(order(insertItemAt(d, point('x'), 3))).toBe('abcx');
  });

  it('clamps an index outside the sequence', () => {
    expect(order(insertItemAt(doc([['a', 'b']]), point('x'), 99))).toBe('abx');
    expect(order(insertItemAt(doc([['a', 'b']]), point('x'), -4))).toBe('xab');
  });

  it('joins the section of the previous content, or the first one at the very start', () => {
    const d = doc([['a', 'b'], ['c']]);
    expect(shape(insertItemAt(d, point('x'), 2))).toBe('abx|c');
    expect(shape(insertItemAt(d, point('x'), 3))).toBe('ab|cx');
    expect(shape(insertItemAt(d, point('x'), 0))).toBe('xab|c');
  });

  it('creates a section for a course that has none, and never mutates its input', () => {
    const empty = doc([]);
    expect(order(insertItemAt(empty, point('x'), 0))).toBe('x');
    const d = doc([['a']]);
    insertItemAt(d, point('x'), 1);
    expect(order(d)).toBe('a');
  });
});
