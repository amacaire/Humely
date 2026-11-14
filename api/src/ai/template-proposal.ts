import { extractLinks } from '../common/template-compiler/inline-markup';
import { validateBlockDocument, type DesignTokens, type TemplateBlock, type TemplateBlockDocument } from '../common/template-compiler/block-schema';

// What the template assistant is allowed to do, as a pure module (Jest-testable). The model never writes HTML or CSS: it can only
// propose changes to a CLOSED list of properties of blocks that already exist, and to the page's look. Every proposal is
//   1. filtered against these allowlists (an unknown block id, property or operation is simply dropped),
//   2. applied to a COPY of the document,
//   3. run through validateBlockDocument — the same authority every save goes through — and any change it rejects (or silently
//      "corrects") is discarded.
// Links (`href`), images (`src`), link lists and sign-in providers are deliberately NOT on the list: the assistant can restyle and
// reword a page, never redirect it or change what an image or a button points to.

export const EDITABLE_TOKENS = ['primaryColor', 'backgroundColor', 'cardBackgroundColor', 'fontFamily', 'contentWidth', 'cardRadius', 'cardShadow', 'cardPadding', 'verticalAlign', 'backgroundGradient'] as const;

const TEXTISH = ['text', 'align', 'color', 'fontSize', 'bold', 'italic', 'underline', 'lineHeight', 'letterSpacing'];
export const EDITABLE_PROPS: Record<TemplateBlock['type'], string[]> = {
  HEADING: [...TEXTISH, 'level'],
  TEXT: TEXTISH,
  BUTTON: ['text', 'align', 'backgroundColor', 'textColor', 'borderRadius', 'fullWidth', 'bold', 'paddingY', 'paddingX'],
  DIVIDER: ['color', 'thickness'],
  SPACER: ['height'],
  IMAGE: ['alt', 'width', 'align', 'borderRadius', 'caption'],
  LIST: ['ordered', 'items', 'color', 'fontSize', 'align'],
  QUOTE: ['text', 'author', 'accentColor', 'color', 'fontSize'],
  TABLE: ['rows', 'header', 'borderColor', 'headerBackground', 'color', 'fontSize'],
  CREDENTIALS: ['usernameLabel', 'usernamePlaceholder', 'passwordLabel', 'passwordPlaceholder', 'borderRadius'],
  OTP: ['label', 'borderRadius'],
  ALERT: ['text', 'variant'],
  DOCUMENT: ['fileName', 'fileMeta', 'buttonText', 'buttonColor', 'borderRadius'],
  SSO: ['borderRadius'],
  SOCIAL: ['align'],
  LINKS: ['align', 'color', 'fontSize'],
  COLUMNS: ['gap', 'widths', 'stackOn', 'valign'],
};
export const EDITABLE_CONTAINER = ['backgroundColor', 'paddingTop', 'paddingBottom', 'paddingX', 'radius', 'shadow', 'borderColor', 'borderWidth', 'maxWidth'] as const;

export type ProposalOp =
  | { op: 'set_page'; changes: Record<string, unknown> }
  | { op: 'update_block'; id: string; props?: Record<string, unknown>; container?: Record<string, unknown> };

export type Proposal = { summary: string; ops: ProposalOp[] };
export type ProposalResult = { summary: string; ops: ProposalOp[]; doc: TemplateBlockDocument | null; dropped: number };

const MAX_OPS = 60;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const pick = (source: Record<string, unknown>, keys: readonly string[]) => Object.fromEntries(Object.entries(source).filter(([k]) => keys.includes(k)));

function blocksById(doc: TemplateBlockDocument): Map<string, TemplateBlock> {
  const map = new Map<string, TemplateBlock>();
  for (const top of doc.blocks) {
    map.set(top.id, top);
    if (top.type === 'COLUMNS') top.props.columns.forEach((col) => col.forEach((leaf) => map.set(leaf.id, leaf)));
  }
  return map;
}

/** Step 1: keep only what is on the allowlists. `dropped` counts what was thrown away (for the person to be told). */
export function sanitizeProposal(doc: TemplateBlockDocument, raw: unknown): { summary: string; ops: ProposalOp[]; dropped: number } {
  const input = isObject(raw) ? raw : {};
  const summary = typeof input.summary === 'string' ? input.summary.trim().slice(0, 300) : '';
  const rawOps = Array.isArray(input.ops) ? input.ops.slice(0, MAX_OPS) : [];
  const byId = blocksById(doc);
  const ops: ProposalOp[] = [];
  let dropped = Math.max(0, (Array.isArray(input.ops) ? input.ops.length : 0) - MAX_OPS);
  for (const entry of rawOps) {
    if (!isObject(entry)) { dropped += 1; continue; }
    if (entry.op === 'set_page' && isObject(entry.changes)) {
      const changes = pick(entry.changes, EDITABLE_TOKENS);
      if (Object.keys(changes).length > 0) ops.push({ op: 'set_page', changes }); else dropped += 1;
      continue;
    }
    if (entry.op === 'update_block' && typeof entry.id === 'string') {
      const block = byId.get(entry.id);
      if (!block) { dropped += 1; continue; }
      const props = isObject(entry.props) ? pick(entry.props, EDITABLE_PROPS[block.type]) : {};
      const container = isObject(entry.container) ? pick(entry.container, EDITABLE_CONTAINER) : {};
      if (Object.keys(props).length === 0 && Object.keys(container).length === 0) { dropped += 1; continue; }
      ops.push({ op: 'update_block', id: block.id, ...(Object.keys(props).length ? { props } : {}), ...(Object.keys(container).length ? { container } : {}) });
      continue;
    }
    dropped += 1;
  }
  return { summary, ops, dropped };
}

