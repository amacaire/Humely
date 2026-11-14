// The declarative document a VISUAL-mode template editor produces — the "block tree" (spec: source
// of truth for a visual document, distinct from HTML-mode's raw HTML/CSS source — see
// docs/architecture/template-rendering.md). Fourteen block types (heading, text, image, button,
// divider, spacer, social links, footer text links, a credentials pair, a one-time-code field, an alert banner, a
// document/attachment card, SSO provider buttons, a 2/3-column layout), each wrapped in its own
// ContainerStyle (background + padding) — the single biggest lever for making a block-built
// template look like a real, professionally designed one instead of plain stacked content —
// without promising a conversion path from arbitrary pasted HTML (that stays HTML mode).
//
// CREDENTIALS and OTP both render plain <input> fields with no `name` attribute — landing pages go
// through ensureSubmittable/neuterFormActions at serve time (campaigns/tracking.service.ts), which
// wraps unformed content in a submittable form and strips any `name` regardless, so nothing typed by
// a simulated recipient is ever transmitted. Adding a separate BUTTON block right after makes either
// one submittable (ensureSubmittable's own doc comment: the last plain button after the last field
// becomes the submit control) — neither bundles its own submit button, to reuse that one mechanism
// rather than growing a second, parallel one.
//
// ALERT and DOCUMENT use an emoji glyph / a text badge (e.g. "PDF") as their only "icon", the same
// technique SOCIAL already uses for its platform badges — there is no icon/image asset pipeline in
// this repo (see SOCIAL_META's own comment), and a real emoji character renders natively in every
// browser and e-mail client with zero extra infrastructure.

import { parseSmallImageDataUrl } from '../small-image';

export type Align = 'left' | 'center' | 'right';

/** Every top-level block (and every leaf inside a COLUMNS block, for the same reason) carries its
 * own background/padding — this is what makes a colored hero band, a white card on a grey page, or
 * a footer band possible, the same technique every professional e-mail/landing builder uses. */
// The optional fields below were added with the Creator Studio (rounded corners, shadow, border, a maximum width, and
// per-device visibility). They are all OPTIONAL and only written when set, so every document saved before them keeps
// validating — and rendering — exactly as it did. `hideOn` is honoured by the landing renderer only (a media query
// per device class); an e-mail client cannot be trusted with it, so the e-mail renderer ignores it.
export const DEVICES = ['desktop', 'tablet', 'mobile'] as const;
export type Device = (typeof DEVICES)[number];
export const SHADOWS = ['none', 'sm', 'md', 'lg'] as const;
export type Shadow = (typeof SHADOWS)[number];
export type ContainerStyle = {
  backgroundColor: string | null; paddingTop: number; paddingBottom: number; paddingX: number;
  radius?: number; shadow?: Shadow; borderColor?: string | null; borderWidth?: number; maxWidth?: number | null; hideOn?: Device[];
};
export const DEFAULT_CONTAINER: ContainerStyle = { backgroundColor: null, paddingTop: 8, paddingBottom: 8, paddingX: 0 };

export type TextFormat = { bold: boolean; italic: boolean; underline: boolean };
/** Optional typography fine-tuning shared by HEADING and TEXT. */
export type TextSpacing = { lineHeight?: number; letterSpacing?: number };
const DEFAULT_FORMAT: TextFormat = { bold: false, italic: false, underline: false };

export type HeadingBlock = { id: string; type: 'HEADING'; container: ContainerStyle; props: { text: string; level: 1 | 2 | 3; align: Align; color: string; fontSize: number } & TextFormat & TextSpacing };
export type TextBlock = { id: string; type: 'TEXT'; container: ContainerStyle; props: { text: string; align: Align; color: string; fontSize: number } & TextFormat & TextSpacing };
export type ImageBlock = { id: string; type: 'IMAGE'; container: ContainerStyle; props: { src: string; alt: string; width: number; align: Align; href: string | null; borderRadius: number; /** Optional line of text under the image. */ caption?: string } };
export type ButtonBlock = { id: string; type: 'BUTTON'; container: ContainerStyle; props: { text: string; href: string; align: Align; backgroundColor: string; textColor: string; borderRadius: number; fullWidth: boolean; bold: boolean; paddingY: number; paddingX: number } };
export type DividerBlock = { id: string; type: 'DIVIDER'; container: ContainerStyle; props: { color: string; thickness: number } };
export type SpacerBlock = { id: string; type: 'SPACER'; container: ContainerStyle; props: { height: number } };
export type CredentialsBlock = { id: string; type: 'CREDENTIALS'; container: ContainerStyle; props: { usernameLabel: string; usernamePlaceholder: string; passwordLabel: string; passwordPlaceholder: string; borderRadius: number } };
export type OtpBlock = { id: string; type: 'OTP'; container: ContainerStyle; props: { label: string; digits: 4 | 5 | 6 | 7 | 8; borderRadius: number } };

