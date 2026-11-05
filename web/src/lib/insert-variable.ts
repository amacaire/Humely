import { useRef } from 'react';

/** Wires a `{{variable}}` picker (TemplateVariablesPanel) to a controlled `<textarea>`: `ref` goes on the
 * textarea, `insert(token)` splices `{{token}}` in at the last known cursor position — reading it from the
 * DOM node rather than React state, since nothing else tracks it. The `requestAnimationFrame` defers the
 * cursor restore until after React has committed the new value to the DOM; doing it synchronously would
 * call `setSelectionRange` against the textarea's still-stale (pre-update) value. */
export function useVariableInsertion(value: string, setValue: (next: string) => void) {
  const ref = useRef<HTMLTextAreaElement>(null);

  const insert = (token: string) => {
    const snippet = `{{${token}}}`;
    const el = ref.current;
    if (!el) { setValue(value + snippet); return; }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    setValue(value.slice(0, start) + snippet + value.slice(end));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start + snippet.length, start + snippet.length); });
  };

  return { ref, insert };
}
