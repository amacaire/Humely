// How the global search matches and ranks pages, and which letters of a result to emphasise. Pure and accent/case-insensitive; the clients are matched by the
// server (/portfolio/quick), never here.

/** Lower case, accents removed, and the punctuation inside words ignored: "e-mails" and "d’e-mails" are found by "email". */
export function fold(text: string): string {
  return analyze(text).folded;
}

/**
 * The folded text; for each of its characters the index of the character of the original it came from (to put emphasis back on the original); and whether
 * it starts a word — the first letter, or one that follows a space or a punctuation mark, the dropped ones included ("e-mails" starts a word in "d’e-mails").
 */
function analyze(text: string): { folded: string; map: number[]; starts: boolean[] } {
  let folded = '';
  const map: number[] = [];
  const starts: boolean[] = [];
  let boundary = true;
  for (let i = 0; i < text.length; i += 1) {
    const piece = text[i].normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
    for (const ch of piece) {
      if (/[’'‘`\-–]/.test(ch)) { boundary = true; continue; }
      folded += ch; map.push(i); starts.push(boundary);
      boundary = !/[a-z0-9]/.test(ch) && !/[^\u0000-\u007f]/.test(ch);
    }
  }
  return { folded, map, starts };
}

/** The words typed: every one of them must be found in a page for it to match. */
export function tokensOf(query: string): string[] {
  return query.trim().split(/\s+/).map(fold).filter(Boolean);
}

/** Whether `token` is found somewhere in the analysed text at the start of a word. */
function startsAWord(hay: ReturnType<typeof analyze>, token: string): boolean {
  for (let from = 0; from <= hay.folded.length - token.length; ) {
    const found = hay.folded.indexOf(token, from);
    if (found < 0) return false;
    if (hay.starts[found]) return true;
    from = found + 1;
  }
  return false;
}

/**
 * Whether a page answers the words typed and how well (lower is better), or null when one of them is nowhere:
 * 0 the title has a word starting with it · 1 inside the title · 2 the area's name starts with it · 3 inside the area · 4 only the page's other keywords.
 */
export function pageScore(tokens: string[], page: { label: string; area?: string; keywords?: string }): number | null {
  if (tokens.length === 0) return 0;
  const label = analyze(page.label), area = analyze(page.area ?? ''), keywords = fold(page.keywords ?? '');
  let total = 0;
  for (const token of tokens) {
    if (startsAWord(label, token)) total += 0;
    else if (label.folded.includes(token)) total += 1;
    else if (startsAWord(area, token)) total += 2;
    else if (area.folded.includes(token)) total += 3;
    else if (keywords.includes(token)) total += 4;
    else return null;
  }
  return total;
}

/** The stretches of `text` (as [start, end) of the ORIGINAL string) where the words typed are found: the first place of each word, a word's start preferred. */
export function highlightRanges(text: string, query: string): Array<[number, number]> {
  const tokens = tokensOf(query);
  if (tokens.length === 0 || !text) return [];
  const { folded, map, starts } = analyze(text);
  const ranges: Array<[number, number]> = [];
  for (const token of tokens) {
    let at = -1;
    for (let from = 0; from <= folded.length - token.length; ) {
      const found = folded.indexOf(token, from);
      if (found < 0) break;
      if (at < 0) at = found;
      if (starts[found]) { at = found; break; }
      from = found + 1;
    }
    if (at >= 0) ranges.push([map[at], map[at + token.length - 1] + 1]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: Array<[number, number]> = [];
  for (const r of ranges) {
    const last = merged[merged.length - 1];
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1]);
    else merged.push([r[0], r[1]]);
  }
  return merged;
}