export const ALERT_VARIANTS = ['warning', 'danger', 'info', 'success'] as const;
export type AlertVariant = (typeof ALERT_VARIANTS)[number];
export type AlertBlock = { id: string; type: 'ALERT'; container: ContainerStyle; props: { text: string; variant: AlertVariant } };

export const DOCUMENT_FILE_TYPES = ['PDF', 'DOC', 'XLS', 'PPT', 'ZIP', 'IMG'] as const;
export type DocumentFileType = (typeof DOCUMENT_FILE_TYPES)[number];
export type DocumentBlock = { id: string; type: 'DOCUMENT'; container: ContainerStyle; props: { fileType: DocumentFileType; fileName: string; fileMeta: string; buttonText: string; buttonColor: string; href: string; borderRadius: number } };

// Real brand logos are trademarked and there is no icon/image asset pipeline in this repo (see ALERT/DOCUMENT's
// own comment) — a plain colored letter badge, same technique as SOCIAL_META's platform pills, not a recreated
// official mark. One shared `href`/`target="_blank"` <a> per provider (a genuine clickable CTA, not a nameless
// form field like CREDENTIALS/OTP), so it needs no submit-button pairing of its own.
export const SSO_PROVIDERS = ['google', 'apple', 'microsoft'] as const;
export type SsoProvider = (typeof SSO_PROVIDERS)[number];
export type SsoBlock = { id: string; type: 'SSO'; container: ContainerStyle; props: { providers: SsoProvider[]; href: string; borderRadius: number } };

export const SOCIAL_PLATFORMS = ['facebook', 'twitter', 'linkedin', 'instagram', 'youtube', 'website'] as const;
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number];
export type SocialLink = { platform: SocialPlatform; url: string };
export type SocialBlock = { id: string; type: 'SOCIAL'; container: ContainerStyle; props: { links: SocialLink[]; align: Align } };

// A row of plain text links (the "Aide · Confidentialité · Mentions légales" footer of a sign-in page). The same
// https / {{variable}} / # rule as every other link: nothing here can point anywhere a button could not.
export type TextLink = { label: string; href: string };
export type LinksBlock = { id: string; type: 'LINKS'; container: ContainerStyle; props: { links: TextLink[]; align: Align; color: string; fontSize: number } };

// Text blocks that use the inline markup of inline-markup.ts (**gras**, *italique*, [libellé](url)): a bulleted or numbered list,
// a quotation, a small table. Plain strings in the document — never HTML.
export type ListBlock = { id: string; type: 'LIST'; container: ContainerStyle; props: { ordered: boolean; items: string[]; color: string; fontSize: number; align: Align } };
export type QuoteBlock = { id: string; type: 'QUOTE'; container: ContainerStyle; props: { text: string; author: string; accentColor: string; color: string; fontSize: number } };
export type TableBlock = { id: string; type: 'TABLE'; container: ContainerStyle; props: { rows: string[][]; header: boolean; borderColor: string; headerBackground: string; color: string; fontSize: number } };

export type LeafBlock = HeadingBlock | TextBlock | ImageBlock | ButtonBlock | DividerBlock | SpacerBlock | SocialBlock | CredentialsBlock | OtpBlock | AlertBlock | DocumentBlock | SsoBlock | LinksBlock | ListBlock | QuoteBlock | TableBlock;
// Columns cannot nest another COLUMNS block (enforced by validateBlockDocument) — keeps the email
// table renderer's output sane (a table inside a table inside a table is where email client
// compatibility actually breaks down) and keeps the editor's own mental model simple: one level of
// layout, then content. `widths` are percentages (sum ~100, validated) — real layouts are rarely an
// even split (e.g. a 30/70 icon+text row), not just a convenience default.
// `columnStyles` gives each column its own background/padding/radius (a brand panel next to a form); `stackOn` is the
// breakpoint under which the columns pile up (landing only; the e-mail renderer always stacks under 480px);
// `valign` aligns the columns against each other.
export const STACK_ON = ['mobile', 'tablet', 'never'] as const;
export type StackOn = (typeof STACK_ON)[number];
export const COLUMN_VALIGN = ['top', 'center', 'stretch'] as const;
export type ColumnValign = (typeof COLUMN_VALIGN)[number];
export type ColumnsBlock = { id: string; type: 'COLUMNS'; container: ContainerStyle; props: { columns: LeafBlock[][]; widths: number[]; gap: number; columnStyles?: ContainerStyle[]; stackOn?: StackOn; valign?: ColumnValign } };
export type TemplateBlock = LeafBlock | ColumnsBlock;

