import { inlineCss } from './css-inliner';

/**
 * The one function that turns a stored (already sanitized) e-mail body into the HTML that is actually sent AND the
 * HTML shown in every preview — PreviewController (unsaved drafts), EmailTemplatesService.render/renderPreview
 * (stored templates), and CampaignsService.prepareDelivery (real sends) all call this, so there is no separate
 * "preview renderer" that can drift from what a recipient actually receives.
 *
 * Only inlines CSS (see css-inliner.ts) — the input must already be safe (sanitizeTemplateHtmlAllowingStyle for
 * tenant content, sanitizeImportedTemplateHtml for library/imported/ content); this function does not sanitize,
 * because doing so a second time here would strip properties the wide imported allowlist deliberately keeps (VML/
 * MSO attributes, background-image on a re-hosted asset…) while adding no security benefit — inlining only moves
 * CSS that already passed one of those two checks, it never introduces new markup.
 */
export function compileEmailHtml(alreadySanitizedBody: string): string {
  return inlineCss(alreadySanitizedBody);
}
