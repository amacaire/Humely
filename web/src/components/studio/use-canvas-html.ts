"use client";

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { TemplateBlockDocument } from '../../lib/template-blocks';

/**
 * The server's own render of the document (the real renderer, the real sanitiser, the real CSS and media queries) — never a
 * second implementation in the browser that could drift from what a recipient gets. Debounced so a burst of edits is one
 * request, and only the LAST answer is used. A document the server refuses (an invalid link, say) leaves the last good render
 * on screen and reports why, instead of blanking the canvas mid-edit.
 */
export function useCanvasHtml(doc: TemplateBlockDocument, kind: 'page' | 'email') {
  const [state, setState] = useState<{ html: string | null; error: string | null; loading: boolean }>({ html: null, error: null, loading: true });
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      setState((s) => (s.loading ? s : { ...s, loading: true }));
      apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: doc, templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) })
        .then((r) => { if (mine === seq.current) setState({ html: r.html, error: null, loading: false }); })
        .catch((cause) => { if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: cause instanceof Error ? cause.message : 'Aperçu indisponible' })); });
    }, 140);
    return () => clearTimeout(timer);
  }, [doc, kind]);

  return state;
}
