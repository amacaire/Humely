/** Splits a headline around the phrase that carries the emphasis: [before, emphasised, after]. A phrase that is not in the text leaves it whole. */
export function splitHeadline(text: string, highlight: string): [string, string, string] {
  const at = highlight ? text.indexOf(highlight) : -1;
  if (at < 0) return [text, '', ''];
  return [text.slice(0, at), highlight, text.slice(at + highlight.length)];
}
