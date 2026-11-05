// Pure module (Vitest-testable): where a clue sits in the real message. The server knows the clue as a phrase of the message's text;
// the browser knows the message as a list of text nodes. This finds the phrase across them, ignoring case and any run of spaces.

export type TextPosition = { node: number; offset: number };
export type TextSpan = { start: TextPosition; end: TextPosition };

type Unit = { node: number; offset: number; ch: string };

const isSpace = (ch: string) => /\s/.test(ch);

/** The characters of all the nodes in order, with every run of spaces collapsed into one. `gap`: a node boundary counts as a space. */
function units(texts: string[], gap: boolean): Unit[] {
  const out: Unit[] = [];
  texts.forEach((text, node) => {
    if (gap && out.length > 0 && out[out.length - 1].ch !== ' ') out.push({ node, offset: 0, ch: ' ' });
    for (let offset = 0; offset < text.length; offset += 1) {
      const ch = isSpace(text[offset]) ? ' ' : text[offset].toLowerCase();
      if (ch === ' ' && out.length > 0 && out[out.length - 1].ch === ' ') continue;
      out.push({ node, offset, ch });
    }
  });
  return out;
}

const normalise = (value: string) => value.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * First occurrence of `needle` in the text of the nodes, or null. A phrase cut by an inline tag (`con<b>firmer</b>`) is found as is;
 * one that crosses a block or a table cell (`Montant` | `18 500 €`) is found by treating the boundary as a space.
 */
export function locateInTexts(texts: string[], needle: string): TextSpan | null {
  const wanted = normalise(needle);
  if (!wanted) return null;
  for (const gap of [false, true]) {
    const list = units(texts, gap);
    const index = list.map((u) => u.ch).join('').indexOf(wanted);
    if (index === -1) continue;
    let first = list[index];
    let last = list[index + wanted.length - 1];
    // A boundary space carries no real character: start and end on real text.
    let a = index;
    while (a < index + wanted.length && list[a].ch === ' ' && list[a].offset === 0 && texts[list[a].node][0] !== ' ' && gap) a += 1;
    first = list[Math.min(a, index + wanted.length - 1)];
    let b = index + wanted.length - 1;
    while (b > a && list[b].ch === ' ' && list[b].offset === 0 && gap && texts[list[b].node][0] !== ' ') b -= 1;
    last = list[b];
    return { start: { node: first.node, offset: first.offset }, end: { node: last.node, offset: last.offset + 1 } };
  }
  return null;
}
