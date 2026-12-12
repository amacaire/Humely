import sanitizeHtml from 'sanitize-html';

/**
 * Strips a defined allowlist of "safe presentation" CSS. In particular no property that can take an arbitrary
 * url()/expression() value (background, content, cursor…) is allowed, so inline styles can't be used to smuggle
 * a script or exfiltrate data. background-image is the one deliberate, narrow exception below: restricted to a
 * `url(data:image/(png|jpeg|webp);base64,…)` whose shape matches common/small-image.ts's own validation exactly
 * (same 100KB-capped raster image used for an organization logo or a personal avatar) — never an external host,
 * so it carries none of the exfiltration/tracking risk a general url() would.
 */
const SAFE_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)$/;
const SAFE_BACKGROUND_IMAGE = /^url\(data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*\)$/;
// Studio additions. Each pattern is deliberately narrow — the renderer only ever writes these exact shapes:
//  - a two-stop gradient between plain colours (no url(), nothing a tracker could hide in);
//  - an image of the Studio's own asset library, served by this API (a root-relative path, or this API's own origin —
//    never another host, so a hand-written page cannot use it to make a recipient's browser call somewhere else);
//  - one of the fixed soft shadows.
const OWN_ORIGIN = (() => { try { return new URL(process.env.API_URL ?? 'http://localhost:3001').origin.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); } catch { return 'http://localhost:3001'; } })();
const SAFE_GRADIENT = /^linear-gradient\(\d{1,3}deg,\s?(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+),\s?(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)\)$/;
const OWN_STUDIO_ASSET = new RegExp(`^url\\((${OWN_ORIGIN})?/studio-assets/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\)$`);
const SAFE_SHADOW = /^0 \d{1,2}px \d{1,3}px (-?\d{1,2}(px)? )?rgba\(\d{1,3},\d{1,3},\d{1,3},[0-9.]{1,4}\)$/;
const SAFE_LENGTH = /^-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?$/;
// padding/margin's CSS shorthand takes 1 to 4 space-separated lengths (top[, right[, bottom[, left]]]) — e.g. the
// block-tree renderer's own `padding:${top}px ${x}px ${bottom}px` (blocks-renderer.ts's emailContainerStyle/
// landingContainerStyle, used on EVERY block's own container). SAFE_LENGTH alone only matches a single value, so
// sanitize-html — which drops a declaration outright unless the ENTIRE value matches one allowed pattern — was
// silently stripping every multi-value padding/margin this renderer ever produces, collapsing all block spacing
// to zero the moment a VISUAL template actually got compiled (reproduced against a real saved template: compare
// the renderer's intended `padding:16px 24px 16px` against the stored, sanitized body with no padding at all).
const SAFE_LENGTH_LIST = /^-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?(\s+-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?){0,3}$/;
// width/height, additionally allowing the literal keyword `auto` — the renderer always sets an IMAGE block's
// `height` to `auto` (only its width is user-configured, to preserve the image's natural aspect ratio), which
// SAFE_LENGTH also rejected outright (no digits) for the same reason as above.
const SAFE_LENGTH_OR_AUTO = /^(auto|-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?)$/;
// margin's shorthand, additionally allowing `auto` as any of its 1-4 tokens — renderBlocksToLandingHtml's own
// outer wrapper centers itself with `margin:0 auto`, which SAFE_LENGTH_LIST alone also silently stripped (same
// failure mode as the padding/height one above: every token must be numeric, and "auto" has no digits).
const SAFE_MARGIN_LIST = /^(auto|-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?)(\s+(auto|-?\d+(\.\d+)?(px|em|rem|%|vh|vw)?)){0,3}$/;
// A border value: widths, styles, colours (rgb()/hsl() included), and never a CSS function that could run or fetch something
// (`expression(` of old engines, `url(`). The character set alone let `expression(alert(1))` through (found 2026-12-12).
const SAFE_BORDER = /^(?![\s\S]*(?:expression|url)\s*\()[0-9a-zA-Z#,.\s()]+$/i;

const allowedStyles = {
  '*': {
    color: [SAFE_COLOR],
    'background-color': [SAFE_COLOR],
    'background-image': [SAFE_BACKGROUND_IMAGE, SAFE_GRADIENT, OWN_STUDIO_ASSET],
    'box-shadow': [SAFE_SHADOW],
    overflow: [/^(visible|hidden)$/],
    'letter-spacing': [/^-?\d+(\.\d+)?(px|em)?$/],
    'background-size': [/^(cover|contain|auto)$/],
    'background-position': [/^center$/],
    'text-align': [/^(left|right|center|justify)$/],
    'font-size': [SAFE_LENGTH],
    'font-weight': [/^(normal|bold|lighter|bolder|[1-9]00)$/],
    'font-style': [/^(normal|italic)$/],
    'font-family': [/^[a-zA-Z0-9\s,'"-]+$/],
    'line-height': [SAFE_LENGTH],
    padding: [SAFE_LENGTH_LIST],
    'padding-top': [SAFE_LENGTH],
    'padding-bottom': [SAFE_LENGTH],
    'padding-left': [SAFE_LENGTH],
    'padding-right': [SAFE_LENGTH],
    margin: [SAFE_MARGIN_LIST],
    'margin-top': [SAFE_LENGTH_OR_AUTO],
    'margin-bottom': [SAFE_LENGTH_OR_AUTO],
    'margin-left': [SAFE_LENGTH_OR_AUTO],
    'margin-right': [SAFE_LENGTH_OR_AUTO],
    border: [SAFE_BORDER],
    // One side only, same values as `border`: the Studio's DIVIDER block draws its line with `border-top`. Without these, the
    // sanitiser dropped the line from every rendered e-mail, so a divider showed as empty space (found 2026-12-12).
    'border-top': [SAFE_BORDER],
    'border-bottom': [SAFE_BORDER],
    'border-left': [SAFE_BORDER],
    'border-right': [SAFE_BORDER],
    'border-radius': [SAFE_LENGTH],
    width: [SAFE_LENGTH_OR_AUTO],
    height: [SAFE_LENGTH_OR_AUTO],
    'max-width': [SAFE_LENGTH_OR_AUTO],
    // The block-editor's own landing renderer sets `min-height:100vh` on the page wrapper, so the chosen page
    // background/image always reaches the bottom of the viewport instead of stopping at content height.
    'min-height': [SAFE_LENGTH_OR_AUTO],
    display: [/^(block|inline|inline-block|flex|none)$/],
    // Lets a CREDENTIALS block's <input> be `width:100%` plus its own padding/border without overflowing its
    // container — a single safe keyword, no injection surface.
    'box-sizing': [/^(border-box|content-box)$/],
    'text-decoration': [/^(none|underline|line-through)$/],
    'border-collapse': [/^(collapse|separate)$/],
    // Needed for table-based email layouts (a `<td>`'s default vertical-align is "middle", which
    // looks wrong for columns of uneven content height) — a pure alignment keyword, no injection surface.
    'vertical-align': [/^(top|middle|bottom|baseline)$/],
    // Companions to `display: flex` above — without these, a flex container's own inline style
    // (e.g. `display:flex;flex-direction:column` on an outer wrapper, a common pattern for
    // stacking full-width sections) keeps `display:flex` but silently loses the property that
    // actually controls the layout, defaulting to flex's initial row/nowrap/stretch behavior —
    // every flex child then gets squeezed side by side instead of stacking, full width, as
    // authored. None of these take a url()/expression()-capable value.
    'flex-direction': [/^(row|row-reverse|column|column-reverse)$/],
    'flex-wrap': [/^(nowrap|wrap|wrap-reverse)$/],
    'align-items': [/^(flex-start|flex-end|center|baseline|stretch|normal)$/],
    'justify-content': [/^(flex-start|flex-end|center|space-between|space-around|space-evenly|normal)$/],
    'align-self': [/^(auto|flex-start|flex-end|center|baseline|stretch|normal)$/],
    flex: [/^-?[0-9]+(\.[0-9]+)?(\s-?[0-9]+(\.[0-9]+)?)?(\s(auto|-?[0-9]+(\.[0-9]+)?(px|%|em|rem)?))?$|^(auto|none|initial)$/],
    'flex-grow': [/^[0-9]+(\.[0-9]+)?$/],
    'flex-shrink': [/^[0-9]+(\.[0-9]+)?$/],
    'flex-basis': [/^(auto|0)$|^-?[0-9]+(\.[0-9]+)?(px|%|em|rem)$/],
    gap: [SAFE_LENGTH],
  },
};

const BASE_ALLOWED_TAGS = [
  'a', 'b', 'strong', 'i', 'em', 'u', 'br', 'hr', 'p', 'div', 'span',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li',
  'table', 'thead', 'tbody', 'tr', 'td', 'th',
  'img', 'small', 'blockquote', 'code', 'pre',
  'form', 'input', 'button', 'label', 'fieldset', 'legend', 'select', 'option', 'textarea',
];
const BASE_ALLOWED_ATTRIBUTES = {
  // `data-hx-email`: marks where the second page of a two-page login journey shows the e-mail typed on the first (see
  // assets/landing-journey.js). Purely declarative: it does nothing on a page that is not part of such a journey.
  '*': ['style', 'class', 'data-hx-email'],
  a: ['href', 'target', 'rel'],
  img: ['src', 'alt', 'width', 'height'],
  // maxlength/inputmode: the OTP block's single-digit boxes (purely declarative HTML, no JS — maxlength is
  // browser-enforced on its own, inputmode only hints the virtual keyboard).
  input: ['type', 'name', 'placeholder', 'required', 'maxlength', 'inputmode'],
  select: ['name'],
  option: ['value'],
  textarea: ['name', 'placeholder', 'rows'],
  button: ['type'],
  table: ['cellpadding', 'cellspacing', 'width'],
  td: ['colspan', 'rowspan', 'align'],
  th: ['colspan', 'rowspan', 'align'],
};

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: BASE_ALLOWED_TAGS,
  allowedAttributes: BASE_ALLOWED_ATTRIBUTES,
  allowedStyles,
  allowedSchemes: ['http', 'https', 'mailto'],
  allowedSchemesByTag: { img: ['http', 'https', 'data'] },
  allowProtocolRelative: false,
  // Neutralize forms structurally; the exact action is rewritten per-request by neuterFormActions.
  transformTags: {
    form: sanitizeHtml.simpleTransform('form', { action: '#', method: 'post' }, true),
    input: (tagName, attribs) => ({
      tagName,
      attribs: attribs.type === 'password' ? { ...attribs, type: 'password', value: '' } : attribs,
    }),
  },
  disallowedTagsMode: 'discard',
};

/** The single point where any user-authored template HTML (page or email) is made safe to store and render. */
export function sanitizeTemplateHtml(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}

// --- Style-aware tenant sanitizer (allows a <style> block to survive) ---
//
// sanitizeTemplateHtml above never allowed <style>, which is why a pasted `<style>.button{...}</style>` was
// silently dropped on save — the actual root cause of the reported "CSS doesn't apply" bug. The functions below
// let <style> survive sanitization, but only as input to common/template-compiler/ (CSS inlining for e-mail,
// pass-through for landing pages, which render in a real browser): nothing calls sanitizeTemplateHtmlAllowingStyle
// and stores the result as a final, un-compiled answer to an untrusted request.
const DANGEROUS_CSS = /@import|expression\s*\(|-moz-binding|javascript:|url\s*\(|<\/?script/i;

/**
 * Validates the raw CSS text inside every <style> block. sanitize-html treats <style> content as opaque text (like
 * <script>) — it is never parsed as CSS, so the `allowedStyles` property allowlist that governs inline `style="..."`
 * ATTRIBUTES never applies here. This is therefore the actual security boundary for that text: no @import,
 * expression(), -moz-binding, javascript:, or nested <script> — and no url() at all. Tenant content has no asset
 * re-hosting pipeline (unlike library/imported/), so any url()-capable declaration (background-image, @font-face,
 * cursor…) would be an invisible tracking/exfiltration channel with no legitimate use in a pasted <style> block.
 */
function assertNoDangerousCss(html: string): void {
  const styleBlocks = html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? [];
  for (const block of styleBlocks) {
    if (DANGEROUS_CSS.test(block)) {
      throw new Error(
        'Le bloc <style> contient une construction CSS non autorisée (url(), @import, expression() et javascript: sont interdits).',
      );
    }
  }
}

const STYLE_AWARE_OPTIONS: sanitizeHtml.IOptions = {
  ...SANITIZE_OPTIONS,
  allowedTags: [...BASE_ALLOWED_TAGS, 'style'],
  allowedAttributes: {
    ...BASE_ALLOWED_ATTRIBUTES,
    // A pasted <style> block is realistically ID-selector-heavy (#u_body a, #content_form_1
    // button:hover…) — real-world exported HTML (usecure, Unlayer, and every similar builder)
    // targets elements by id far more than by class. Without `id` surviving here, the <style>
    // block itself would render fine but half its rules would silently match nothing: the exact
    // "looks broken" complaint this whole fix exists to resolve, just moved one level down. `id`
    // carries no injection capability on its own (no url()/expression() context) and this content
    // is always rendered in an isolated document (preview iframe, sent e-mail, served landing
    // page) — never Humely's own app DOM — so an id colliding with something else has no effect.
    '*': [...BASE_ALLOWED_ATTRIBUTES['*'], 'id'],
  },
  // sanitize-html flags <style> as "inherently vulnerable" for the same reason noted on the imported sanitizer
  // below (CSS-only exfiltration via url()) — assertNoDangerousCss above is the real guarantee against that,
  // run unconditionally before this option is ever reached.
  allowVulnerableTags: true,
};

/**
 * Same security guarantees as sanitizeTemplateHtml (no script/iframe/event handlers/javascript: URLs) but keeps a
 * <style> block intact instead of discarding it. Used only as the first step of the e-mail/landing compile
 * pipeline (common/template-compiler/, PageTemplatesService) — never as a final, stored answer on its own.
 */
export function sanitizeTemplateHtmlAllowingStyle(html: string): string {
  assertNoDangerousCss(html);
  return sanitizeHtml(html, STYLE_AWARE_OPTIONS);
}

// --- Imported template sanitizer (library/imported/ only — never used for tenant-submitted HTML) ---
//
// The templates under library/imported/ are developer-authored: fetched, reviewed and rewritten by hand (external
// assets re-hosted, vendor placeholders replaced by Humely's own {{first_name}}/{{link}}/…) before ever reaching this
// function, exactly like the hand-written library/templates/*.ts content. Tenant-submitted HTML NEVER goes through
// this path — CreatePageTemplateDto/CreateEmailTemplateDto still only ever call sanitizeTemplateHtml() above. The
// wider allowlist below exists to preserve these pre-built designs' own layout (a <style> block, background images,
// a few extra presentational properties) pixel for pixel, not to accept arbitrary third-party markup unreviewed.
const MSO_BLOCK = /<!--\[if[^\]]*\]>[\s\S]*?<!\[endif\]-->|<!--<!\[endif\]-->/gi;

const IMPORTED_SAFE_LENGTH = /^-?\d+(\.\d+)?(px|em|rem|%|vh|vw|pt)?$/;
// background-image is restricted to a URL we serve ourselves (assets are re-hosted at import time — see
// library/imported/README) or none/inherit: never an arbitrary third-party host, so no template can make a real
// recipient's browser call out to a server Humely does not control.
const OWN_ASSET_URL = /^(none|inherit|url\(["']?\/imported-templates\/assets\/[a-zA-Z0-9._-]+["']?\))$/;
const importedAllowedStyles = {
  '*': {
    ...allowedStyles['*'],
    'background-image': [OWN_ASSET_URL],
    background: [OWN_ASSET_URL, SAFE_COLOR],
    'box-shadow': [/^[0-9a-zA-Z#,.\s()%-]+$/],
    position: [/^(static|relative|absolute)$/],
    top: [IMPORTED_SAFE_LENGTH],
    left: [IMPORTED_SAFE_LENGTH],
    right: [IMPORTED_SAFE_LENGTH],
    bottom: [IMPORTED_SAFE_LENGTH],
    overflow: [/^(visible|hidden|auto|clip)$/],
    'vertical-align': [/^(top|middle|bottom|baseline)$/],
    'white-space': [/^(normal|nowrap|pre)$/],
    'letter-spacing': [IMPORTED_SAFE_LENGTH],
    'text-transform': [/^(none|uppercase|lowercase|capitalize)$/],
    'min-width': [IMPORTED_SAFE_LENGTH],
    'min-height': [IMPORTED_SAFE_LENGTH],
    'list-style': [/^[a-zA-Z-]+$/],
    'border-top': [SAFE_BORDER],
    'border-bottom': [SAFE_BORDER],
    'border-left': [SAFE_BORDER],
    'border-right': [SAFE_BORDER],
    'border-color': [SAFE_COLOR],
    'border-style': [/^(none|solid|dashed|dotted)$/],
    'border-width': [IMPORTED_SAFE_LENGTH],
    'table-layout': [/^(auto|fixed)$/],
    'mso-line-height-rule': [/^exactly$/],
    'mso-table-lspace': [/^0pt$/],
    'mso-table-rspace': [/^0pt$/],
    'text-underline': [/^none$/],
    float: [/^(left|right|none)$/],
  },
};

const IMPORTED_SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  ...SANITIZE_OPTIONS,
  allowedTags: [...BASE_ALLOWED_TAGS, 'style', 'head', 'meta', 'title', 'center', 'html', 'body'],
  allowedAttributes: {
    ...BASE_ALLOWED_ATTRIBUTES,
    '*': [...BASE_ALLOWED_ATTRIBUTES['*'], 'id', 'align', 'valign', 'width', 'height', 'bgcolor', 'border', 'role', 'lang'],
    meta: ['charset', 'name', 'content'],
    table: [...BASE_ALLOWED_ATTRIBUTES.table, 'width', 'role', 'bgcolor', 'border', 'align'],
    // VML namespace declarations: inert text everywhere except Outlook's own renderer, which needs them to draw the
    // VML shapes inside the MSO conditional comments preserved by sanitizeImportedTemplateHtml.
    html: ['xmlns', 'xmlns:v', 'xmlns:o', 'lang'],
  },
  allowedStyles: importedAllowedStyles,
  // sanitize-html flags <style> as "inherently vulnerable" (its usual worry: CSS-only attribute-selector exfiltration
  // via url()). That specific vector needs a url() to reach an attacker's host, and importedAllowedStyles above allows
  // only our own re-hosted asset paths in url() context — the acknowledged risk is accepted deliberately, for this
  // reviewed content only.
  allowVulnerableTags: true,
};

/**
 * Sanitizes a developer-imported template (library/imported/) for storage — same intent as sanitizeTemplateHtml
 * (no <script>, no event handlers, no javascript:/data: URLs, no exfiltration-capable CSS), but with a wider
 * allowlist so a reviewed, pre-built design's own <style> block and layout survive intact. MSO conditional comments
 * (<!--[if mso]>…<![endif]-->) are preserved verbatim: real browsers treat them as inert comments (only Outlook's
 * Word rendering engine interprets them), so passing them through unparsed keeps Outlook's rendering correct without
 * ever creating a live DOM node from them.
 */
export function sanitizeImportedTemplateHtml(html: string): string {
  const preserved: string[] = [];
  const withPlaceholders = html.replace(MSO_BLOCK, (block) => {
    preserved.push(block);
    return `\u0000MSO${preserved.length - 1}\u0000`;
  });
  const cleaned = sanitizeHtml(withPlaceholders, IMPORTED_SANITIZE_OPTIONS);
  // eslint-disable-next-line no-control-regex -- \u0000 is a deliberate, unambiguous placeholder delimiter (never legal in HTML text).
  const restored = cleaned.replace(/\u0000MSO(\d+)\u0000/g, (_m, i) => preserved[Number(i)] ?? '');
  if (/@import|expression\(|-moz-binding|javascript:|<script/i.test(restored)) {
    throw new Error('Imported template failed a defence-in-depth content check.');
  }
  return restored;
}

// Re-exported for existing call sites — see text-escape.ts for why it moved (Jest-testability).
export { escapeHtml } from './text-escape';

/** Removes one attribute (quoted or bare) from the inside of a tag. */
function stripAttribute(attrs: string, name: string): string {
  return attrs.replace(new RegExp(`\\s${name}\\s*=\\s*("[^"]*"|'[^']*'|[^\\s>]+)`, 'gi'), '').replace(new RegExp(`\\s${name}(?=\\s|/|$)`, 'gi'), '');
}

/**
 * Forces every <form> in already-sanitized HTML to submit to our own neutered endpoint, regardless
 * of what the template author configured, and removes the `name` attribute from every field
 * (input/textarea/select). A browser only serialises *named* controls, so the POST body is empty:
 * whatever the simulated victim typed (e.g. a password) never leaves their device — not even to us.
 * This holds without any JavaScript on the page.
 */
export function neuterFormActions(html: string, submitUrl: string): string {
  return html
    .replace(/<form\b([^>]*)>/gi, (_match, attrs: string) => {
      const withoutActionOrMethod = stripAttribute(attrs.replace(/\s(action|method)\s*=\s*("[^"]*"|'[^']*')/gi, ''), 'autocomplete');
      return `<form${withoutActionOrMethod} action="${submitUrl}" method="post" autocomplete="off">`;
    })
    .replace(/<(input|textarea|select)\b([^>]*)>/gi, (_match, tag: string, attrs: string) => {
      const cleaned = stripAttribute(stripAttribute(attrs, 'name'), 'autocomplete').replace(/\s*\/$/, '');
      return `<${tag}${cleaned} autocomplete="off"${/\/\s*>$/.test(_match) ? ' /' : ''}>`;
    });
}

const NON_TEXT_INPUT = /^(submit|button|hidden|checkbox|radio|image|reset|file)$/i;
const TEXT_INPUT = /<input\b([^>]*)>/gi;

function attr(attrs: string, name: string): string | null {
  const match = new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(` ${attrs}`);
  return match ? (match[2] ?? match[3] ?? match[4] ?? '') : null;
}

/**
 * Makes a served landing page actually submit, WITHOUT changing how it looks. Pasted "login" designs often have
 * inputs but no <form>, or a primary button typed `button` (which never submits). At serve time only (the stored
 * design is untouched):
 *  - no <form> around the fields → the whole content is wrapped in a `display:contents` form (the box disappears
 *    from layout, so the rendering is pixel-identical);
 *  - no submit control → the LAST plain button after the last field becomes the submit button (same markup and
 *    classes, only its `type`) — never the first: a real login form routinely has a utility button sitting
 *    between the fields and the actual submit CTA (a password show/hide toggle is the near-universal case),
 *    and grabbing the first one would silently turn that toggle into "submit" while leaving the real call to
 *    action inert. The true submit control is conventionally the final actionable element in the form — unless a
 *    later button says otherwise: a button labelled like a call to action wins over one that merely comes last (a
 *    language picker under "Suivant", say), so the button a person would press is the one that submits.
 * Fields keep no `name` (see neuterFormActions), so nothing typed is ever transmitted.
 */
const SUBMIT_LABEL = /^(suivant|continuer|connexion|se connecter|valider|envoyer|confirmer|acc[ée]der|next|continue|sign in|log ?in|submit|send|confirm|verify|v[ée]rifier)\b/i;

export function ensureSubmittable(html: string, submitUrl: string): string {
  let lastInputEnd = -1;
  let hasField = false;
  TEXT_INPUT.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TEXT_INPUT.exec(html))) {
    const type = attr(m[1], 'type') ?? 'text';
    if (NON_TEXT_INPUT.test(type)) continue;
    hasField = true;
    lastInputEnd = m.index + m[0].length;
  }
  if (!hasField) return html;

  let out = html;
  const hasSubmit = /<button\b(?![^>]*\stype\s*=\s*["']?(button|reset))[^>]*>/i.test(out) || /<input\b[^>]*\stype\s*=\s*["']?(submit|image)/i.test(out);
  if (!hasSubmit) {
    const rest = out.slice(lastInputEnd);
    const buttons = [...rest.matchAll(/<button\b([^>]*)>/gi)];
    const labelOf = (b: RegExpExecArray) => rest.slice(b.index + b[0].length).split(/<\/button>/i)[0].replace(/<[^>]*>/g, ' ').trim();
    const button = buttons.filter((b) => SUBMIT_LABEL.test(labelOf(b))).at(-1) ?? buttons.at(-1);
    if (button) {
      const withoutType = button[1].replace(/\s(type)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/i, '');
      const start = lastInputEnd + button.index;
      out = `${out.slice(0, start)}<button${withoutType} type="submit">${out.slice(start + button[0].length)}`;
    }
  }
  if (!/<form\b/i.test(out)) {
    out = `<form action="${submitUrl}" method="post" autocomplete="off" style="display:contents">${out}</form>`;
  }
  return out;
}
