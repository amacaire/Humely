"use client";

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import { withImagePlaceholders } from '../../lib/studio/placeholders';
import type { TemplateBlockDocument } from '../../lib/template-blocks';

let placeholder: string | null | undefined;
/** A light grey picture with its name on it, drawn once in the browser (a small PNG: the same kind of data URL the server already accepts for an image). */
function imagePlaceholder(): string | null {
  if (placeholder !== undefined) return placeholder;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 600; canvas.height = 300;
    const g = canvas.getContext('2d');
    if (!g) return (placeholder = null);
    g.fillStyle = '#e2e8f0'; g.fillRect(0, 0, 600, 300);
    g.strokeStyle = '#94a3b8'; g.lineWidth = 4; g.setLineDash([14, 10]); g.strokeRect(8, 8, 584, 284);
    g.fillStyle = '#64748b'; g.font = '600 26px Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('Image à choisir', 300, 150);
    return (placeholder = canvas.toDataURL('image/png'));
  } catch { return (placeholder = null); }
}

/**
 * The server's own render of the document (the real renderer, the real sanitiser, the real CSS and media queries) — never a
 * second implementation in the browser that could drift from what a recipient gets. Debounced so a burst of edits is one
 * request, and only the LAST answer is used. A document the server refuses (an invalid link, say) leaves the last good render
 * on screen and reports why, instead of blanking the canvas mid-edit.
 */
const drawn = (doc: TemplateBlockDocument, standIns: boolean) => { const stand = standIns ? imagePlaceholder() : null; return stand ? withImagePlaceholders(doc, stand) : doc; };

/** `standIns`: draw a stand-in for an image block that has no picture yet (while editing); false shows the message exactly as it is delivered. */
export function useCanvasHtml(doc: TemplateBlockDocument, kind: 'page' | 'email', standIns = true) {
  const [state, setState] = useState<{ html: string | null; error: string | null; loading: boolean }>({ html: null, error: null, loading: true });
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      setState((s) => (s.loading ? s : { ...s, loading: true }));
      apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: drawn(doc, standIns), templateKind: kind === 'page' ? 'LANDING_PAGE' : 'EMAIL' }) })
        .then((r) => { if (mine === seq.current) setState({ html: r.html, error: null, loading: false }); })
        .catch((cause) => { if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: cause instanceof Error ? cause.message : 'Aperçu indisponible' })); });
    }, 140);
    return () => clearTimeout(timer);
  }, [doc, kind, standIns]);

  return state;
}
