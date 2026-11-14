"use client";

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { TemplateBlockDocument } from '../../lib/template-blocks';

export type MessagePreview = {
  subject: string; preheader: string; html: string; text: string;
  sender: { name: string | null; email: string | null } | null;
  plainText: { current: string; generated: string; hash: string; state: 'auto' | 'manual' | 'stale' };
};

/**
 * The e-mail as it would be delivered, from the server (real renderer, sanitiser, CSS inliner, document wrapper, text part), with
 * fictitious data. Debounced harder than the canvas: it feeds the preview, the text version and the checks, none of which need to follow
 * every keystroke. Only the last answer is kept, and a failure keeps the previous good one.
 */
export function useMessagePreview(doc: TemplateBlockDocument, subject: string, language: string, enabled: boolean) {
  const [state, setState] = useState<{ data: MessagePreview | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: false });
  const seq = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    const mine = ++seq.current;
    const timer = setTimeout(() => {
      setState((s) => (s.loading ? s : { ...s, loading: true }));
      apiFetch<MessagePreview>('/email-templates/preview-message', { method: 'POST', body: JSON.stringify({ blocks: doc, subject, language }) })
        .then((data) => { if (mine === seq.current) setState({ data, error: null, loading: false }); })
        .catch((cause) => { if (mine === seq.current) setState((s) => ({ ...s, loading: false, error: cause instanceof Error ? cause.message : 'Aperçu indisponible' })); });
    }, 700);
    return () => clearTimeout(timer);
  }, [doc, subject, language, enabled]);

  return state;
}
