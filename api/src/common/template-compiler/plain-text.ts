import { validateBlockDocument } from './block-schema';
import { createHash } from 'node:crypto';
import { inlineToPlain } from './inline-markup';
import type { LeafBlock, TemplateBlock, TemplateBlockDocument } from './block-schema';

// The plain-text alternative of an e-mail (the `text/plain` part of a multipart message): generated from the blocks, never from the
// rendered HTML, so it is clean (no table soup) and deterministic. A person can edit it by hand; the document then stores their text
// with a hash of what the generator produced at that moment (`basedOn`), so a later change to the blocks is DETECTED — never silently
// merged and never silently overwriting what they wrote. Pure module (Jest-testable).

function leafLines(block: LeafBlock): string[] {
  switch (block.type) {
    case 'HEADING':
      return [inlineToPlain(block.props.text).trim()];
    case 'TEXT':
      return [inlineToPlain(block.props.text).trim()];
    case 'BUTTON':
      return [block.props.href === '#' ? block.props.text : `${block.props.text} : ${block.props.href}`];
    case 'IMAGE':
      return [[block.props.alt.trim() && `[${block.props.alt.trim()}]`, block.props.caption?.trim()].filter(Boolean).join(' ')].filter(Boolean);
    case 'DIVIDER':
      return ['--------'];
    case 'LINKS':
      return block.props.links.map((l) => (l.href === '#' ? l.label : `${l.label} : ${l.href}`));
    case 'SOCIAL':
      return block.props.links.filter((l) => l.url !== '#').map((l) => `${l.platform} : ${l.url}`);
    case 'ALERT':
      return [`/!\\ ${inlineToPlain(block.props.text)}`];
    case 'DOCUMENT':
      return [`${block.props.fileName} — ${block.props.fileMeta}`, block.props.href === '#' ? block.props.buttonText : `${block.props.buttonText} : ${block.props.href}`];
    case 'LIST':
      return block.props.items.map((item, i) => `${block.props.ordered ? `${i + 1}.` : '-'} ${inlineToPlain(item)}`);
    case 'QUOTE':
      return [...inlineToPlain(block.props.text).split('\n').map((l) => `> ${l}`), ...(block.props.author.trim() ? [`> — ${block.props.author.trim()}`] : [])];
    case 'TABLE':
      return block.props.rows.map((row) => row.map(inlineToPlain).join(' | '));
    // Sign-in controls and spacing carry nothing to read in a text part.
    case 'SPACER':
    case 'CREDENTIALS':
    case 'OTP':
    case 'SSO':
      return [];
  }
}

function blockLines(block: TemplateBlock): string[][] {
  if (block.type === 'COLUMNS') return block.props.columns.flatMap((col) => col.map((leaf) => leafLines(leaf))).filter((l) => l.length > 0);
  const lines = leafLines(block);
  return lines.length > 0 ? [lines] : [];
}

/** One paragraph per block, a blank line between paragraphs, no trailing whitespace. Variables are kept as written ({{first_name}}). */
export function renderBlocksToPlainText(doc: TemplateBlockDocument): string {
  return doc.blocks.flatMap(blockLines).map((lines) => lines.join('\n')).join('\n\n').replace(/[ \t]+$/gm, '').trim();
}

export const hashText = (text: string) => createHash('sha256').update(text).digest('hex').slice(0, 16);

/** What is actually sent as the text part: the person's own version when there is one, else the generated one. */
export function plainTextOf(doc: TemplateBlockDocument): string {
  return doc.plainText?.text.trim() ? doc.plainText.text : renderBlocksToPlainText(doc);
}

/** Is a hand-written text still in step with the blocks? `none` = nothing written by hand; `stale` = the blocks changed since. */
export function plainTextState(doc: TemplateBlockDocument): 'auto' | 'manual' | 'stale' {
  if (!doc.plainText?.text.trim()) return 'auto';
  return doc.plainText.basedOn === hashText(renderBlocksToPlainText(doc)) ? 'manual' : 'stale';
}

/** The plain-text alternative to freeze with a stored template: only a visual template has one (its blocks are the source). */
export function plainTextForTemplate(template: { editorMode: string; blocks: unknown }): string | undefined {
  if (template.editorMode !== 'VISUAL' || !template.blocks) return undefined;
  try {
    return plainTextOf(validateBlockDocument(template.blocks)) || undefined;
  } catch {
    return undefined; // a document that no longer validates simply has no text part; the HTML part is unaffected
  }
}
