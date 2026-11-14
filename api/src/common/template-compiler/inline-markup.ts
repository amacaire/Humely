import { escapeHtml } from '../text-escape';

// "Rich text" for the Studio's text blocks, WITHOUT letting anyone write HTML: a tiny, closed markup that the editor's toolbar
// produces and this module turns into markup. Everything is HTML-escaped FIRST, and only then are the three constructs below
// replaced — so the only tags that can ever appear are the ones written here.
//
//   **gras**       →  <strong>
//   *italique*     →  <em>
//   [libellé](url) →  <a href>   (only https://, #, a {{variable}} or mailto: — anything else stays plain text)
//
// Variables ({{first_name}}…) contain underscores, which is why underscores are NOT markup. Pure module (Jest-testable).

const LINK = /\[([^\]\n]{1,200})\]\(([^)\s]{1,500})\)/g;
const BOLD = /\*\*([^*\n]+?)\*\*/g;
const ITALIC = /(?<![*\w])\*([^*\n]+?)\*(?![*\w])/g;

/** The destinations a link in text may point to — the same rule as a button (see checkUrl in block-schema.ts), plus mailto:. */
export function isAllowedLink(url: string): boolean {
  return url === '#' || /^\{\{[a-zA-Z_]+\}\}$/.test(url) || /^https:\/\/[^\s<>"']+$/i.test(url) || /^mailto:[^\s<>"']+@[^\s<>"']+$/i.test(url);
}

export function renderInlineHtml(text: string, opts: { linkColor?: string } = {}): string {
  // Links first, on the escaped text: the label and the address are already safe to interpolate, and a URL that does not pass the
  // allowlist is left exactly as typed (escaped), never turned into a link.
  const color = opts.linkColor && /^(#[0-9a-fA-F]{3,8}|rgba?\([0-9.,%\s]+\)|[a-zA-Z]+)$/.test(opts.linkColor) ? `color:${opts.linkColor};` : '';
  return escapeHtml(text)
    .replace(LINK, (whole, label: string, url: string) => {
      // escapeHtml turned & into &amp; etc. in the address: undo it only to TEST the address, keep the escaped one for output.
      const raw = url.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'");
      return isAllowedLink(raw) ? `<a href="${url}" target="_blank" style="${color}text-decoration:underline">${label}</a>` : whole;
    })
    .replace(BOLD, '<strong>$1</strong>')
    .replace(ITALIC, '<em>$1</em>')
    .replace(/\n/g, '<br/>');
}

/** The same markup as plain text: links become `label (url)`, emphasis marks disappear. */
export function inlineToPlain(text: string): string {
  return text
    .replace(LINK, (whole, label: string, url: string) => (isAllowedLink(url) ? (url === '#' ? label : `${label} (${url.replace(/^mailto:/i, '')})`) : whole))
    .replace(BOLD, '$1')
    .replace(ITALIC, '$1');
}

/** Every address a piece of marked-up text links to (allowed or not) — used to check that an automatic edit never adds a link. */
export function extractLinks(text: string): string[] {
  return [...text.matchAll(LINK)].map((m) => m[2]);
}
