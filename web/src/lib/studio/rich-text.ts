// Pure text edits behind the rich-text field's toolbar. The text keeps the closed markup of api/src/common/template-compiler/inline-markup.ts:
// `**bold**`, `*italic*`, `[label](https://…)`, and `{{variable}}`. Every edit returns the new value and where the selection should land.

export type Edit = { value: string; start: number; end: number };

/** Bold/italic: wraps the selection, unwraps it when it is already wrapped, and with no selection leaves the caret between two markers. */
export function toggleWrap(value: string, start: number, end: number, marker: '**' | '*'): Edit {
  const m = marker.length;
  const before = value.slice(0, start);
  const selected = value.slice(start, end);
  const after = value.slice(end);
  if (before.endsWith(marker) && after.startsWith(marker) && selected) {
    // `*x*` must not be read as un-bolding `**x**`: only unwrap when the markers are not part of a longer run.
    const longer = marker === '*' && (before.endsWith('**') || after.startsWith('**'));
    if (!longer) return { value: before.slice(0, -m) + selected + after.slice(m), start: start - m, end: end - m };
  }
  if (selected.startsWith(marker) && selected.endsWith(marker) && selected.length > m * 2 && !(marker === '*' && selected.startsWith('**'))) {
    return { value: before + selected.slice(m, -m) + after, start, end: end - m * 2 };
  }
  return { value: `${before}${marker}${selected}${marker}${after}`, start: start + m, end: end + m };
}

/** Turns the selection (or `fallbackLabel`) into `[label](url)`. Brackets and newlines are removed from the label: the markup cannot nest them. */
export function insertLink(value: string, start: number, end: number, url: string, fallbackLabel = 'lien'): Edit {
  const label = (value.slice(start, end) || fallbackLabel).replace(/[[\]\n]/g, ' ').trim() || fallbackLabel;
  const markup = `[${label}](${url.trim()})`;
  return { value: value.slice(0, start) + markup + value.slice(end), start: start + 1, end: start + 1 + label.length };
}

/** Inserts `{{key}}` at the caret, replacing the selection. */
export function insertVariable(value: string, start: number, end: number, key: string): Edit {
  const token = `{{${key}}}`;
  const caret = start + token.length;
  return { value: value.slice(0, start) + token + value.slice(end), start: caret, end: caret };
}
