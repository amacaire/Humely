import type { LeafBlock, TemplateBlock, TemplateBlockDocument } from '../template-blocks';

/**
 * The document as the canvas draws it: an image block that has no picture yet gets a stand-in, so it takes room and can be seen and clicked.
 * Without it the server's render of an empty image is nothing at all — a block that was just added would look like nothing happened.
 * Only the canvas request uses this; the saved document, the message preview and the send keep the real (empty) block.
 */
export function withImagePlaceholders(doc: TemplateBlockDocument, placeholder: string): TemplateBlockDocument {
  let changed = false;
  const fix = <B extends TemplateBlock>(block: B): B => {
    if (block.type !== 'IMAGE' || block.props.src) return block;
    changed = true;
    return { ...block, props: { ...block.props, src: placeholder } } as B;
  };
  const blocks = doc.blocks.map((block) => (block.type === 'COLUMNS' ? { ...block, props: { ...block.props, columns: block.props.columns.map((column) => column.map((leaf) => fix<LeafBlock>(leaf))) } } : fix(block)));
  return changed ? { ...doc, blocks } : doc;
}
