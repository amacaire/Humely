import type { Segment } from './types';

// Private-use markers carried through the tag-stripping step (never present in real text).
const OPEN = String.fromCharCode(1);
const CLOSE = String.fromCharCode(2);

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ', '&rsquo;': '’', '&lsquo;': '‘', '&laquo;': '«', '&raquo;': '»' };

function decode(text: string): string {
  return text.replace(/&(amp|lt|gt|quot|apos|nbsp|rsquo|lsquo|laquo|raquo|#39);/g, (m) => ENTITIES[m] ?? m).replace(/&#(\d{2,5});/g, (_, n: string) => String.fromCodePoint(Number(n)));
}

const stripTags = (html: string) => html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]*>/g, '');

/** Keeps printable text plus the two markers; drops every other control character. */
function printable(text: string): string {
  let out = '';
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (ch === OPEN || ch === CLOSE || ch === '\n' || (code >= 32 && code !== 127)) out += ch;
  }
  return out;
}

export interface ParsedBody {
  paragraphs: Segment[][];
  /** Whole body as plain text (links rendered as their text) — what the analyzer reads. */
  text: string;
  hasLink: boolean;
  personalized: boolean;
}

export interface BodyVariables {
  firstName?: string | null;
  lastName?: string | null;
  companyName?: string | null;
  campaignName?: string | null;
  campaignDate?: string | null;
  linkPlaceholder: string;
}

/**
 * Turns scenario HTML into plain-text paragraphs + link markers. The output only ever contains
 * text: React renders it as text nodes, so nothing from a (possibly customised) template can execute.
 */
export function parseBody(html: string | null | undefined, vars: BodyVariables): ParsedBody {
  const source = html ?? '';
  const personalized = /\{\{\s*(first_name|last_name)\s*\}\}/i.test(source);
  // Hidden text (e-mail preheaders, tracking pixels) is never part of what the person read.
  let work = source
    .replace(/<(div|span|p)\b[^>]*display\s*:\s*none[^>]*>[\s\S]*?<\/\1>/gi, '')
    // Table cells: without a space, a row reads "MontantMontant révisé" once the tags are gone.
    .replace(/<\/t[dh]\b[^>]*>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/h[1-6]|\/tr)\b[^>]*>/gi, '\n')
    .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (_, inner: string) => {
      // A <br> (or similar) already became a literal "\n" by the block-tag pass above, and that pass ran on the
      // WHOLE source before this one — so a multi-line button label (e.g. "Vérifier<br>et signer") would otherwise
      // carry an embedded "\n" into the OPEN/CLOSE-wrapped token below. The paragraph splitter further down treats
      // "\n" as a hard paragraph break with no notion of "but this one's inside a link": it would split the token
      // across two lines, each keeping only one of the two markers, leaking the other as a literal control
      // character into the rendered text (a real bug seen on an imported template with a two-line CTA button).
      // Collapsing it to a space keeps the link's OPEN/CLOSE pair on one line, where it belongs.
      const text = decode(stripTags(inner)).replace(/\{\{\s*link\s*\}\}/gi, vars.linkPlaceholder).replace(/\s*\n\s*/g, ' ').trim();
      return `${OPEN}${text || vars.linkPlaceholder}${CLOSE}`;
    })
    .replace(/\{\{\s*link\s*\}\}/gi, `${OPEN}${vars.linkPlaceholder}${CLOSE}`);
  work = decode(stripTags(work));

  const values: Record<string, string> = {
    first_name: vars.firstName ?? '',
    last_name: vars.lastName ?? '',
    company_name: vars.companyName ?? '',
    campaign_name: vars.campaignName ?? '',
    campaign_date: vars.campaignDate ?? '',
    email: '',
  };
  work = work.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_, key: string) => values[key.toLowerCase()] ?? '');
  work = printable(work);

  const paragraphs: Segment[][] = [];
  let hasLink = false;
  const pattern = new RegExp(`${OPEN}([^${CLOSE}]*)${CLOSE}`, 'g');
  for (const line of work.split('\n')) {
    const trimmed = line.replace(/[ \t]+/g, ' ').trim();
    if (!trimmed) continue;
    const segments: Segment[] = [];
    let last = 0;
    let match: RegExpExecArray | null;
    pattern.lastIndex = 0;
    while ((match = pattern.exec(trimmed))) {
      if (match.index > last) segments.push({ kind: 'text', text: trimmed.slice(last, match.index) });
      segments.push({ kind: 'link', text: match[1].trim() || vars.linkPlaceholder });
      hasLink = true;
      last = match.index + match[0].length;
    }
    if (last < trimmed.length) segments.push({ kind: 'text', text: trimmed.slice(last) });
    const compact = segments.filter((s) => s.text.length > 0);
    if (compact.length) paragraphs.push(compact);
  }
  const text = paragraphs.map((p) => p.map((s) => s.text).join('')).join('\n');
  return { paragraphs, text, hasLink, personalized };
}

/** Wraps the first occurrence of each flagged phrase in a `mark` segment (the hotspot anchor). Returns the
 * set of flag ids that were successfully anchored — a flag whose phrase is not really in the body is never anchored. */
export function applyMarks(paragraphs: Segment[][], marks: Array<{ flagId: string; text: string }>): { paragraphs: Segment[][]; anchored: Set<string> } {
  const anchored = new Set<string>();
  const out = paragraphs.map((p) => p.slice());
  for (const mark of marks) {
    const needle = mark.text.toLowerCase();
    if (!needle) continue;
    outer: for (let p = 0; p < out.length; p += 1) {
      for (let s = 0; s < out[p].length; s += 1) {
        const segment = out[p][s];
        if (segment.kind !== 'text') continue;
        const index = segment.text.toLowerCase().indexOf(needle);
        if (index === -1) continue;
        const replacement: Segment[] = [];
        if (index > 0) replacement.push({ kind: 'text', text: segment.text.slice(0, index) });
        replacement.push({ kind: 'mark', text: segment.text.slice(index, index + mark.text.length), flagId: mark.flagId });
        if (index + mark.text.length < segment.text.length) replacement.push({ kind: 'text', text: segment.text.slice(index + mark.text.length) });
        out[p].splice(s, 1, ...replacement);
        anchored.add(mark.flagId);
        break outer;
      }
    }
  }
  return { paragraphs: out, anchored };
}