// backgroundImage: a small raster image as a data: URL (parseSmallImageDataUrl — same validation, same 100KB cap,
// as an organization logo or a personal avatar), never an external https:// URL: a page background has no
// legitimate reason to make a simulated recipient's browser fetch anything from a server Humely doesn't control
// (same rule library/imported/README.md states for re-hosted template assets). Landing-only in practice (gated
// in BlockEditor.tsx's own Réglages panel) — an e-mail background-image has poor, inconsistent client support and
// would bloat the message, which is exactly why the e-mail renderer never used one before this field existed.
// cardBackgroundColor: a plain solid color behind the content column itself (the "login card/modal" look a
// simulated sign-in page wants) — deliberately colour-only, no image, in both e-mail and landing.
// verticalAlign: where the content column sits within the page's own height — 'top' (the historical, still
// default, behaviour) or 'center' (a real login page's actual norm: the card centered in the viewport, not glued
// to the top). Landing-only: an e-mail has no fixed "viewport" to center within, its height is just its content.
export const VERTICAL_ALIGNS = ['top', 'center'] as const;
export type VerticalAlign = (typeof VERTICAL_ALIGNS)[number];
// Studio additions (all optional, defaulted by the renderer): a two-stop gradient behind the page, an uploaded asset as
// the page background (referenced by id — see ASSET_REF — rather than embedded), and the shape of the card.
export type BackgroundGradient = { from: string; to: string; angle: number };
export type DesignTokens = {
  primaryColor: string; backgroundColor: string; backgroundImage: string | null; cardBackgroundColor: string | null; verticalAlign: VerticalAlign; fontFamily: string; contentWidth: number;
  backgroundGradient?: BackgroundGradient | null; backgroundAssetId?: string | null; cardRadius?: number; cardShadow?: Shadow; cardPadding?: number;
};

export type TemplateBlockDocument = {
  version: 1;
  blocks: TemplateBlock[];
  designTokens: DesignTokens;
  /** E-mail only: the line a mail client shows after the subject in the inbox list. Rendered as a hidden first element. */
  preheader?: string;
  /** E-mail only: the plain-text alternative when the author edited it by hand. Absent = generated from the blocks. `basedOn` is a hash
   * of the generated text at the time of the edit, so the Studio can tell when the blocks have moved on since (and say so, never overwrite). */
  plainText?: { text: string; basedOn: string };
};

export const DEFAULT_DESIGN_TOKENS: DesignTokens = {
  primaryColor: '#2563eb',
  backgroundColor: '#f3f4f6',
  backgroundImage: null,
  cardBackgroundColor: null,
  verticalAlign: 'top',
  fontFamily: "Helvetica, Arial, sans-serif",
  contentWidth: 600,
};

const MAX_TOP_LEVEL_BLOCKS = 60;
const MAX_COLUMNS_PER_BLOCK = 3;
const MAX_BLOCKS_PER_COLUMN = 20;
const MAX_TEXT_LENGTH = 5000;
const MAX_SOCIAL_LINKS = 6;

const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)$/;
const ALIGNS: Align[] = ['left', 'center', 'right'];

class BlockValidationError extends Error {}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function checkString(v: unknown, field: string, maxLength = MAX_TEXT_LENGTH): string {
  if (typeof v !== 'string' || v.length > maxLength) throw new BlockValidationError(`${field}: chaîne invalide.`);
  return v;
}

function checkBool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function checkAlign(v: unknown, field: string): Align {
  if (!ALIGNS.includes(v as Align)) throw new BlockValidationError(`${field}: alignement invalide.`);
  return v as Align;
}

function checkColor(v: unknown, field: string): string {
  const s = checkString(v, field, 40);
  if (!SAFE_COLOR.test(s)) throw new BlockValidationError(`${field}: couleur invalide.`);
  return s;
}

