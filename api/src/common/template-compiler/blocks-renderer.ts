import { escapeHtml } from '../text-escape';
import { renderInlineHtml } from './inline-markup';
import { ASSET_REF, Align, AlertVariant, ContainerStyle, DesignTokens, DocumentFileType, LeafBlock, Shadow, SocialLink, SocialPlatform, SsoProvider, TemplateBlock, TemplateBlockDocument, TextLink } from './block-schema';

// Turns a VISUAL-mode block tree into HTML — the block-tree equivalent of the HTML/CSS mode's
// sanitizeTemplateHtmlAllowingStyle: this is the ONE place a block document becomes markup, called
// server-side only (never trusts a client-sent `body` for a VISUAL template — see
// PageTemplatesService/EmailTemplatesService). Two renderers, matching the rest of this pipeline's
// email-vs-landing split (docs/architecture/template-rendering.md): email uses a table layout
// (spec: "préférer table/tr/td — ne pas supposer que flex/grid fonctionneront partout"), landing
// uses div/flex (a real browser renders it, and flex is now a supported inline-style property —
// see html-sanitizer.ts). Both outputs still pass through sanitizeTemplateHtmlAllowingStyle
// afterwards as defense in depth, even though they're server-generated, not user-pasted.

function escapeMultiline(text: string): string {
  return escapeHtml(text).replace(/\n/g, '<br/>');
}

/**
 * What the renderers need from outside the document. `assetBase` is prefixed to a Studio asset reference (`asset:<id>`):
 * empty for a landing page (served by the API itself, so a root-relative `/studio-assets/<id>` resolves on its own),
 * the API's public origin for an e-mail (a mail client has no base URL) and for the editor's sandboxed preview.
 */
export type RenderContext = { assetBase?: string };
type RenderTokens = DesignTokens & { assetBase: string };

function withContext(doc: TemplateBlockDocument, ctx: RenderContext): RenderTokens {
  return { ...doc.designTokens, assetBase: (ctx.assetBase ?? '').replace(/\/$/, '') };
}

/** `asset:<id>` → the asset's public URL; anything else (https URL, data URL, `{{variable}}`) is left exactly as written. */
function resolveSrc(src: string, assetBase: string): string {
  const m = ASSET_REF.exec(src);
  return m ? `${assetBase}/studio-assets/${m[1]}` : src;
}

// Fixed strings (never built from user input), so the sanitizer's strict box-shadow pattern can match them.
const SHADOW_CSS: Record<Shadow, string> = {
  none: '',
  sm: '0 1px 3px 0 rgba(15,23,42,0.12)',
  md: '0 4px 16px 0 rgba(15,23,42,0.12)',
  lg: '0 12px 40px 0 rgba(15,23,42,0.18)',
};

/** Block ids come from the client: only a conservative subset ever reaches an HTML attribute. */
function domId(id: string): string {
  return `b-${id.replace(/[^A-Za-z0-9_-]/g, '')}`;
}

// Shared by both renderers — a plain <div> pair works identically inside a landing page's own flow and inside
// an e-mail <td> (no table semantics needed for two fields). No `name` attribute: see this file's own CREDENTIALS
// comment in block-schema.ts — the serve-time pipeline would strip it anyway, so it is simply never written.
function credentialsFieldsHtml(block: Extract<TemplateBlock, { type: 'CREDENTIALS' }>, fontFamily: string): string {
  const { usernameLabel, usernamePlaceholder, passwordLabel, passwordPlaceholder, borderRadius } = block.props;
  const fieldStyle = `width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #d1d5db;border-radius:${borderRadius}px;font-family:${fontFamily};font-size:14px;color:#111827`;
  const labelStyle = `display:block;margin-bottom:4px;font-family:${fontFamily};font-size:13px;color:#374151`;
  return (
    `<div style="margin-bottom:12px"><label style="${labelStyle}">${escapeHtml(usernameLabel)}</label><input type="text" placeholder="${escapeHtml(usernamePlaceholder)}" style="${fieldStyle}"/></div>` +
    `<div><label style="${labelStyle}">${escapeHtml(passwordLabel)}</label><input type="password" placeholder="${escapeHtml(passwordPlaceholder)}" style="${fieldStyle}"/></div>`
  );
}

function otpLabelStyle(fontFamily: string): string {
  return `display:block;margin-bottom:8px;font-family:${fontFamily};font-size:13px;color:#374151;text-align:center`;
}

// No `name` attribute, same reasoning as credentialsFieldsHtml above. `maxlength="1"` keeps each box to a single
// digit without any JS (purely declarative, browser-enforced); `inputmode="numeric"` only hints the mobile keyboard.
function otpDigitBox(fontFamily: string, borderRadius: number): string {
  const style = `width:44px;height:52px;text-align:center;font-family:${fontFamily};font-size:20px;font-weight:bold;color:#111827;border:1px solid #d1d5db;border-radius:${borderRadius}px;box-sizing:border-box`;
  return `<input type="text" maxlength="1" inputmode="numeric" style="${style}"/>`;
}

