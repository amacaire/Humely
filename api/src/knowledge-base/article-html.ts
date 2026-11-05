// Pure module (Jest-testable): the sanitiser of knowledge-base articles — the help centre (written by Humely) and the employee
// library (written by each organisation's admins, published on the public /learn/:orgSlug page). Both are rendered with
// dangerouslySetInnerHTML, so this is the only thing standing between an article body and the reader's browser.
//
// Deliberately NOT the phishing-template sanitiser (common/html-sanitizer.ts): that one must keep forms, inputs and remote
// images, because a simulated landing page is made of them. Documentation never is — a form in an article can only be a fake
// login slipped into an official page by a compromised author account, and a remote image a tracking pixel.
import sanitizeHtml from 'sanitize-html';

const OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ['h2', 'h3', 'h4', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'strong', 'b', 'em', 'i', 'u', 's', 'sup', 'sub', 'code', 'pre', 'blockquote', 'a'],
  // No class, no style, no id (the article page generates the heading anchors itself), no event handler.
  allowedAttributes: { a: ['href', 'title', 'target', 'rel'] },
  // Relative links (/help/…, /settings/…) stay allowed; protocol-relative ones (//evil.example) do not.
  allowedSchemes: ['https', 'http', 'mailto'],
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard',
  transformTags: {
    // The article's title is the page's only <h1>.
    h1: 'h2',
    // A link leaving Humely opens in a new tab, without giving that site a handle on this one; an internal link never does.
    a: (tagName, attribs) => {
      const external = /^https?:\/\//i.test(attribs.href ?? '');
      const { target: _target, rel: _rel, ...rest } = attribs;
      return { tagName, attribs: external ? { ...rest, target: '_blank', rel: 'noopener noreferrer' } : rest };
    },
  },
};

export function sanitizeArticleHtml(html: string): string {
  return sanitizeHtml(html, OPTIONS);
}