function checkNumber(v: unknown, field: string, min: number, max: number): number {
  if (typeof v !== 'number' || Number.isNaN(v) || v < min || v > max) throw new BlockValidationError(`${field}: nombre hors limites (${min}-${max}).`);
  return v;
}

function checkFormat(props: Record<string, unknown>): TextFormat {
  return { bold: checkBool(props.bold, DEFAULT_FORMAT.bold), italic: checkBool(props.italic, DEFAULT_FORMAT.italic), underline: checkBool(props.underline, DEFAULT_FORMAT.underline) };
}

function checkSpacing(props: Record<string, unknown>): TextSpacing {
  const out: TextSpacing = {};
  if (typeof props.lineHeight === 'number' && props.lineHeight >= 1 && props.lineHeight <= 2.5) out.lineHeight = props.lineHeight;
  if (typeof props.letterSpacing === 'number' && props.letterSpacing >= -2 && props.letterSpacing <= 10 && props.letterSpacing !== 0) out.letterSpacing = props.letterSpacing;
  return out;
}

/** Every block gets a container even if the input omits one (older documents saved before this
 * field existed, or a block freshly created client-side without bothering to set it) — defaults to
 * fully transparent with light vertical breathing room, i.e. visually identical to before this
 * field existed. */
function checkContainer(v: unknown): ContainerStyle {
  if (!isPlainObject(v)) return { ...DEFAULT_CONTAINER };
  const backgroundColor = v.backgroundColor === null ? null : typeof v.backgroundColor === 'string' && SAFE_COLOR.test(v.backgroundColor) ? v.backgroundColor : null;
  const out: ContainerStyle = {
    backgroundColor,
    paddingTop: typeof v.paddingTop === 'number' && v.paddingTop >= 0 && v.paddingTop <= 120 ? v.paddingTop : DEFAULT_CONTAINER.paddingTop,
    paddingBottom: typeof v.paddingBottom === 'number' && v.paddingBottom >= 0 && v.paddingBottom <= 120 ? v.paddingBottom : DEFAULT_CONTAINER.paddingBottom,
    paddingX: typeof v.paddingX === 'number' && v.paddingX >= 0 && v.paddingX <= 120 ? v.paddingX : DEFAULT_CONTAINER.paddingX,
  };
  // Studio additions: kept only when meaningful, so an untouched block serialises exactly as before.
  if (typeof v.radius === 'number' && v.radius > 0 && v.radius <= 48) out.radius = v.radius;
  if (SHADOWS.includes(v.shadow as Shadow) && v.shadow !== 'none') out.shadow = v.shadow as Shadow;
  if (typeof v.borderWidth === 'number' && v.borderWidth > 0 && v.borderWidth <= 8 && typeof v.borderColor === 'string' && SAFE_COLOR.test(v.borderColor)) { out.borderWidth = v.borderWidth; out.borderColor = v.borderColor; }
  if (typeof v.maxWidth === 'number' && v.maxWidth >= 120 && v.maxWidth <= 800) out.maxWidth = v.maxWidth;
  if (Array.isArray(v.hideOn)) {
    const hide = DEVICES.filter((d) => (v.hideOn as unknown[]).includes(d));
    // Hiding a block on every device would make it a block nobody can ever see or find: refused rather than stored.
    if (hide.length > 0 && hide.length < DEVICES.length) out.hideOn = hide;
  }
  return out;
}

/**
 * A link/image URL is allowed to be a Humely variable placeholder (typically `{{link}}` for a
 * button — the whole point of the Simulation CTA use case), an https:// URL, or a relative `#`
 * anchor. Never javascript:/data:/vbscript: or a bare relative path (which could otherwise be used
 * to probe internal paths once rendered) — this is intentionally stricter than the general HTML
 * sanitizer's allowlist because block content is meant to be authored from scratch, not imported,
 * so there is no legacy content relying on anything looser.
 */
