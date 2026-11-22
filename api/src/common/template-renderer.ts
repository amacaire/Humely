// Imported from text-escape.ts directly, not html-sanitizer.ts: the latter pulls in `sanitize-html`, an ESM
// package Jest's CommonJS runner cannot load (see that file's own doc comment) — this keeps template-renderer.ts
// genuinely dependency-free and unit-testable, which is the whole point of it being a "pure module".
import { escapeHtml } from './text-escape';

export type TemplateVariables = {
  first_name?: string;
  last_name?: string;
  email?: string;
  company_name?: string;
  campaign_name?: string;
  /** Long French date of the campaign (e.g. « 12 septembre 2026 »). */
  campaign_date?: string;
  /** The campaign's own destination — the per-recipient click-tracking URL, which itself resolves (server-side,
   * at click time) to whichever landing page the campaign selected, or to the pedagogical reveal page when it
   * didn't select one. This is what makes a button dynamic: an author who writes `{{link}}` always ends up
   * pointing at THIS campaign's chosen destination, never a URL hard-coded in the template. A static URL typed
   * instead (e.g. `https://example.com/document`) is simply not this placeholder, so it is never touched —
   * only the literal `{{link}}` token is ever substituted. */
  link?: string;
};

export const SAMPLE_TEMPLATE_VARIABLES: Required<TemplateVariables> = {
  first_name: 'Jean',
  last_name: 'Dupont',
  email: 'jean.dupont@exemple.fr',
  company_name: 'Exemple SARL',
  campaign_name: "Campagne d'exemple",
  campaign_date: new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }),
  link: 'https://app.humely.fr/t/apercu-exemple',
};

export const formatCampaignDate = (date: Date = new Date()) => date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

/** Same long date as formatCampaignDate, plus the time of day — built from two separate
 * `toLocale*` calls (rather than one `toLocaleString` with combined options) so the "à" separator
 * is never at the mercy of how a given Node/ICU build happens to punctuate a combined format. */
export const formatCampaignDateTime = (date: Date = new Date()) =>
  `${formatCampaignDate(date)} à ${date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z_]+)\s*\}\}/g;

/**
 * Replaces {{variable}} placeholders with HTML-escaped values. Any variable not present in the
 * provided set (never real secrets — only display names sourced from our own database) is left
 * untouched rather than throwing, so a template referencing an unknown variable degrades gracefully.
 *
 * `{{date}}` and `{{date_time}}` are the one exception: neither is ever passed in by a caller (unlike
 * `campaign_date`, which is fixed to the campaign's own launch date) — they are always "right now",
 * injected here on every call so they stay correct however long after sending a recipient actually
 * opens the message or lands on the page. `{{date_time}}` adds the exact hour, for a template that
 * needs more precision than the day alone (e.g. "reçu le {{date_time}}" on a notification mock-up).
 */
export function renderTemplate(content: string, variables: TemplateVariables): string {
  const lookup: Record<string, string | undefined> = { ...variables, date: formatCampaignDate(), date_time: formatCampaignDateTime() };
  let substituted = false;
  const rendered = content.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = lookup[name];
    if (value === undefined) return match;
    substituted = true;
    return escapeHtml(value);
  });
  // Escaping is enough in text, not in a URL: a variable written inside href="…" takes a person's name or company as it was imported or
  // synchronised from a directory — "javascript:…" would then be a link. The stored template was sanitised; what the variables bring is
  // checked here, after substitution.
  return substituted ? neutralizeDangerousUrls(rendered) : rendered;
}

const URL_ATTRIBUTE = /(\s(?:href|src|action|formaction|xlink:href|background|poster)\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)/gi;

function decodeEntities(value: string): string {
  return value
    .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => String.fromCodePoint(Math.min(parseInt(hex, 16), 0x10ffff)))
    .replace(/&#(\d+);?/g, (_m, dec: string) => String.fromCodePoint(Math.min(Number(dec), 0x10ffff)))
    .replace(/&colon;/gi, ':')
    .replace(/&(tab|newline);/gi, ' ');
}

/** Whether a URL, as a browser reads it (entities decoded, invisible characters dropped), runs code instead of going somewhere. */
export function isDangerousUrl(raw: string): boolean {
  // eslint-disable-next-line no-control-regex -- browsers ignore these inside a scheme ("java\tscript:" is "javascript:")
  const normalised = decodeEntities(raw).replace(/[\u0000-\u0020\u007f-\u009f]/g, '').toLowerCase();
  // An image cannot run code from an <img>; a top-level data: navigation is blocked by browsers. Only other data: types are refused.
  if (/^data:image\//.test(normalised)) return false;
  return /^(javascript|vbscript|livescript|data):/.test(normalised);
}

/** Every href/src/action whose value would run code becomes "#": the page or message keeps its look, the link leads nowhere. */
export function neutralizeDangerousUrls(html: string): string {
  return html.replace(URL_ATTRIBUTE, (match, prefix: string, quoted: string) => {
    const value = /^["']/.test(quoted) ? quoted.slice(1, -1) : quoted;
    return isDangerousUrl(value) ? `${prefix}"#"` : match;
  });
}

/**
 * The same substitution for text that is NOT HTML: a subject line and the plain-text part. Values are inserted as they are — escaping
 * them (as renderTemplate does for HTML) would turn "Dupont & Fils" into "Dupont &amp; Fils" in an inbox list. Control characters are
 * dropped so a value can never break a header line.
 */
export function renderPlainTemplate(content: string, variables: TemplateVariables): string {
  const lookup: Record<string, string | undefined> = { ...variables, date: formatCampaignDate(), date_time: formatCampaignDateTime() };
  return content.replace(VARIABLE_PATTERN, (match, name: string) => {
    const value = lookup[name];
    // eslint-disable-next-line no-control-regex
    return value !== undefined ? value.replace(/[\u0000-\u001f\u007f]/g, ' ') : match;
  });
}

/**
 * The HTML body of a simulation e-mail, rendered — with one extra rule for `{{link}}` specifically: a template
 * that never references it would otherwise give the recipient no way to generate a click event at all, so a
 * visible call-to-action pointing at `variables.link` is appended as a last resort. Checked on the ORIGINAL,
 * unrendered body (once rendered, the placeholder itself is gone) — and this never touches any OTHER link the
 * template contains, static or not; only the absence of the literal `{{link}}` token triggers it.
 */
export function renderCampaignEmailBody(rawBody: string, variables: TemplateVariables): string {
  const rendered = renderTemplate(rawBody, variables);
  if (!variables.link || rawBody.includes('{{link}}')) return rendered;
  return `${rendered}<p><a href="${escapeHtml(variables.link)}">Consulter le message</a></p>`;
}
