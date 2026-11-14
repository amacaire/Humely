import { BLOCK_LABELS, newBlockId, type ColumnsBlock, type LeafBlock, type TemplateBlock, type TemplateBlockDocument } from '../template-blocks';

// Pure operations on a block document — the Studio's single place that knows how the tree is shaped (top-level blocks, and
// the leaves inside the columns of a COLUMNS block; columns never nest). Every function returns a NEW document and leaves its
// input alone, so the history can keep references to old versions and React can compare by identity.

/** Where a block goes: the top level (`parentId` null) or one column of a COLUMNS block. `index` counts in the destination list as it is BEFORE the move. */
export type DropTarget = { parentId: string | null; columnIndex: number; index: number };

export type Located = { block: TemplateBlock; parentId: string | null; columnIndex: number; index: number };

export function findBlock(doc: TemplateBlockDocument, id: string): Located | null {
  for (let i = 0; i < doc.blocks.length; i += 1) {
    const top = doc.blocks[i];
    if (top.id === id) return { block: top, parentId: null, columnIndex: 0, index: i };
    if (top.type === 'COLUMNS') {
      for (let c = 0; c < top.props.columns.length; c += 1) {
        const j = top.props.columns[c].findIndex((leaf) => leaf.id === id);
        if (j !== -1) return { block: top.props.columns[c][j], parentId: top.id, columnIndex: c, index: j };
      }
    }
  }
  return null;
}

export const getBlock = (doc: TemplateBlockDocument, id: string): TemplateBlock | null => findBlock(doc, id)?.block ?? null;

/** Replaces one block (found by id, wherever it is) with `fn(block)`. A missing id leaves the document as it is. */
export function mapBlock(doc: TemplateBlockDocument, id: string, fn: (block: TemplateBlock) => TemplateBlock): TemplateBlockDocument {
  const found = findBlock(doc, id);
  if (!found) return doc;
  const next = fn(found.block);
  if (found.parentId === null) return { ...doc, blocks: doc.blocks.map((b) => (b.id === id ? next : b)) };
  return {
    ...doc,
    blocks: doc.blocks.map((top) => {
      if (top.id !== found.parentId || top.type !== 'COLUMNS') return top;
      const columns = top.props.columns.map((col, c) => (c === found.columnIndex ? col.map((leaf) => (leaf.id === id ? (next as LeafBlock) : leaf)) : col));
      return { ...top, props: { ...top.props, columns } };
    }),
  };
}

function withList(doc: TemplateBlockDocument, parentId: string | null, columnIndex: number, fn: (list: TemplateBlock[]) => TemplateBlock[]): TemplateBlockDocument {
  if (parentId === null) return { ...doc, blocks: fn(doc.blocks) };
  return {
    ...doc,
    blocks: doc.blocks.map((top) => {
      if (top.id !== parentId || top.type !== 'COLUMNS') return top;
      const columns = top.props.columns.map((col, c) => (c === columnIndex ? (fn(col) as LeafBlock[]) : col));
      return { ...top, props: { ...top.props, columns } };
    }),
  };
}

export function removeBlock(doc: TemplateBlockDocument, id: string): TemplateBlockDocument {
  const found = findBlock(doc, id);
  if (!found) return doc;
  return withList(doc, found.parentId, found.columnIndex, (list) => list.filter((b) => b.id !== id));
}

/** Can this block live at this target? A COLUMNS block only at the top level (columns never nest), and the target column must exist. */
export function canDrop(doc: TemplateBlockDocument, block: TemplateBlock, target: DropTarget): boolean {
  if (target.parentId === null) return true;
  if (block.type === 'COLUMNS') return false;
  const parent = doc.blocks.find((b) => b.id === target.parentId);
  return parent?.type === 'COLUMNS' && target.columnIndex >= 0 && target.columnIndex < parent.props.columns.length;
}

export function insertBlock(doc: TemplateBlockDocument, block: TemplateBlock, target: DropTarget): TemplateBlockDocument {
  if (!canDrop(doc, block, target)) return doc;
  return withList(doc, target.parentId, target.columnIndex, (list) => {
    const at = Math.max(0, Math.min(target.index, list.length));
    return [...list.slice(0, at), block, ...list.slice(at)];
  });
}

export function moveBlock(doc: TemplateBlockDocument, id: string, target: DropTarget): TemplateBlockDocument {
  const found = findBlock(doc, id);
  if (!found || !canDrop(doc, found.block, target)) return doc;
  // A block cannot be dropped into itself.
  if (target.parentId === id) return doc;
  const sameList = found.parentId === target.parentId && found.columnIndex === target.columnIndex;
  // Dropping right where it already is (before itself or right after itself) changes nothing.
  if (sameList && (target.index === found.index || target.index === found.index + 1)) return doc;
  const without = removeBlock(doc, id);
  const index = sameList && target.index > found.index ? target.index - 1 : target.index;
  return insertBlock(without, found.block, { ...target, index });
}

/** A deep copy of a block (and of its column leaves) with fresh ids: what duplicate and paste insert. */
export function cloneBlock<T extends TemplateBlock>(block: T): T {
  if (block.type === 'COLUMNS') {
    const columns = block.props.columns.map((col) => col.map((leaf) => cloneBlock(leaf)));
    return { ...structuredClone(block), id: newBlockId(), props: { ...structuredClone(block.props), columns } } as T;
  }
  return { ...structuredClone(block), id: newBlockId() } as T;
}