function checkUrl(v: unknown, field: string): string {
  const s = checkString(v, field, 500);
  if (s === '#' || /^\{\{[a-zA-Z_]+\}\}$/.test(s) || /^https:\/\//i.test(s)) return s;
  throw new BlockValidationError(`${field}: URL non autorisée (https:// ou {{variable}} uniquement).`);
}

function checkOptionalUrl(v: unknown, field: string): string | null {
  if (v === null || v === undefined || v === '') return null;
  return checkUrl(v, field);
}

/** An IMAGE block's `src`: either checkUrl's usual https://, `{{variable}}` or `#`, or a small raster image
 * uploaded directly (same validation/100KB cap as an organization logo or the page background — see
 * common/small-image.ts) — tried first, since a valid data: URL is always far longer than checkUrl's 500-char cap. */
/** A reference to an image of the Studio's asset library (`asset:<uuid>`). It is resolved to a URL at render time, and its
 * existence / ownership is checked by the template services on save — the schema only guarantees the shape. */
export const ASSET_REF = /^asset:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** Every asset id a document refers to (image blocks and the page background): what the services must authorise on save. */
export function collectAssetIds(doc: TemplateBlockDocument): string[] {
  const ids = new Set<string>();
  const visit = (b: LeafBlock) => { if (b.type === 'IMAGE') { const m = ASSET_REF.exec(b.props.src); if (m) ids.add(m[1]); } };
  for (const b of doc.blocks) { if (b.type === 'COLUMNS') b.props.columns.forEach((c) => c.forEach(visit)); else visit(b); }
  if (doc.designTokens.backgroundAssetId) ids.add(doc.designTokens.backgroundAssetId);
  return [...ids];
}

function checkImageSrc(v: unknown, field: string): string {
  // An image block that has no image YET is a normal state while a page is being built (the editor offers an empty slot to fill): it is stored as such
  // and renders as nothing; the Studio's quality panel reminds the author to fill it.
  if (v === '') return '';
  if (typeof v === 'string' && ASSET_REF.test(v)) return v;
  if (typeof v === 'string' && parseSmallImageDataUrl(v).ok) return v;
  return checkUrl(v, field);
}

function checkAlertVariant(v: unknown, field: string): AlertVariant {
  if (!ALERT_VARIANTS.includes(v as AlertVariant)) throw new BlockValidationError(`${field}: variante invalide.`);
  return v as AlertVariant;
}

function checkFileType(v: unknown, field: string): DocumentFileType {
  if (!DOCUMENT_FILE_TYPES.includes(v as DocumentFileType)) throw new BlockValidationError(`${field}: type de fichier invalide.`);
  return v as DocumentFileType;
}

function checkSsoProviders(v: unknown, id: string): SsoProvider[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > SSO_PROVIDERS.length) throw new BlockValidationError(`${id}: liste de fournisseurs invalide.`);
  return v.map((p) => {
    if (!SSO_PROVIDERS.includes(p as SsoProvider)) throw new BlockValidationError(`${id}: fournisseur SSO inconnu.`);
    return p as SsoProvider;
  });
}

function checkSocialLinks(v: unknown, id: string): SocialLink[] {
  // An empty list is allowed: the person may remove every logo (the block then renders nothing).
  if (!Array.isArray(v) || v.length > MAX_SOCIAL_LINKS) throw new BlockValidationError(`${id}: liste de réseaux sociaux invalide.`);
  return v.map((entry) => {
    if (!isPlainObject(entry)) throw new BlockValidationError(`${id}: lien social invalide.`);
    if (!SOCIAL_PLATFORMS.includes(entry.platform as SocialPlatform)) throw new BlockValidationError(`${id}: réseau social inconnu.`);
    return { platform: entry.platform as SocialPlatform, url: checkUrl(entry.url, 'url') };
  });
}

const MAX_TEXT_LINKS = 8;
const MAX_LIST_ITEMS = 30;
const MAX_TABLE_ROWS = 12;
const MAX_TABLE_COLUMNS = 4;

function checkStringList(v: unknown, id: string, field: string, min: number, max: number, maxLength: number): string[] {
  if (!Array.isArray(v) || v.length < min || v.length > max) throw new BlockValidationError(`${id}: ${field} invalide.`);
  return v.map((item) => checkString(item, field, maxLength));
}

/** A table is a grid of short strings: 1–12 rows of 1–4 cells, every row the same width. */
function checkTableRows(v: unknown, id: string): string[][] {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_TABLE_ROWS) throw new BlockValidationError(`${id}: tableau invalide.`);
  const rows = v.map((row) => checkStringList(row, id, 'cellules', 1, MAX_TABLE_COLUMNS, 200));
  if (rows.some((r) => r.length !== rows[0].length)) throw new BlockValidationError(`${id}: toutes les lignes du tableau doivent avoir le même nombre de colonnes.`);
  return rows;
}
function checkTextLinks(v: unknown, id: string): TextLink[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_TEXT_LINKS) throw new BlockValidationError(`${id}: liste de liens invalide.`);
  return v.map((entry) => {
    if (!isPlainObject(entry)) throw new BlockValidationError(`${id}: lien invalide.`);
    return { label: checkString(entry.label, 'label', 60), href: checkUrl(entry.href, 'href') };
  });
}

