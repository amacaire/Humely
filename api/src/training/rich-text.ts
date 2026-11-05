import sanitizeHtml from 'sanitize-html';

// The sanitizer for a SLIDE's rich-text content — deliberately its OWN allowlist, much narrower than the general-purpose
// `common/html-sanitizer.ts` (which allows tables/forms/inputs for full page/e-mail templates): a slide's content only ever
// comes from the studio's own toolbar (bold/italic/underline/heading/quote/lists/link/image), so nothing wider is legitimate.
// Same discipline already applied to block-schema.ts's URL checks: narrower than strictly necessary, because there is no
// legacy content here that would need the extra room.

const ALLOWED_TAGS = ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 'h2', 'h3', 'blockquote', 'ol', 'ul', 'li', 'a', 'img'];
const ALLOWED_ATTRIBUTES = { a: ['href'], img: ['src', 'alt'] };

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedTags: ALLOWED_TAGS,
  allowedAttributes: ALLOWED_ATTRIBUTES,
  allowedSchemes: ['https', 'mailto'],
  // http is only here for images: the studio's own upload endpoint returns a same-origin API URL, which is http in local
  // dev — same allowance the general-purpose html-sanitizer already makes for img (`img: ['http', 'https', 'data']`
  // there). Never data: — inline images belong in real uploaded files now, not base64 blobs in the content column.
  allowedSchemesByTag: { img: ['http', 'https'] },
  allowProtocolRelative: false,
  disallowedTagsMode: 'discard', // strip the tag but keep its text, the same choice already made for template bodies.
};

/** The single point where a slide's rich-text content is made safe to store and render — mirrors sanitizeTemplateHtml's role
 * for full templates, scoped to what the studio's own toolbar can ever produce. Never throws: unsafe markup is discarded,
 * not rejected, so a paste from Word/Docs is cleaned up rather than failing the whole autosave. */
export function sanitizeSlideContent(html: string): string {
  return sanitizeHtml(html, SANITIZE_OPTIONS);
}
