import type { DropTarget } from './doc-ops';
import type { TemplateBlock, TemplateBlockDocument } from '../template-blocks';

// Where a dragged block would land, computed from what the canvas MEASURED: the on-screen rectangles of every block and every
// column of the previewed page. Pure geometry — the canvas and the layers panel both ask it, and it is tested without a browser.

export type Rect = [x: number, y: number, w: number, h: number];
export type Rects = Record<string, Rect>;
/** The thin line drawn where the block will drop, in the same coordinate space as the rectangles it was computed from. */
export type Indicator = { x: number; y: number; w: number; h: number; kind: 'line' | 'slot' };
export type Resolved = { target: DropTarget; indicator: Indicator };

/** The id the preview gives a block's element (mirror of `domId` in the server's blocks-renderer.ts). */
export const domId = (id: string) => `b-${id.replace(/[^A-Za-z0-9_-]/g, '')}`;
export const columnDomId = (blockId: string, columnIndex: number) => `bc-${domId(blockId).slice(2)}-${columnIndex}`;

const LINE = 3;
const inside = (r: Rect, x: number, y: number) => x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3];

/** Insertion index among `children`: before the first child whose vertical middle is below the pointer. Returns the line's y as well. */
function slotIn(children: { rect: Rect }[], y: number): { index: number; lineY: number } {
  for (let i = 0; i < children.length; i += 1) {
    const [, top, , height] = children[i].rect;
    if (y < top + height / 2) return { index: i, lineY: top };
  }
  const last = children.at(-1);
  return { index: children.length, lineY: last ? last.rect[1] + last.rect[3] : 0 };
}

/**
 * @param dragged  the block being moved or the kind of block being added (a COLUMNS block can never go inside a column)
 * @param skipId   the id of the block being moved — it must not count as a neighbour of its own drop position
 */
export function resolveDrop(doc: TemplateBlockDocument, rects: Rects, x: number, y: number, dragged: Pick<TemplateBlock, 'type'>, skipId?: string): Resolved | null {
  // 1. Inside a column cell (only for leaf blocks): insert among that column's leaves.
  if (dragged.type !== 'COLUMNS') {
    for (const top of doc.blocks) {
      if (top.type !== 'COLUMNS' || top.id === skipId) continue;
      for (let c = 0; c < top.props.columns.length; c += 1) {
        const cell = rects[columnDomId(top.id, c)];
        if (!cell || !inside(cell, x, y)) continue;
        const children = top.props.columns[c].filter((leaf) => leaf.id !== skipId).flatMap((leaf) => (rects[domId(leaf.id)] ? [{ id: leaf.id, rect: rects[domId(leaf.id)] }] : []));
        const { index: filteredIndex, lineY } = slotIn(children, y);
        // Convert the index among the visible neighbours back to an index in the full column (the moved block may sit before it).
        const full = top.props.columns[c];
        const anchor = children[filteredIndex]?.id;
        const index = anchor ? full.findIndex((l) => l.id === anchor) : full.length;
        const empty = children.length === 0;
        return {
          target: { parentId: top.id, columnIndex: c, index },
          indicator: empty ? { x: cell[0] + 4, y: cell[1] + 4, w: cell[2] - 8, h: Math.max(24, cell[3] - 8), kind: 'slot' } : { x: cell[0], y: lineY - LINE / 2, w: cell[2], h: LINE, kind: 'line' },
        };
      }
    }
  }
  // 2. Otherwise at the top level.
  const tops = doc.blocks.filter((b) => b.id !== skipId).flatMap((b) => (rects[domId(b.id)] ? [{ id: b.id, rect: rects[domId(b.id)] }] : []));
  if (tops.length === 0) {
    return { target: { parentId: null, columnIndex: 0, index: doc.blocks.length }, indicator: { x: 24, y: 24, w: 320, h: 48, kind: 'slot' } };
  }
  const { index: filteredIndex, lineY } = slotIn(tops, y);
  const anchor = tops[filteredIndex]?.id;
  const index = anchor ? doc.blocks.findIndex((b) => b.id === anchor) : doc.blocks.length;
  const left = Math.min(...tops.map((t) => t.rect[0]));
  const right = Math.max(...tops.map((t) => t.rect[0] + t.rect[2]));
  return { target: { parentId: null, columnIndex: 0, index }, indicator: { x: left, y: lineY - LINE / 2, w: right - left, h: LINE, kind: 'line' } };
}

/** The same question for the layers list, whose rows are plain DOM elements: drop before or after the row under the pointer. */
export type LayerRow = { id: string; parentId: string | null; columnIndex: number; index: number; rect: Rect };

export function resolveLayerDrop(rows: LayerRow[], x: number, y: number, dragged: Pick<TemplateBlock, 'type'>, skipId?: string): Resolved | null {
  const row = rows.find((r) => r.id !== skipId && y >= r.rect[1] && y <= r.rect[1] + r.rect[3] && x >= r.rect[0] && x <= r.rect[0] + r.rect[2]);
  if (!row) return null;
  const before = y < row.rect[1] + row.rect[3] / 2;
  // A COLUMNS block cannot go into a column: next to a leaf row it falls back to "next to the parent block".
  const intoColumn = row.parentId !== null && dragged.type !== 'COLUMNS';
  const target: DropTarget = intoColumn
    ? { parentId: row.parentId, columnIndex: row.columnIndex, index: row.index + (before ? 0 : 1) }
    : { parentId: null, columnIndex: 0, index: row.parentId !== null ? -1 : row.index + (before ? 0 : 1) };
  if (target.index === -1) return null;
  return { target, indicator: { x: row.rect[0], y: (before ? row.rect[1] : row.rect[1] + row.rect[3]) - LINE / 2, w: row.rect[2], h: LINE, kind: 'line' } };
}
