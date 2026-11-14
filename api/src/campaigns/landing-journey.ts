// Pure module (Jest-testable): the script tag of a two-page login journey. See assets/landing-journey.js for what the script does.
import { escapeHtml } from '../common/text-escape';
import { isValidTemplateLanguage, type TemplateLanguage } from '../common/template-languages';

export type JourneyRole = 'first' | 'second';

// The only text the journey adds to a page (the link back to the first page, in the recap), in the language of the page's template.
const CHANGE: Record<TemplateLanguage, string> = { fr: 'Changer', en: 'Change', es: 'Cambiar', de: 'Ändern', it: 'Cambia', pt: 'Alterar', nl: 'Wijzigen' };
export const changeWordFor = (language: string | null | undefined): string => CHANGE[language && isValidTemplateLanguage(language) ? language : 'fr'];

/**
 * The tag that adds the script, at the END of the page (a classic script, not deferred: it runs as soon as the form above it exists).
 * The version in the address makes the file cacheable for good; `backUrl` is the first page, for the "change" link of the recap.
 */
export function journeyScriptTag(opts: { apiUrl: string; version: string; role: JourneyRole; backUrl?: string; language?: string | null }): string {
  const base = opts.apiUrl.replace(/\/$/, '');
  const attrs = [`data-role="${opts.role}"`, `data-change="${escapeHtml(changeWordFor(opts.language))}"`, ...(opts.backUrl ? [`data-back-url="${escapeHtml(opts.backUrl)}"`] : [])].join(' ');
  return `<script src="${escapeHtml(`${base}/p/_assets/landing-journey.js?v=${opts.version}`)}" ${attrs}></script>`;
}