function validateLeaf(block: unknown): LeafBlock {
  if (!isPlainObject(block)) throw new BlockValidationError('Bloc invalide.');
  const id = checkString(block.id, 'id', 100);
  const props = block.props;
  if (!isPlainObject(props)) throw new BlockValidationError(`${id}: props invalides.`);
  const container = checkContainer(block.container);

  switch (block.type) {
    case 'HEADING':
      return { id, type: 'HEADING', container, props: { text: checkString(props.text, 'text'), level: [1, 2, 3].includes(props.level as number) ? (props.level as 1 | 2 | 3) : 2, align: checkAlign(props.align, 'align'), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 12, 48), ...checkFormat(props), ...checkSpacing(props) } };
    case 'TEXT':
      return { id, type: 'TEXT', container, props: { text: checkString(props.text, 'text'), align: checkAlign(props.align, 'align'), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 10, 32), ...checkFormat(props), ...checkSpacing(props) } };
    case 'IMAGE':
      return { id, type: 'IMAGE', container, props: { src: checkImageSrc(props.src, 'src'), alt: checkString(props.alt, 'alt', 300), width: checkNumber(props.width, 'width', 20, 800), align: checkAlign(props.align, 'align'), href: checkOptionalUrl(props.href, 'href'), borderRadius: checkNumber(props.borderRadius ?? 0, 'borderRadius', 0, 40), ...(typeof props.caption === 'string' && props.caption.trim() ? { caption: checkString(props.caption, 'caption', 200) } : {}) } };
    case 'BUTTON':
      return { id, type: 'BUTTON', container, props: { text: checkString(props.text, 'text', 200), href: checkUrl(props.href, 'href'), align: checkAlign(props.align, 'align'), backgroundColor: checkColor(props.backgroundColor, 'backgroundColor'), textColor: checkColor(props.textColor, 'textColor'), borderRadius: checkNumber(props.borderRadius, 'borderRadius', 0, 40), fullWidth: checkBool(props.fullWidth, false), bold: checkBool(props.bold, true), paddingY: checkNumber(props.paddingY ?? 14, 'paddingY', 4, 40), paddingX: checkNumber(props.paddingX ?? 24, 'paddingX', 4, 80) } };
    case 'DIVIDER':
      return { id, type: 'DIVIDER', container, props: { color: checkColor(props.color, 'color'), thickness: checkNumber(props.thickness ?? 1, 'thickness', 1, 12) } };
    case 'SPACER':
      return { id, type: 'SPACER', container, props: { height: checkNumber(props.height, 'height', 4, 200) } };
    case 'SOCIAL':
      return { id, type: 'SOCIAL', container, props: { links: checkSocialLinks(props.links, id), align: checkAlign(props.align, 'align') } };
    case 'CREDENTIALS':
      return { id, type: 'CREDENTIALS', container, props: { usernameLabel: checkString(props.usernameLabel, 'usernameLabel', 60), usernamePlaceholder: checkString(props.usernamePlaceholder, 'usernamePlaceholder', 100), passwordLabel: checkString(props.passwordLabel, 'passwordLabel', 60), passwordPlaceholder: checkString(props.passwordPlaceholder, 'passwordPlaceholder', 100), borderRadius: checkNumber(props.borderRadius ?? 8, 'borderRadius', 0, 40) } };
    case 'OTP':
      return { id, type: 'OTP', container, props: { label: checkString(props.label, 'label', 80), digits: ([4, 5, 6, 7, 8].includes(props.digits as number) ? props.digits : 6) as 4 | 5 | 6 | 7 | 8, borderRadius: checkNumber(props.borderRadius ?? 8, 'borderRadius', 0, 40) } };
    case 'ALERT':
      return { id, type: 'ALERT', container, props: { text: checkString(props.text, 'text', 300), variant: checkAlertVariant(props.variant, 'variant') } };
    case 'DOCUMENT':
      return { id, type: 'DOCUMENT', container, props: { fileType: checkFileType(props.fileType, 'fileType'), fileName: checkString(props.fileName, 'fileName', 150), fileMeta: checkString(props.fileMeta, 'fileMeta', 150), buttonText: checkString(props.buttonText, 'buttonText', 60), buttonColor: checkColor(props.buttonColor, 'buttonColor'), href: checkUrl(props.href, 'href'), borderRadius: checkNumber(props.borderRadius ?? 8, 'borderRadius', 0, 40) } };
    case 'SSO':
      return { id, type: 'SSO', container, props: { providers: checkSsoProviders(props.providers, id), href: checkUrl(props.href, 'href'), borderRadius: checkNumber(props.borderRadius ?? 8, 'borderRadius', 0, 40) } };
    case 'LIST':
      return { id, type: 'LIST', container, props: { ordered: checkBool(props.ordered, false), items: checkStringList(props.items, id, 'items', 1, MAX_LIST_ITEMS, 300), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 10, 32), align: checkAlign(props.align ?? 'left', 'align') } };
    case 'QUOTE':
      return { id, type: 'QUOTE', container, props: { text: checkString(props.text, 'text', 1000), author: checkString(props.author ?? '', 'author', 120), accentColor: checkColor(props.accentColor, 'accentColor'), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 10, 32) } };
    case 'TABLE':
      return { id, type: 'TABLE', container, props: { rows: checkTableRows(props.rows, id), header: checkBool(props.header, true), borderColor: checkColor(props.borderColor, 'borderColor'), headerBackground: checkColor(props.headerBackground, 'headerBackground'), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 10, 24) } };
    case 'LINKS':
      return { id, type: 'LINKS', container, props: { links: checkTextLinks(props.links, id), align: checkAlign(props.align, 'align'), color: checkColor(props.color, 'color'), fontSize: checkNumber(props.fontSize, 'fontSize', 10, 20) } };
    default:
      throw new BlockValidationError(`Type de bloc inconnu: ${String(block.type)}.`);
  }
}

