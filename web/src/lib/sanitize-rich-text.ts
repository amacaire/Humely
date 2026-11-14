// A minimal, browser-only HTML sanitizer mirroring the server's allowlist (api/src/training/rich-text.ts). The server is the
// only real authority — every value that ever reaches another viewer went through it before being stored. This exists
// purely as defense in depth for the studio's OWN preview: between a paste into the rich-text editor and the next successful
// autosave, the browser's contentEditable can contain HTML the author pasted (e.g. from a webpage) that was never sanitized
// yet. Rendering that via dangerouslySetInnerHTML without this pass would let a pasted <script> execute in the author's own
// session when they open "Prévisualiser" — a narrow, same-session risk, but a real one, so it is closed here too.

const ALLOWED_TAGS = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'H2', 'H3', 'BLOCKQUOTE', 'OL', 'UL', 'LI', 'A', 'IMG']);
const ALLOWED_ATTRIBUTES: Record<string, string[]> = { A: ['href'], IMG: ['src', 'alt'], BLOCKQUOTE: ['data-callout'] };
export const CALLOUT_KINDS = ['info', 'warning', 'tip'] as const;
export type CalloutKind = (typeof CALLOUT_KINDS)[number];

function cleanNode(parent: Node) {
  for (const child of [...parent.childNodes]) {
    if (child.nodeType === Node.TEXT_NODE) continue;
    if (child.nodeType !== Node.ELEMENT_NODE) { parent.removeChild(child); continue; }
    const el = child as HTMLElement;
    if (!ALLOWED_TAGS.has(el.tagName)) {
      // Discard the tag but keep sanitizing its children in place (mirrors the server's `disallowedTagsMode: 'discard'`) —
      // replacing with flattened textContent would drop allowed structure nested inside, e.g. the wrapping <div> Chromium's
      // execCommand adds around a <ul> would otherwise take the whole list down with it. Clean el's subtree first, while it's
      // still their parent, THEN unwrap the now-sanitized children — the outer loop's snapshot won't revisit them otherwise.
      cleanNode(el);
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el);
      continue;
    }
    for (const attr of [...el.attributes]) {
      if (!(ALLOWED_ATTRIBUTES[el.tagName] ?? []).includes(attr.name)) el.removeAttribute(attr.name);
    }
    if (el.tagName === 'BLOCKQUOTE' && el.hasAttribute('data-callout') && !(CALLOUT_KINDS as readonly string[]).includes(el.getAttribute('data-callout') ?? '')) el.removeAttribute('data-callout');
    if (el.tagName === 'A' && !/^https:\/\/|^mailto:/.test(el.getAttribute('href') ?? '')) el.removeAttribute('href');
    // http allowed alongside https, mirroring rich-text.ts server-side: the studio's own upload endpoint can return a
    // same-origin http URL in local dev, and this preview must render exactly what the server will actually store.
    if (el.tagName === 'IMG' && !/^https:\/\/|^http:\/\//.test(el.getAttribute('src') ?? '')) { parent.removeChild(el); continue; }
    cleanNode(el);
  }
}

/** Browser-only (uses DOMParser/document) — call only from client components. */
export function sanitizeRichTextForDisplay(html: string): string {
  if (typeof window === 'undefined') return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  cleanNode(doc.body);
  return doc.body.innerHTML;
}
