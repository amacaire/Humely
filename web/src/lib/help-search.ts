// Pure module (Vitest-testable): the help centre's search — a few dozen articles, searched in the browser.

export type SearchableArticle = { id: string; title: string; summary: string | null; body: string };
export type SearchHit<T> = { article: T; score: number; excerpt: string | null };

/** Lower case, no accents, apostrophes as spaces — character for character, so a position in it is a position in `text`. */
function fold(text: string): string {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[’']/g, ' ');
}

/** Lower case, no accents, single spaces: "Créer" and "creer", "Rôles" and "roles" are the same word. */
export function normalize(text: string): string {
  return fold(text).replace(/\s+/g, ' ').trim();
}

/** The readable text of an article body (HTML): tags removed — a block ends a word, an inline tag (<a>, <code>, <strong>) does
 * not, or "<a>ici</a>." would read "ici ." — and the entities a reader would see restored. */
export function plainText(html: string): string {
  return html.replace(/<\/?(?:p|li|ul|ol|h[1-6]|br|hr|blockquote|pre|div|table|tr|td|th)\b[^>]*>/gi, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
}

/**
 * A ~160-character passage of `text` around the first occurrence of `needle` (already normalised), cut on word boundaries and
 * quoted as written — apostrophes, accents and case included (`fold` keeps positions, so they carry over).
 */
function excerptAround(text: string, needle: string): string | null {
  const original = text.replace(/\s+/g, ' ').trim();
  const plain = fold(original);
  if (plain.length !== original.length) return null;
  const at = plain.indexOf(needle);
  if (at === -1) return null;
  let start = Math.max(0, at - 60);
  let end = Math.min(original.length, at + needle.length + 100);
  if (start > 0) { const space = original.indexOf(' ', start); start = space !== -1 && space < at ? space + 1 : start; }
  if (end < original.length) { const space = original.lastIndexOf(' ', end); end = space > at + needle.length ? space : end; }
  return `${start > 0 ? '…' : ''}${original.slice(start, end).trim()}${end < original.length ? '…' : ''}`;
}

/**
 * `text` split into the parts to show as-is and the parts that match a word of `query` (accents and case ignored), for a
 * highlight in the results — plain strings, never HTML. Nothing is highlighted when positions cannot be mapped safely.
 */
export function highlightSegments(text: string, query: string): Array<{ text: string; match: boolean }> {
  const words = normalize(query).split(' ').filter((w) => w.length > 1);
  const plain = fold(text);
  if (words.length === 0 || plain.length !== text.length) return [{ text, match: false }];
  const marked = new Array<boolean>(text.length).fill(false);
  for (const w of words) for (let i = plain.indexOf(w); i !== -1; i = plain.indexOf(w, i + w.length)) marked.fill(true, i, i + w.length);
  const segments: Array<{ text: string; match: boolean }> = [];
  for (let i = 0; i < text.length; i += 1) {
    const last = segments[segments.length - 1];
    if (last && last.match === marked[i]) last.text += text[i];
    else segments.push({ text: text[i], match: marked[i] });
  }
  return segments;
}

/**
 * Every word of the query must appear (title, summary or body, accents and case ignored). Ranked: a word in the title counts
 * most, then the summary, then the body — and the exact phrase of a several-word query outweighs scattered words (« mesure en
 * cours » must find the article that says it, not one where "en" hides in "comment"). The excerpt shows where the phrase (or
 * else the first word) was found in the body, when it is not in the title or the summary already.
 */
export function searchArticles<T extends SearchableArticle>(articles: T[], query: string): SearchHit<T>[] {
  const words = normalize(query).split(' ').filter((w) => w.length > 0);
  if (words.length === 0) return [];
  const hits: SearchHit<T>[] = [];
  for (const article of articles) {
    const title = normalize(article.title);
    const summary = normalize(article.summary ?? '');
    const bodyText = plainText(article.body);
    const body = normalize(bodyText);
    let score = 0;
    let all = true;
    for (const w of words) {
      const s = (title.includes(w) ? 6 : 0) + (summary.includes(w) ? 3 : 0) + (body.includes(w) ? 1 : 0);
      if (s === 0) { all = false; break; }
      score += s;
    }
    if (!all) continue;
    const phrase = words.length > 1 ? words.join(' ') : null;
    if (phrase) score += (title.includes(phrase) ? 24 : 0) + (summary.includes(phrase) ? 12 : 0) + (body.includes(phrase) ? 8 : 0);
    const inHeader = phrase ? title.includes(phrase) || summary.includes(phrase) : words.some((w) => title.includes(w) || summary.includes(w));
    const excerpt = inHeader ? null : (phrase && body.includes(phrase) ? excerptAround(bodyText, phrase) : excerptAround(bodyText, words[0]));
    hits.push({ article, score, excerpt });
  }
  return hits.sort((a, b) => b.score - a.score || a.article.title.localeCompare(b.article.title, 'fr'));
}

/** Section anchors for an article body: each <h2> gets an id (from its text), and the list feeds the "Sommaire". */
export function withHeadingAnchors(html: string): { html: string; headings: Array<{ id: string; text: string }> } {
  const headings: Array<{ id: string; text: string }> = [];
  const used = new Set<string>();
  const out = html.replace(/<h2(\s[^>]*)?>([\s\S]*?)<\/h2>/g, (_match, _attrs: string | undefined, inner: string) => {
    const text = plainText(inner);
    let id = normalize(text).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
    for (let n = 2; used.has(id); n += 1) id = `${id.replace(/-\d+$/, '')}-${n}`;
    used.add(id);
    headings.push({ id, text });
    return `<h2 id="${id}">${inner}</h2>`;
  });
  return { html: out, headings };
}