// ALERT and DOCUMENT both use a real emoji / a short text badge as their only "icon" — see this file's own
// CREDENTIALS/ALERT comment in block-schema.ts: no icon/image asset pipeline exists in this repo, and these
// render identically everywhere with zero extra infrastructure (same reasoning as SOCIAL_META below).
const ALERT_META: Record<AlertVariant, { emoji: string; bg: string; border: string; text: string }> = {
  warning: { emoji: '⚠️', bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  danger: { emoji: '🔒', bg: '#fef2f2', border: '#fecaca', text: '#991b1b' },
  info: { emoji: 'ℹ️', bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
  success: { emoji: '✅', bg: '#f0fdf4', border: '#bbf7d0', text: '#166534' },
};

const FILE_TYPE_COLOR: Record<DocumentFileType, string> = { PDF: '#dc2626', DOC: '#2563eb', XLS: '#16a34a', PPT: '#ea580c', ZIP: '#71717a', IMG: '#7c3aed' };

// Real provider logos, supplied directly (not fetched from Google/Apple/Microsoft's own CDN — the exact same
// re-hosting rule as every other asset under this path: a served simulation must never make a real employee's
// browser fetch anything from a server Humely doesn't control, see library/imported/README.md §"What gets
// rewritten". A root-relative path, not an absolute URL: SSO is landing-only (gated in BlockEditor.tsx's own
// palette), so it is always served same-origin through the API — never inside an e-mail body, where a relative
// image src would have no base URL to resolve against and simply fail to load.
const SSO_ASSET_BASE = '/imported-templates/assets';
const SSO_META: Record<SsoProvider, { label: string; logo: string }> = {
  google: { label: 'Google', logo: `${SSO_ASSET_BASE}/sso-google-logo.png` },
  apple: { label: 'Apple', logo: `${SSO_ASSET_BASE}/sso-apple-logo.png` },
  microsoft: { label: 'Microsoft', logo: `${SSO_ASSET_BASE}/sso-microsoft-logo.png` },
};

function textStyle(format: { bold: boolean; italic: boolean; underline: boolean }): string {
  const parts: string[] = [];
  if (format.bold) parts.push('font-weight:bold');
  if (format.italic) parts.push('font-style:italic');
  if (format.underline) parts.push('text-decoration:underline');
  return parts.join(';');
}

// A short, brand-recognizable label per platform (no icon image asset pipeline exists in this repo
// — see docs — so social links render as small colored pill badges rather than glyphs; still
// instantly legible, and unlike an <svg>/icon font, guaranteed to render identically in every e-mail
// client and browser with zero external dependency).
const SOCIAL_META: Record<SocialPlatform, { label: string; color: string }> = {
  facebook: { label: 'Facebook', color: '#1877f2' },
  twitter: { label: 'X / Twitter', color: '#0f1419' },
  linkedin: { label: 'LinkedIn', color: '#0a66c2' },
  instagram: { label: 'Instagram', color: '#d62976' },
  youtube: { label: 'YouTube', color: '#ff0000' },
  website: { label: 'Site web', color: '#374151' },
};

// --- Shared by both renderers: lists, quotations, tables, captions (tables and plain elements render the same in a mail client and a browser) ---

function listHtml(block: Extract<TemplateBlock, { type: 'LIST' }>, font: string, linkColor: string): string {
  const { ordered, items, color, fontSize, align } = block.props;
  const tag = ordered ? 'ol' : 'ul';
  const lis = items.map((item) => `<li style="margin:0 0 6px;text-align:${align}">${renderInlineHtml(item, { linkColor })}</li>`).join('');
  return `<${tag} style="margin:0;padding-left:22px;font-family:${font};font-size:${fontSize}px;line-height:1.5;color:${color};text-align:${align}">${lis}</${tag}>`;
}

// The accent bar is its own narrow cell with a background (a left border on the text cell is not in the allowed style list, and cell
// backgrounds are what every mail client agrees on).
function quoteHtml(block: Extract<TemplateBlock, { type: 'QUOTE' }>, font: string, linkColor: string): string {
  const { text, author, accentColor, color, fontSize } = block.props;
  const by = author.trim() ? `<p style="margin:8px 0 0;font-family:${font};font-size:${Math.max(11, fontSize - 2)}px;color:#6b7280">— ${escapeHtml(author)}</p>` : '';
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><td style="width:4px;background-color:${accentColor};font-size:1px;line-height:1px">&nbsp;</td><td style="padding:4px 0 4px 16px"><p style="margin:0;font-family:${font};font-size:${fontSize}px;line-height:1.5;font-style:italic;color:${color}">${renderInlineHtml(text, { linkColor })}</p>${by}</td></tr></table>`;
}

function tableHtml(block: Extract<TemplateBlock, { type: 'TABLE' }>, font: string, linkColor: string): string {
  const { rows, header, borderColor, headerBackground, color, fontSize } = block.props;
  const body = rows.map((row, r) => {
    const isHead = header && r === 0;
    const cells = row.map((cell) => `<td style="padding:8px 10px;border:1px solid ${borderColor};font-family:${font};font-size:${fontSize}px;line-height:1.4;color:${color};text-align:left;vertical-align:top${isHead ? `;font-weight:bold;background-color:${headerBackground}` : ''}">${renderInlineHtml(cell, { linkColor })}</td>`).join('');
    return `<tr>${cells}</tr>`;
  }).join('');
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${body}</table>`;
}

function captionHtml(caption: string | undefined, align: string, font: string): string {
  return caption?.trim() ? `<p style="margin:6px 0 0;font-family:${font};font-size:13px;line-height:1.4;color:#6b7280;text-align:${align}">${escapeHtml(caption)}</p>` : '';
}

// --- EMAIL (table-based) ---

// Shared responsive class for every COLUMNS cell (see renderBlocksToEmailHtml's <style> block):
// a single class-based !important rule, not per-instance CSS, exactly the technique real e-mail
// builders (Mailchimp, Klaviyo…) use — juice (common/template-compiler/css-inliner.ts) cannot
// inline a @media-scoped rule onto a specific element, so it stays in a retained <style> block,
// which is the whole point: the inline `width:X%` this same cell also carries applies on clients
// that ignore <style> entirely, and the media query stacks it full-width on ones that support it.
const MOBILE_COL_CLASS = 'hml-col';

function emailContainerStyle(container: ContainerStyle): string {
  const bg = container.backgroundColor ? `background-color:${container.backgroundColor};` : '';
  // Rounded corners and a border are table-safe on a <td>; a shadow and a max width are not reliably supported by mail clients, so they are not written.
  const radius = container.radius ? `border-radius:${container.radius}px;` : '';
  const border = container.borderWidth && container.borderColor ? `border:${container.borderWidth}px solid ${container.borderColor};` : '';
  return `${bg}${radius}${border}padding:${container.paddingTop}px ${container.paddingX}px ${container.paddingBottom}px`;
}

function spacingStyle(props: { lineHeight?: number; letterSpacing?: number }): string {
  return `${props.letterSpacing ? `;letter-spacing:${props.letterSpacing}px` : ''}`;
}

function emailLinksHtml(links: TextLink[], color: string, fontSize: number, fontFamily: string, align: string): string {
  const items = links.map((l) => `<a href="${escapeHtml(l.href)}" target="_blank" style="font-family:${fontFamily};font-size:${fontSize}px;color:${color};text-decoration:underline">${escapeHtml(l.label)}</a>`).join(`<span style="font-family:${fontFamily};font-size:${fontSize}px;color:${color}">&nbsp;&nbsp;·&nbsp;&nbsp;</span>`);
  return `<p align="${align}" style="margin:0;text-align:${align}">${items}</p>`;
}

function emailButtonHtml(block: Extract<TemplateBlock, { type: 'BUTTON' }>, fontFamily: string): string {
  const { text, href, backgroundColor, textColor, borderRadius, fullWidth, bold, paddingY, paddingX } = block.props;
  const linkStyle = `display:${fullWidth ? 'block' : 'inline-block'};padding:${paddingY}px ${paddingX}px;font-family:${fontFamily};font-size:15px;font-weight:${bold ? 'bold' : 'normal'};color:${textColor};text-decoration:none;border-radius:${borderRadius}px;text-align:center`;
  const cellStyle = `border-radius:${borderRadius}px;background-color:${backgroundColor}${fullWidth ? ';width:100%' : ''}`;
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse${fullWidth ? ';width:100%' : ''}"><tr><td style="${cellStyle}"><a href="${escapeHtml(href)}" target="_blank" style="${linkStyle}">${escapeHtml(text)}</a></td></tr></table>`;
}

// The real brand logos, as PNG (Simple Icons, CC0 — see api/public/social-assets). An image is what survives every mail client:
// Gmail and Outlook strip inline <svg>. The URL is absolute in an e-mail (no base URL there) and root-relative on a page.
const SOCIAL_ICON = 32;
function socialIconHtml(platform: SocialPlatform, url: string, base: string): string {
  const meta = SOCIAL_META[platform];
  return `<a href="${escapeHtml(url)}" target="_blank" style="text-decoration:none"><img src="${base}/social-assets/${platform}.png" width="${SOCIAL_ICON}" height="${SOCIAL_ICON}" alt="${escapeHtml(meta.label)}" style="display:block;width:${SOCIAL_ICON}px;height:${SOCIAL_ICON}px;border:0"/></a>`;
}

function emailSocialHtml(links: SocialLink[], base: string): string {
  if (links.length === 0) return '';
  const cells = links.map((l) => `<td style="padding:0 5px">${socialIconHtml(l.platform, l.url, base)}</td>`).join('');
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${cells}</tr></table>`;
}

// Centered via <td align="center">, never CSS margin:auto — table/<td> centering is the one technique every
// e-mail client actually supports (see this file's own top comment on preferring table/tr/td over flex/grid).
function otpEmailHtml(block: Extract<TemplateBlock, { type: 'OTP' }>, fontFamily: string): string {
  const cells = Array.from({ length: block.props.digits }, () => `<td style="padding:0 4px">${otpDigitBox(fontFamily, block.props.borderRadius)}</td>`).join('');
  return `<label style="${otpLabelStyle(fontFamily)}">${escapeHtml(block.props.label)}</label><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><td align="center"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>${cells}</tr></table></td></tr></table>`;
}

function alertEmailHtml(block: Extract<TemplateBlock, { type: 'ALERT' }>, fontFamily: string): string {
  const meta = ALERT_META[block.props.variant];
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;background-color:${meta.bg};border:1px solid ${meta.border};border-radius:8px"><tr><td style="padding:12px 0 12px 16px;font-size:18px;width:28px">${meta.emoji}</td><td style="padding:12px 16px 12px 8px;font-family:${fontFamily};font-size:14px;color:${meta.text}">${escapeHtml(block.props.text)}</td></tr></table>`;
}

function documentEmailHtml(block: Extract<TemplateBlock, { type: 'DOCUMENT' }>, fontFamily: string): string {
  const { fileType, fileName, fileMeta, buttonText, buttonColor, href, borderRadius } = block.props;
  const header =
    `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>` +
    `<td style="padding-right:12px;vertical-align:middle"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td style="background-color:${FILE_TYPE_COLOR[fileType]};border-radius:6px;padding:6px 8px;font-family:${fontFamily};font-size:11px;font-weight:bold;color:#ffffff">${escapeHtml(fileType)}</td></tr></table></td>` +
    `<td style="vertical-align:middle"><span style="display:block;font-family:${fontFamily};font-size:14px;font-weight:bold;color:#111827">${escapeHtml(fileName)}</span><span style="display:block;font-family:${fontFamily};font-size:12px;color:#6b7280;padding-top:2px">${escapeHtml(fileMeta)}</span></td>` +
    `</tr></table>`;
  const button = `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr><td style="border-radius:${borderRadius}px;background-color:${buttonColor}"><a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:10px 18px;font-family:${fontFamily};font-size:13px;font-weight:bold;color:#ffffff;text-decoration:none;border-radius:${borderRadius}px">${escapeHtml(buttonText)}</a></td></tr></table>`;
  return (
    `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #e5e7eb;border-radius:${borderRadius}px">` +
    `<tr><td style="padding:16px 16px 14px">${header}</td></tr>` +
    `<tr><td style="padding:0 16px 16px">${button}</td></tr>` +
    `</table>`
  );
}

function ssoEmailHtml(block: Extract<TemplateBlock, { type: 'SSO' }>, fontFamily: string): string {
  const { providers, href, borderRadius } = block.props;
  const rows = providers
    .map((p, i) => {
      const meta = SSO_META[p];
      const pb = i < providers.length - 1 ? 'padding-bottom:10px' : '';
      return (
        `<tr><td style="${pb}"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;border:1px solid #d1d5db;border-radius:${borderRadius}px;background-color:#ffffff"><tr>` +
        `<td style="padding:12px 0 12px 16px;width:32px"><img src="${meta.logo}" alt="${escapeHtml(meta.label)}" height="22" style="height:22px;width:auto"/></td>` +
        `<td style="padding:12px 16px 12px 0"><a href="${escapeHtml(href)}" target="_blank" style="display:block;text-align:center;font-family:${fontFamily};font-size:14px;font-weight:bold;color:#1f2937;text-decoration:none">Continuer avec ${escapeHtml(meta.label)}</a></td>` +
        `</tr></table></td></tr>`
      );
    })
    .join('');
  return `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${rows}</table>`;
}

/** Gives a block's row an id the Studio can address (the e-mail twin of landingWrap): `<tr>` → `<tr id="b-…">`. Purely structural. */
function withRowId(block: TemplateBlock, row: string): string {
  return row.replace(/^<tr>/, `<tr id="${domId(block.id)}">`);
}

function leafEmailRow(block: LeafBlock, tokens: RenderTokens): string {
  return withRowId(block, leafEmailRowInner(block, tokens));
}

function leafEmailRowInner(block: LeafBlock, tokens: RenderTokens): string {
  const font = tokens.fontFamily;
  const cStyle = emailContainerStyle(block.container);

  switch (block.type) {
    case 'HEADING': {
      const { text, level, align, color, fontSize } = block.props;
      return `<tr><td align="${align}" style="${cStyle}"><h${level} style="margin:0;font-family:${font};font-size:${fontSize}px;color:${color};text-align:${align};${textStyle(block.props)}${spacingStyle(block.props)}">${escapeHtml(text)}</h${level}></td></tr>`;
    }
    case 'TEXT': {
      const { text, align, color, fontSize } = block.props;
      return `<tr><td align="${align}" style="${cStyle}"><p style="margin:0;font-family:${font};font-size:${fontSize}px;line-height:${block.props.lineHeight ?? 1.5};color:${color};text-align:${align};${textStyle(block.props)}${spacingStyle(block.props)}">${renderInlineHtml(text, { linkColor: tokens.primaryColor })}</p></td></tr>`;
    }
    case 'IMAGE': {
      const { src, alt, width, align, href, borderRadius, caption } = block.props;
      if (!src) return `<tr><td style="${cStyle}"></td></tr>`;
      const img = `<img src="${escapeHtml(resolveSrc(src, tokens.assetBase))}" alt="${escapeHtml(alt)}" width="${width}" style="width:${width}px;max-width:100%;height:auto;border-radius:${borderRadius}px"/>`;
      return `<tr><td align="${align}" style="${cStyle}">${href ? `<a href="${escapeHtml(href)}" target="_blank">${img}</a>` : img}${captionHtml(caption, align, font)}</td></tr>`;
    }
    case 'BUTTON':
      return `<tr><td align="${block.props.align}" style="${cStyle}">${emailButtonHtml(block, font)}</td></tr>`;
    case 'DIVIDER':
      return `<tr><td style="${cStyle}"><hr style="border:0;border-top:${block.props.thickness}px solid ${block.props.color};margin:0"/></td></tr>`;
    case 'SPACER':
      return `<tr><td style="height:${block.props.height}px;line-height:${block.props.height}px;font-size:1px;${cStyle}">&nbsp;</td></tr>`;
    case 'SOCIAL':
      return `<tr><td align="${block.props.align}" style="${cStyle}">${emailSocialHtml(block.props.links, tokens.assetBase)}</td></tr>`;
    case 'CREDENTIALS':
      return `<tr><td style="${cStyle}">${credentialsFieldsHtml(block, font)}</td></tr>`;
    case 'OTP':
      return `<tr><td style="${cStyle}">${otpEmailHtml(block, font)}</td></tr>`;
    case 'ALERT':
      return `<tr><td style="${cStyle}">${alertEmailHtml(block, font)}</td></tr>`;
    case 'DOCUMENT':
      return `<tr><td style="${cStyle}">${documentEmailHtml(block, font)}</td></tr>`;
    case 'SSO':
      return `<tr><td style="${cStyle}">${ssoEmailHtml(block, font)}</td></tr>`;
    case 'LIST':
      return `<tr><td style="${cStyle}">${listHtml(block, font, tokens.primaryColor)}</td></tr>`;
    case 'QUOTE':
      return `<tr><td style="${cStyle}">${quoteHtml(block, font, tokens.primaryColor)}</td></tr>`;
    case 'TABLE':
      return `<tr><td style="${cStyle}">${tableHtml(block, font, tokens.primaryColor)}</td></tr>`;
    case 'LINKS':
      return `<tr><td align="${block.props.align}" style="${cStyle}">${emailLinksHtml(block.props.links, block.props.color, block.props.fontSize, font, block.props.align)}</td></tr>`;
  }
}

function topEmailRow(block: TemplateBlock, tokens: RenderTokens): string {
  if (block.type !== 'COLUMNS') return leafEmailRow(block, tokens);
  const { columns, widths, gap } = block.props;
  const cStyle = emailContainerStyle(block.container);
  const cells = columns
    .map((col, i) => {
      const rows = col.map((b) => leafEmailRow(b, tokens)).join('');
      const paddingRight = i < columns.length - 1 ? `padding-right:${gap}px` : '';
      const cs = block.props.columnStyles?.[i];
      // A styled column puts its look on an inner cell: the outer cell keeps the gap, so the colour never bleeds into it.
      const inner = `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr><td style="${cs ? emailContainerStyle(cs) : ''}"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${rows}</table></td></tr></table>`;
      return `<td id="bc-${domId(block.id).slice(2)}-${i}" class="${MOBILE_COL_CLASS}" style="width:${widths[i]}%;vertical-align:${block.props.valign === 'center' ? 'middle' : 'top'};${paddingRight}">${inner}</td>`;
    })
    .join('');
  return withRowId(block, `<tr><td style="${cStyle}"><table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%"><tr>${cells}</tr></table></td></tr>`);
}

export function renderBlocksToEmailHtml(doc: TemplateBlockDocument, ctx: RenderContext = {}): string {
  const tokens = withContext(doc, ctx);
  const rows = doc.blocks.map((b) => topEmailRow(b, tokens)).join('');
  const hasColumns = doc.blocks.some((b) => b.type === 'COLUMNS');
  // A single shared, class-based media query — juice (css-inliner.ts) cannot inline @media-scoped
  // rules onto a specific element, so this stays in a retained <style> block by design; every
  // client that ignores <style> entirely still gets the correct desktop-width inline `width:X%`.
  const responsiveStyle = hasColumns ? `<style>@media (max-width:480px){.${MOBILE_COL_CLASS}{display:block !important;width:100% !important;padding-right:0 !important}}</style>` : '';
  const { backgroundColor, cardBackgroundColor, contentWidth } = doc.designTokens;
  const innerTable = `<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%">${rows}</table>`;
  // One extra valid <tr><td> layer, present either way, so the "card" look (solid color + padding) is just a cell
  // style away rather than a structural branch — a <tr> sequence like `rows` can only ever sit inside a <table>,
  // never bare inside a <td>, so this nesting is required regardless of whether cardBackgroundColor is set.
  const content = `<tr><td style="${cardBackgroundColor ? `background-color:${cardBackgroundColor};border-radius:${doc.designTokens.cardRadius ?? 12}px;padding:${doc.designTokens.cardPadding ?? 32}px` : ''}">${innerTable}</td></tr>`;
  // The preheader is the inbox-list teaser: hidden in the message itself, shown by the mail client next to the subject.
  const preheader = doc.preheader ? `<div style="display:none;font-size:1px;line-height:1px;color:${backgroundColor};overflow:hidden">${escapeHtml(doc.preheader)}</div>` : '';
  return `${responsiveStyle}${preheader}<table cellpadding="0" cellspacing="0" style="border-collapse:collapse;width:100%;background-color:${backgroundColor}"><tr><td align="center" style="padding:24px 12px"><table cellpadding="0" cellspacing="0" width="${contentWidth}" style="border-collapse:collapse;width:100%;max-width:${contentWidth}px">${content}</table></td></tr></table>`;
}

// --- LANDING (div/flex-based) ---

function landingContainerStyle(container: ContainerStyle): string {
  const bg = container.backgroundColor ? `background-color:${container.backgroundColor};` : '';
  const radius = container.radius ? `border-radius:${container.radius}px;` : '';
  const border = container.borderWidth && container.borderColor ? `border:${container.borderWidth}px solid ${container.borderColor};` : '';
  const shadow = container.shadow && SHADOW_CSS[container.shadow] ? `box-shadow:${SHADOW_CSS[container.shadow]};` : '';
  return `${bg}${radius}${border}${shadow}padding:${container.paddingTop}px ${container.paddingX}px ${container.paddingBottom}px`;
}

// One class per device that hides a block, one per stacking breakpoint for columns. Breakpoints are the ones the Studio's
// device preview uses (mobile ≤ 640, tablet 641–1023, desktop ≥ 1024), so what the editor shows at a given width is what a
// recipient gets. A stacked row turns into a column (not a wrapping row): with no wrapping, the columns' percentages can
// never add up to more than the row and push a column onto a line of its own on a wide screen.
const LANDING_RESPONSIVE_CSS =
  '.hx-b{box-sizing:border-box}' +
  '@media (min-width:1024px){.hx-hide-d{display:none !important}}' +
  '@media (min-width:641px) and (max-width:1023px){.hx-hide-t{display:none !important}}' +
  '@media (max-width:640px){.hx-hide-m{display:none !important}.hx-cols.hx-stack-m{flex-direction:column !important;align-items:stretch !important}.hx-stack-m>.hx-col{flex:none !important;width:100% !important}}' +
  '@media (max-width:1023px){.hx-cols.hx-stack-t{flex-direction:column !important;align-items:stretch !important}.hx-stack-t>.hx-col{flex:none !important;width:100% !important}}';

/** Wraps a block's markup in an addressable element: the id lets the Studio map a click in its preview back to the block,
 * the classes carry per-device visibility, and a maximum width centres the block. Purely structural — no visual change when unset. */
function landingWrap(block: TemplateBlock, html: string): string {
  const c = block.container;
  const classes = ['hx-b', ...(c.hideOn ?? []).map((d) => `hx-hide-${d[0]}`)].join(' ');
  const style = c.maxWidth ? ` style="max-width:${c.maxWidth}px;margin-left:auto;margin-right:auto"` : '';
  return `<div id="${domId(block.id)}" class="${classes}"${style}>${html}</div>`;
}

function landingSocialHtml(links: SocialLink[], align: Align, base: string): string {
  if (links.length === 0) return '';
  const items = links.map((l) => `<span style="display:inline-block">${socialIconHtml(l.platform, l.url, base)}</span>`).join('');
  // A flex row aligns with justify-content (text-align does nothing to it).
  const justify = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
  return `<div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:${justify}">${items}</div>`;
}

function otpLandingHtml(block: Extract<TemplateBlock, { type: 'OTP' }>, fontFamily: string): string {
  const boxes = Array.from({ length: block.props.digits }, () => otpDigitBox(fontFamily, block.props.borderRadius)).join('');
  return `<label style="${otpLabelStyle(fontFamily)}">${escapeHtml(block.props.label)}</label><div style="display:flex;justify-content:center;gap:8px">${boxes}</div>`;
}

function alertLandingHtml(block: Extract<TemplateBlock, { type: 'ALERT' }>, fontFamily: string): string {
  const meta = ALERT_META[block.props.variant];
  return `<div style="display:flex;align-items:center;gap:10px;background-color:${meta.bg};border:1px solid ${meta.border};border-radius:8px;padding:12px 16px"><span style="font-size:18px">${meta.emoji}</span><span style="font-family:${fontFamily};font-size:14px;color:${meta.text}">${escapeHtml(block.props.text)}</span></div>`;
}

function documentLandingHtml(block: Extract<TemplateBlock, { type: 'DOCUMENT' }>, fontFamily: string): string {
  const { fileType, fileName, fileMeta, buttonText, buttonColor, href, borderRadius } = block.props;
  return (
    `<div style="border:1px solid #e5e7eb;border-radius:${borderRadius}px;padding:16px">` +
    `<div style="display:flex;align-items:center;gap:12px">` +
    `<span style="background-color:${FILE_TYPE_COLOR[fileType]};border-radius:6px;padding:6px 8px;font-family:${fontFamily};font-size:11px;font-weight:bold;color:#ffffff">${escapeHtml(fileType)}</span>` +
    `<div><span style="display:block;font-family:${fontFamily};font-size:14px;font-weight:bold;color:#111827">${escapeHtml(fileName)}</span><span style="display:block;font-family:${fontFamily};font-size:12px;color:#6b7280;padding-top:2px">${escapeHtml(fileMeta)}</span></div>` +
    `</div>` +
    `<div style="padding-top:14px"><a href="${escapeHtml(href)}" target="_blank" style="display:inline-block;padding:10px 18px;font-family:${fontFamily};font-size:13px;font-weight:bold;color:#ffffff;background-color:${buttonColor};text-decoration:none;border-radius:${borderRadius}px">${escapeHtml(buttonText)}</a></div>` +
    `</div>`
  );
}

function ssoLandingHtml(block: Extract<TemplateBlock, { type: 'SSO' }>, fontFamily: string): string {
  const { providers, href, borderRadius } = block.props;
  return providers
    .map((p, i) => {
      const meta = SSO_META[p];
      const marginBottom = i < providers.length - 1 ? 'margin-bottom:10px;' : '';
      return (
        `<a href="${escapeHtml(href)}" target="_blank" style="${marginBottom}display:flex;align-items:center;gap:10px;width:100%;box-sizing:border-box;padding:12px 16px;border:1px solid #d1d5db;border-radius:${borderRadius}px;background-color:#ffffff;text-decoration:none">` +
        `<img src="${meta.logo}" alt="${escapeHtml(meta.label)}" height="22" style="height:22px;width:auto"/>` +
        `<span style="flex:1;text-align:center;font-family:${fontFamily};font-size:14px;font-weight:600;color:#1f2937">Continuer avec ${escapeHtml(meta.label)}</span>` +
        `</a>`
      );
    })
    .join('');
}

function leafLandingHtml(block: LeafBlock, tokens: RenderTokens): string {
  return landingWrap(block, leafLandingInner(block, tokens));
}

function leafLandingInner(block: LeafBlock, tokens: RenderTokens): string {
  const font = tokens.fontFamily;
  const cStyle = landingContainerStyle(block.container);
  switch (block.type) {
    case 'HEADING': {
      const { text, level, align, color, fontSize } = block.props;
      return `<div style="${cStyle}"><h${level} style="margin:0;font-family:${font};font-size:${fontSize}px;color:${color};text-align:${align};${textStyle(block.props)}${spacingStyle(block.props)}">${escapeHtml(text)}</h${level}></div>`;
    }
    case 'TEXT': {
      const { text, align, color, fontSize } = block.props;
      return `<div style="${cStyle}"><p style="margin:0;font-family:${font};font-size:${fontSize}px;line-height:${block.props.lineHeight ?? 1.5};color:${color};text-align:${align};${textStyle(block.props)}${spacingStyle(block.props)}">${renderInlineHtml(text, { linkColor: tokens.primaryColor })}</p></div>`;
    }
    case 'IMAGE': {
      const { src, alt, width, align, href, borderRadius, caption } = block.props;
      if (!src) return `<div style="${cStyle}"></div>`;
      const img = `<img src="${escapeHtml(resolveSrc(src, tokens.assetBase))}" alt="${escapeHtml(alt)}" style="width:${width}px;max-width:100%;height:auto;border-radius:${borderRadius}px"/>`;
      return `<div style="${cStyle};text-align:${align}">${href ? `<a href="${escapeHtml(href)}" target="_blank">${img}</a>` : img}${captionHtml(caption, align, font)}</div>`;
    }
    case 'BUTTON': {
      const { text, href, align, backgroundColor, textColor, borderRadius, fullWidth, bold, paddingY, paddingX } = block.props;
      return `<div style="${cStyle};text-align:${align}"><a href="${escapeHtml(href)}" target="_blank" style="display:${fullWidth ? 'block' : 'inline-block'};padding:${paddingY}px ${paddingX}px;font-family:${font};font-size:15px;font-weight:${bold ? 'bold' : 'normal'};background-color:${backgroundColor};color:${textColor};border-radius:${borderRadius}px;text-decoration:none;text-align:center">${escapeHtml(text)}</a></div>`;
    }
    case 'DIVIDER':
      return `<div style="${cStyle}"><hr style="border:0;border-top:${block.props.thickness}px solid ${block.props.color};margin:0"/></div>`;
    case 'SPACER':
      return `<div style="height:${block.props.height}px"></div>`;
    case 'SOCIAL':
      return `<div style="${cStyle}">${landingSocialHtml(block.props.links, block.props.align, tokens.assetBase)}</div>`;
    case 'CREDENTIALS':
      return `<div style="${cStyle}">${credentialsFieldsHtml(block, font)}</div>`;
    case 'OTP':
      return `<div style="${cStyle}">${otpLandingHtml(block, font)}</div>`;
    case 'ALERT':
      return `<div style="${cStyle}">${alertLandingHtml(block, font)}</div>`;
    case 'DOCUMENT':
      return `<div style="${cStyle}">${documentLandingHtml(block, font)}</div>`;
    case 'SSO':
      return `<div style="${cStyle}">${ssoLandingHtml(block, font)}</div>`;
    case 'LIST':
      return `<div style="${cStyle}">${listHtml(block, font, tokens.primaryColor)}</div>`;
    case 'QUOTE':
      return `<div style="${cStyle}">${quoteHtml(block, font, tokens.primaryColor)}</div>`;
    case 'TABLE':
      return `<div style="${cStyle}">${tableHtml(block, font, tokens.primaryColor)}</div>`;
    case 'LINKS': {
      const { links, align, color, fontSize } = block.props;
      const justify = align === 'left' ? 'flex-start' : align === 'right' ? 'flex-end' : 'center';
      const items = links.map((l) => `<a href="${escapeHtml(l.href)}" target="_blank" style="font-family:${font};font-size:${fontSize}px;color:${color};text-decoration:underline">${escapeHtml(l.label)}</a>`).join('');
      return `<div style="${cStyle}"><div style="display:flex;flex-wrap:wrap;justify-content:${justify};gap:6px 18px">${items}</div></div>`;
    }
  }
}

function topLandingHtml(block: TemplateBlock, tokens: RenderTokens): string {
  if (block.type !== 'COLUMNS') return leafLandingHtml(block, tokens);
  const { columns, widths, gap, columnStyles, stackOn, valign } = block.props;
  const cStyle = landingContainerStyle(block.container);
  // flex-grow carries the configured ratio over a zero basis, so the gap is taken off the row first and the percentages can
  // never overflow it. Stacking is done by the media queries above (see LANDING_RESPONSIVE_CSS), keyed off `stackOn`.
  const align = valign === 'center' ? 'center' : valign === 'stretch' ? 'stretch' : 'flex-start';
  const cols = columns.map((col, i) => `<div id="bc-${domId(block.id).slice(2)}-${i}" class="hx-col" style="flex:${widths[i]} 1 0%;min-width:0;${columnStyles?.[i] ? `${landingContainerStyle(columnStyles[i])}` : ''}">${col.map((b) => leafLandingHtml(b, tokens)).join('')}</div>`).join('');
  return landingWrap(block, `<div class="hx-cols hx-stack-${stackOn === 'tablet' ? 't' : stackOn === 'never' ? 'x' : 'm'}" style="${cStyle};display:flex;align-items:${align};gap:${gap}px">${cols}</div>`);
}

export function renderBlocksToLandingHtml(doc: TemplateBlockDocument, ctx: RenderContext = {}): string {
  const tokens = withContext(doc, ctx);
  const body = doc.blocks.map((b) => topLandingHtml(b, tokens)).join('');
  const { backgroundColor, backgroundImage, backgroundGradient, backgroundAssetId, cardBackgroundColor, verticalAlign, contentWidth, fontFamily } = doc.designTokens;
  // Background, in order of precedence: an uploaded asset, an embedded small image, a gradient, the plain colour (always set underneath).
  const pageStyle = backgroundAssetId
    ? `background-color:${backgroundColor};background-image:url(${tokens.assetBase}/studio-assets/${backgroundAssetId});background-size:cover;background-position:center`
    : backgroundImage
      ? `background-color:${backgroundColor};background-image:url(${backgroundImage});background-size:cover;background-position:center`
      : backgroundGradient
        ? `background-color:${backgroundColor};background-image:linear-gradient(${backgroundGradient.angle}deg,${backgroundGradient.from},${backgroundGradient.to})`
        : `background-color:${backgroundColor}`;
  const cardShadow = doc.designTokens.cardShadow && SHADOW_CSS[doc.designTokens.cardShadow] ? `box-shadow:${SHADOW_CSS[doc.designTokens.cardShadow]};` : '';
  // A card with no padding is a split layout whose columns reach its edges: its rounded corners must clip them.
  const clip = (doc.designTokens.cardPadding ?? 32) === 0 && (doc.designTokens.cardRadius ?? 12) > 0 ? 'overflow:hidden;' : '';
  const cardStyle = cardBackgroundColor ? `background-color:${cardBackgroundColor};border-radius:${doc.designTokens.cardRadius ?? 12}px;padding:${doc.designTokens.cardPadding ?? 32}px;${cardShadow}${clip}` : '';
  // min-height:100vh (not height) so the chosen color/image always reaches the bottom of the viewport even when
  // the page is served at the user's real viewport height — never clipped, and still free to grow taller than
  // 100vh for a long page. box-sizing:border-box keeps the vertical padding from pushing it past that height.
  // verticalAlign 'center': the OUTER wrapper centers its one child both ways via flex — a single flex child needs
  // no flex-direction:column, align-items/justify-content already center it on the cross/main axis respectively.
  // 'top' (default): plain block flow, centered only horizontally via the card's own margin:0 auto, same as before
  // this field existed.
  const outerStyle = `${pageStyle};padding:24px 12px;min-height:100vh;box-sizing:border-box${verticalAlign === 'center' ? ';display:flex;align-items:center;justify-content:center' : ''}`;
  const cardWrapperStyle = `${cardStyle}width:100%;max-width:${contentWidth}px;font-family:${fontFamily}${verticalAlign === 'top' ? ';margin:0 auto' : ''}`;
  return `<style>${LANDING_RESPONSIVE_CSS}</style><div style="${outerStyle}"><div style="${cardWrapperStyle}">${body}</div></div>`;
}