function normalizeWidths(raw: unknown, count: number): number[] {
  if (Array.isArray(raw) && raw.length === count && raw.every((w) => typeof w === 'number' && w > 0 && w <= 100)) {
    const sum = raw.reduce((a, b) => a + b, 0);
    // Real layouts are typed by hand (e.g. "30/70") and rarely sum to exactly 100 — tolerate a
    // reasonable rounding band rather than rejecting an otherwise sane ratio outright.
    if (sum >= 95 && sum <= 105) return raw as number[];
  }
  return Array(count).fill(Number((100 / count).toFixed(2)));
}

function validateTop(block: unknown): TemplateBlock {
  if (!isPlainObject(block)) throw new BlockValidationError('Bloc invalide.');
  if (block.type === 'COLUMNS') {
    const id = checkString(block.id, 'id', 100);
    const props = block.props;
    if (!isPlainObject(props) || !Array.isArray(props.columns)) throw new BlockValidationError(`${id}: colonnes invalides.`);
    if (props.columns.length < 2 || props.columns.length > MAX_COLUMNS_PER_BLOCK) throw new BlockValidationError(`${id}: nombre de colonnes invalide.`);
    const columns = props.columns.map((col) => {
      if (!Array.isArray(col) || col.length > MAX_BLOCKS_PER_COLUMN) throw new BlockValidationError(`${id}: colonne invalide.`);
      return col.map(validateLeaf);
    });
    const widths = normalizeWidths(props.widths, columns.length);
    const out: ColumnsBlock['props'] = { columns, widths, gap: checkNumber(props.gap, 'gap', 0, 60) };
    if (Array.isArray(props.columnStyles) && props.columnStyles.length === columns.length) out.columnStyles = props.columnStyles.map(checkContainer);
    if (STACK_ON.includes(props.stackOn as StackOn) && props.stackOn !== 'mobile') out.stackOn = props.stackOn as StackOn;
    if (COLUMN_VALIGN.includes(props.valign as ColumnValign) && props.valign !== 'top') out.valign = props.valign as ColumnValign;
    return { id, type: 'COLUMNS', container: checkContainer(block.container), props: out };
  }
  return validateLeaf(block);
}

