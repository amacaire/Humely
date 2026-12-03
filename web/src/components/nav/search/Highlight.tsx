import { Fragment } from 'react';
import { highlightRanges } from '../../../lib/palette-match';

/** A title with the letters that answer the query slightly heavier and darker (never another colour): the rest keeps its own weight. */
export function Highlight({ text, query }: { text: string; query: string }) {
  const ranges = highlightRanges(text, query);
  if (ranges.length === 0) return <>{text}</>;
  const parts: Array<{ text: string; hit: boolean }> = [];
  let at = 0;
  for (const [start, end] of ranges) {
    if (start > at) parts.push({ text: text.slice(at, start), hit: false });
    parts.push({ text: text.slice(start, end), hit: true });
    at = end;
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false });
  return <>{parts.map((p, i) => (p.hit ? <span key={i} className="font-semibold text-slate-950 dark:text-white">{p.text}</span> : <Fragment key={i}>{p.text}</Fragment>))}</>;
}