/** Step 2: the operations applied to a COPY. Not validated here. */
export function applyOps(doc: TemplateBlockDocument, ops: ProposalOp[]): TemplateBlockDocument {
  const next = structuredClone(doc);
  const byId = blocksById(next);
  for (const op of ops) {
    if (op.op === 'set_page') {
      next.designTokens = { ...next.designTokens, ...op.changes } as DesignTokens;
      continue;
    }
    const block = byId.get(op.id);
    if (!block) continue;
    if (op.props) Object.assign(block.props, op.props);
    if (op.container) {
      // `null` on maxWidth / borderColor means "remove it".
      const container = block.container as Record<string, unknown>;
      for (const [k, v] of Object.entries(op.container)) { if (v === null) delete container[k]; else container[k] = v; }
    }
  }
  return next;
}

const sameValue = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** Every address written as a link inside the text of the document's blocks ([libellé](url)). */
function markupLinks(doc: TemplateBlockDocument): Set<string> {
  const out = new Set<string>();
  const visit = (value: unknown) => {
    if (typeof value === 'string') for (const url of extractLinks(value)) out.add(url);
    else if (Array.isArray(value)) value.forEach(visit);
    else if (isObject(value)) Object.values(value).forEach(visit);
  };
  visit(doc.blocks);
  return out;
}

/** The assistant may reword text but never ADD a destination: a suggestion that makes a new link appear is not acceptable, however it is spelled. */
const addsLink = (before: TemplateBlockDocument, after: TemplateBlockDocument) => {
  const known = markupLinks(before);
  return [...markupLinks(after)].some((url) => !known.has(url));
};

/**
 * Step 3: keep only the operations the real validator accepts — and does not quietly rewrite. (validateBlockDocument tolerates an
 * invalid page-level value by falling back to a default; for a SUGGESTION that would turn "make it purple" garbage into a surprise
 * change, so a page change whose validated value differs from the proposed one is dropped.)
 */
export function proposeFrom(doc: TemplateBlockDocument, raw: unknown): ProposalResult {
  const { summary, ops: candidates, dropped: filtered } = sanitizeProposal(doc, raw);
  let dropped = filtered;
  const accepted: ProposalOp[] = [];
  for (const op of candidates) {
    try {
      const validated = validateBlockDocument(applyOps(doc, [op]));
      if (addsLink(doc, validated)) { dropped += 1; continue; }
      if (op.op === 'set_page') {
        const kept = Object.fromEntries(Object.entries(op.changes).filter(([k, v]) => sameValue((validated.designTokens as unknown as Record<string, unknown>)[k], v)));
        if (Object.keys(kept).length === 0) { dropped += 1; continue; }
        if (Object.keys(kept).length !== Object.keys(op.changes).length) dropped += 1;
        accepted.push({ op: 'set_page', changes: kept });
      } else {
        accepted.push(op);
      }
    } catch {
      dropped += 1;
    }
  }
  if (accepted.length === 0) return { summary, ops: [], doc: null, dropped };
  try {
    return { summary, ops: accepted, doc: validateBlockDocument(applyOps(doc, accepted)), dropped };
  } catch {
    // Each op was fine alone but they are not together: nothing is offered rather than a half-applied suggestion.
    return { summary, ops: [], doc: null, dropped: dropped + accepted.length };
  }
}

/** What the model is shown of the document: structure and editable properties, never an image, a link or an embedded file. */
export function compactDocument(doc: TemplateBlockDocument): unknown {
  const leaf = (b: TemplateBlock): unknown => {
    const props = b.type === 'COLUMNS' ? pick(b.props as unknown as Record<string, unknown>, EDITABLE_PROPS.COLUMNS) : pick(b.props as unknown as Record<string, unknown>, EDITABLE_PROPS[b.type]);
    const container = pick(b.container as unknown as Record<string, unknown>, EDITABLE_CONTAINER);
    return { id: b.id, type: b.type, props, container, ...(b.type === 'COLUMNS' ? { columns: b.props.columns.map((col) => col.map(leaf)) } : {}) };
  };
  return { page: pick(doc.designTokens as unknown as Record<string, unknown>, EDITABLE_TOKENS), blocks: doc.blocks.map(leaf) };
}