/** The one validation of a design-token object — used for a document's own tokens and for a saved brand kit. */
export function sanitizeDesignTokens(raw: unknown): DesignTokens {
  const rawTokens = isPlainObject(raw) ? raw : {};
  const designTokens: DesignTokens = {
    primaryColor: typeof rawTokens.primaryColor === 'string' && SAFE_COLOR.test(rawTokens.primaryColor) ? rawTokens.primaryColor : DEFAULT_DESIGN_TOKENS.primaryColor,
    backgroundColor: typeof rawTokens.backgroundColor === 'string' && SAFE_COLOR.test(rawTokens.backgroundColor) ? rawTokens.backgroundColor : DEFAULT_DESIGN_TOKENS.backgroundColor,
    backgroundImage: rawTokens.backgroundImage == null ? null : parseSmallImageDataUrl(rawTokens.backgroundImage).ok ? (rawTokens.backgroundImage as string) : null,
    cardBackgroundColor: rawTokens.cardBackgroundColor == null ? null : typeof rawTokens.cardBackgroundColor === 'string' && SAFE_COLOR.test(rawTokens.cardBackgroundColor) ? rawTokens.cardBackgroundColor : null,
    verticalAlign: VERTICAL_ALIGNS.includes(rawTokens.verticalAlign as VerticalAlign) ? (rawTokens.verticalAlign as VerticalAlign) : DEFAULT_DESIGN_TOKENS.verticalAlign,
    fontFamily: typeof rawTokens.fontFamily === 'string' && /^[a-zA-Z0-9\s,'"-]+$/.test(rawTokens.fontFamily) ? rawTokens.fontFamily : DEFAULT_DESIGN_TOKENS.fontFamily,
    contentWidth: typeof rawTokens.contentWidth === 'number' && rawTokens.contentWidth >= 320 && rawTokens.contentWidth <= 1100 ? rawTokens.contentWidth : DEFAULT_DESIGN_TOKENS.contentWidth,
  };
  // Studio additions, written only when set (see the DesignTokens type).
  const g = rawTokens.backgroundGradient;
  if (isPlainObject(g) && typeof g.from === 'string' && SAFE_COLOR.test(g.from) && typeof g.to === 'string' && SAFE_COLOR.test(g.to) && typeof g.angle === 'number' && g.angle >= 0 && g.angle <= 360) designTokens.backgroundGradient = { from: g.from, to: g.to, angle: Math.round(g.angle) };
  if (typeof rawTokens.backgroundAssetId === 'string' && UUID.test(rawTokens.backgroundAssetId)) designTokens.backgroundAssetId = rawTokens.backgroundAssetId;
  if (typeof rawTokens.cardRadius === 'number' && rawTokens.cardRadius >= 0 && rawTokens.cardRadius <= 48 && rawTokens.cardRadius !== 12) designTokens.cardRadius = rawTokens.cardRadius;
  if (SHADOWS.includes(rawTokens.cardShadow as Shadow) && rawTokens.cardShadow !== 'none') designTokens.cardShadow = rawTokens.cardShadow as Shadow;
  if (typeof rawTokens.cardPadding === 'number' && rawTokens.cardPadding >= 0 && rawTokens.cardPadding <= 80 && rawTokens.cardPadding !== 32) designTokens.cardPadding = rawTokens.cardPadding;
  return designTokens;
}

/** Throws a plain Error with a user-facing French message on any structural/content problem —
 * callers (the template services) catch it and convert to a 400, matching the pattern already used
 * for sanitizeTemplateHtmlAllowingStyle's own validation errors. */
export function validateBlockDocument(input: unknown): TemplateBlockDocument {
  if (!isPlainObject(input)) throw new BlockValidationError('Document de blocs invalide.');
  if (input.version !== 1) throw new BlockValidationError('Version de document non supportée.');
  // An empty document is a legitimate state (a blank canvas the person has not started on, or has just emptied): the Studio's quality check
  // reports it, and it renders as an empty page/message. What is NOT allowed is a malformed list.
  if (!Array.isArray(input.blocks)) throw new BlockValidationError('Document de blocs invalide.');
  if (input.blocks.length > MAX_TOP_LEVEL_BLOCKS) throw new BlockValidationError(`Trop de blocs (max ${MAX_TOP_LEVEL_BLOCKS}).`);
  const blocks = input.blocks.map(validateTop);

  const designTokens = sanitizeDesignTokens(input.designTokens);

  const out: TemplateBlockDocument = { version: 1, blocks, designTokens };
  if (typeof input.preheader === 'string' && input.preheader.trim()) out.preheader = checkString(input.preheader.trim(), 'preheader', 200);
  if (isPlainObject(input.plainText) && typeof input.plainText.text === 'string') {
    // Control characters (other than line breaks and tabs) have no place in a message; the length is bounded.
    const text = input.plainText.text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
    out.plainText = { text: checkString(text, 'plainText', 20000), basedOn: checkString(typeof input.plainText.basedOn === 'string' ? input.plainText.basedOn : '', 'basedOn', 64) };
  }
  return out;
}
