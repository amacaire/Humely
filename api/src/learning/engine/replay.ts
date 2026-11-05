// Pure module (Jest-testable): small, deterministic steps of the replay of the e-mail a person received. The compiling (CSS
// inlining) and the sanitising are done by learning/replay-html.ts with the project's own functions, never reimplemented here.

/** The destination of the simulation's own link. It stands for the click-tracking URL, which must never reach a page: it is
 * replaced by an inert marker, then by `#lx-simulated-link` so that the page can find the button the clue is about. */
export const SIMULATED_LINK = 'https://humely-simulated-link.invalid/';
export const SIMULATED_ANCHOR = '#lx-simulated-link';

const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

/** A plain-text e-mail goes out as escaped text with line breaks, exactly as the sender does it (CampaignQueueService). */
export function plainTextToHtml(text: string): string {
  return escape(text).replace(/\n/g, '<br/>');
}

/**
 * Nothing in a replayed message may lead anywhere: the person is learning, not browsing. Every link keeps its text and its look but
 * loses its destination. The simulation's own link becomes a named anchor so that the clue about it can be located; every other
 * link points nowhere. The input is sanitize-html output, where attributes are always double-quoted.
 */
export function neutralizeLinks(html: string): string {
  return html.replace(/(<a\b[^>]*?\shref=)"([^"]*)"/gi, (_match, before: string, href: string) => `${before}"${href.startsWith(SIMULATED_LINK) ? SIMULATED_ANCHOR : '#'}"`);
}

/**
 * Where the link itself is printed as text (a plain-text e-mail, or a link whose text is its own address), the person saw the real
 * click-tracking URL. It is shown in the same shape, without its personal part: the address of the API, then the path, then an ellipsis.
 * Run after `neutralizeLinks`, which has already dealt with every link destination.
 */
export function maskSimulatedLinkText(html: string, display: string): string {
  return html.split(SIMULATED_LINK).join(display).replace(/https:\/\/humely-simulated-link\.invalid/g, display);
}

/** A message can ask the browser to leave: a refresh or any other `http-equiv` instruction has no place in a replay. */
export function removeHttpEquiv(html: string): string {
  return html.replace(/<meta\b[^>]*\bhttp-equiv\b[^>]*>/gi, '');
}

/** The text a viewer sees, for deciding whether a replay has anything to show. */
export function visibleText(html: string): string {
  return html.replace(/<(script|style|head|title)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