export function duplicateBlock(doc: TemplateBlockDocument, id: string): { doc: TemplateBlockDocument; id: string } | null {
  const found = findBlock(doc, id);
  if (!found) return null;
  const copy = cloneBlock(found.block);
  return { doc: insertBlock(doc, copy, { parentId: found.parentId, columnIndex: found.columnIndex, index: found.index + 1 }), id: copy.id };
}

/** Where a pasted block lands: right after the selected block (in its own column if it is a leaf), else at the end of the page. A COLUMNS block never goes inside a column. */
export function pasteTarget(doc: TemplateBlockDocument, block: TemplateBlock, selectedId: string | null): DropTarget {
  const found = selectedId ? findBlock(doc, selectedId) : null;
  if (!found) return { parentId: null, columnIndex: 0, index: doc.blocks.length };
  if (found.parentId !== null && block.type !== 'COLUMNS') return { parentId: found.parentId, columnIndex: found.columnIndex, index: found.index + 1 };
  const top = found.parentId === null ? found.index : doc.blocks.findIndex((b) => b.id === found.parentId);
  return { parentId: null, columnIndex: 0, index: top + 1 };
}

export function pasteBlock(doc: TemplateBlockDocument, block: TemplateBlock, selectedId: string | null): { doc: TemplateBlockDocument; id: string } {
  const copy = cloneBlock(block);
  return { doc: insertBlock(doc, copy, pasteTarget(doc, copy, selectedId)), id: copy.id };
}

/** Moves a block one step up or down inside its own list (the keyboard / button form of reordering). */
export function nudgeBlock(doc: TemplateBlockDocument, id: string, direction: -1 | 1): TemplateBlockDocument {
  const found = findBlock(doc, id);
  if (!found) return doc;
  const parent = found.parentId === null ? null : doc.blocks.find((b) => b.id === found.parentId);
  const length = parent && parent.type === 'COLUMNS' ? parent.props.columns[found.columnIndex].length : doc.blocks.length;
  // Already first (going up) or last (going down): nothing to do, and the SAME document comes back.
  if ((direction === -1 && found.index === 0) || (direction === 1 && found.index === length - 1)) return doc;
  return moveBlock(doc, id, { parentId: found.parentId, columnIndex: found.columnIndex, index: direction === -1 ? found.index - 1 : found.index + 2 });
}

// --- The layers tree -----------------------------------------------------------------------------------------------

export type LayerNode = { id: string; type: TemplateBlock['type']; depth: 0 | 1; parentId: string | null; columnIndex: number; index: number; label: string; columnLabel?: string };

const shorten = (text: string, max = 28) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/** What a layer row says about its block: the block kind, plus a hint of its content so a page of ten texts is not ten identical rows. */
export function blockSummary(block: TemplateBlock): string {
  const base = BLOCK_LABELS[block.type];
  switch (block.type) {
    case 'HEADING':
    case 'TEXT':
      return block.props.text.trim() ? `${base} · ${shorten(block.props.text.trim().replace(/\s+/g, ' '))}` : base;
    case 'BUTTON':
      return `${base} · ${shorten(block.props.text)}`;
    case 'LIST':
      return `${base} · ${block.props.items.length} élément${block.props.items.length > 1 ? 's' : ''}`;
    case 'QUOTE':
      return block.props.text.trim() ? `${base} · ${shorten(block.props.text.trim())}` : base;
    case 'TABLE':
      return `${base} · ${block.props.rows.length} × ${block.props.rows[0]?.length ?? 0}`;
    case 'IMAGE':
      return block.props.alt.trim() ? `${base} · ${shorten(block.props.alt)}` : base;
    case 'COLUMNS':
      return `${base} (${block.props.columns.length})`;
    default:
      return base;
  }
}

/** The document flattened in reading order, columns' leaves one level deeper — what the layers panel lists. */
export function flattenLayers(doc: TemplateBlockDocument): LayerNode[] {
  const out: LayerNode[] = [];
  doc.blocks.forEach((top, index) => {
    out.push({ id: top.id, type: top.type, depth: 0, parentId: null, columnIndex: 0, index, label: blockSummary(top) });
    if (top.type === 'COLUMNS') {
      top.props.columns.forEach((col, c) => col.forEach((leaf, j) => out.push({ id: leaf.id, type: leaf.type, depth: 1, parentId: top.id, columnIndex: c, index: j, label: blockSummary(leaf), columnLabel: `Colonne ${c + 1}` })));
    }
  });
  return out;
}

export function countBlocks(doc: TemplateBlockDocument): number {
  return doc.blocks.reduce((n, b) => n + 1 + (b.type === 'COLUMNS' ? b.props.columns.reduce((m, c) => m + c.length, 0) : 0), 0);
}

export function allBlockIds(doc: TemplateBlockDocument): string[] {
  return flattenLayers(doc).map((n) => n.id);
}

/** A new COLUMNS-free copy helper for a leaf that is about to leave its column to become a top-level block. */
export type { ColumnsBlock };
