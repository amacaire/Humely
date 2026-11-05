"use client";

import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { thumbnailFocus, type Box, type Focus } from '../lib/thumbnail-focus';

// The "design" resolution the iframe is rendered at internally, then scaled down by CSS transform
// to fit whatever width the card actually gets at the current breakpoint — this is what makes the
// thumbnail an accurate small version of the real layout rather than a squished/reflowed one.
const DESIGN_WIDTH = 1000;
const DESIGN_HEIGHT = 700;

export type ThumbnailSource = { id: string; contentType: 'PLAINTEXT' | 'HTML'; body: string; subject?: string; templateKind?: 'EMAIL' | 'LANDING_PAGE' };

/**
 * A live, non-interactive miniature of a template's actual rendered output — not a stored image
 * (this product has no object storage, and no headless browser is available server-side to
 * generate one). Reuses `POST /templates/preview` (`PreviewController`), the exact same
 * sanitize+render pipeline the full-size preview modal already uses, so the thumbnail can never
 * drift from what the template really looks like. `sandbox="allow-same-origin"` only, no
 * `allow-scripts` — matches `TemplatePreview.tsx`'s security posture.
 */
/** The rectangles of what is actually visible in the rendered document: text, images, form fields. */
function contentBoxes(doc: Document): Box[] {
  const boxes: Box[] = [];
  const keep = (r: DOMRect) => { if (r.width > 0 && r.height > 0) boxes.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom }); };
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let node = walker.nextNode(); node && boxes.length < 400; node = walker.nextNode()) {
    if (!node.textContent?.trim()) continue;
    range.selectNodeContents(node);
    keep(range.getBoundingClientRect());
  }
  doc.body.querySelectorAll('img, svg, video, canvas, input, button, select, textarea, hr').forEach((el) => keep(el.getBoundingClientRect()));
  return boxes;
}

export function TemplateThumbnail({ template, className = '', remotePath }: { template: ThumbnailSource; className?: string; /** When set, the rendered HTML comes from this API path (`{ html }`) instead of `POST /templates/preview` (e.g. the template library). */ remotePath?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [empty, setEmpty] = useState(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setScale(width / DESIGN_WIDTH);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { data, isLoading } = useQuery({
    queryKey: ['template-preview', remotePath ?? template.id],
    queryFn: () =>
      remotePath
        ? apiFetch<{ html: string }>(remotePath)
        : apiFetch<{ html: string }>('/templates/preview', {
            // A remotePath is always given for a real, stored page/email template (see callers) —
            // this POST branch is only ever reached for scenario content, which is EMAIL.
            method: 'POST',
            body: JSON.stringify({ contentType: template.contentType, body: template.body, subject: template.subject, templateKind: template.templateKind ?? 'EMAIL' }),
          }),
    staleTime: 5 * 60 * 1000,
  });

  const ready = !isLoading && data && scale > 0;

  // Once rendered (sandboxed, no scripts — but same origin, so it can be measured): an empty template says so, and one
  // whose content fills only a corner is framed on that content instead of showing an almost blank miniature.
  function onRendered(event: React.SyntheticEvent<HTMLIFrameElement>) {
    try {
      const doc = event.currentTarget.contentDocument;
      if (!doc?.body) return;
      const boxes = contentBoxes(doc);
      setEmpty(boxes.length === 0);
      setFocus(thumbnailFocus(boxes, DESIGN_WIDTH, DESIGN_HEIGHT));
    } catch {
      // Not measurable: the render is shown as is.
    }
  }

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-slate-50 dark:bg-slate-800 ${className}`}
      style={{ aspectRatio: `${DESIGN_WIDTH} / ${DESIGN_HEIGHT}` }}
    >
      {!ready && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-6 w-6 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
      )}
      {ready && (
        <iframe
          title="Aperçu du modèle"
          srcDoc={data.html}
          onLoad={onRendered}
          sandbox="allow-same-origin"
          tabIndex={-1}
          aria-hidden="true"
          style={{
            width: DESIGN_WIDTH,
            height: DESIGN_HEIGHT,
            transform: focus ? `scale(${scale}) translate(${focus.x}px, ${focus.y}px) scale(${focus.zoom})` : `scale(${scale})`,
            transformOrigin: 'top left',
            pointerEvents: 'none',
            border: 0,
          }}
        />
      )}
      {ready && empty && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50 dark:bg-slate-800">
          <span className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-[11px] font-medium text-slate-500 dark:border-slate-600 dark:text-slate-400">Aucun contenu</span>
        </div>
      )}
    </div>
  );
}
