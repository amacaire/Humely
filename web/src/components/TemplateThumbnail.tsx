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

export function TemplateThumbnail({ template, className = '', remotePath, designWidth = DESIGN_WIDTH, reflowPlain = false, lazy = false, html }: { template: ThumbnailSource; className?: string; /** Fetch the miniature only once it is about to be seen: a grid of many templates would otherwise ask the server for all of them at once (and hit its rate limit). */ lazy?: boolean; /** A short e-mail of plain text (no image, no table) is laid out again at half the width, as on a phone: its few lines then fill the frame at a readable size instead of sitting small in a corner. */ reflowPlain?: boolean; /** The width the document is laid out at before being scaled down: 1000 for a page, about 640 for an e-mail (their real width — a plain e-mail shown at 1000 would be a few unreadable lines in a corner). */ designWidth?: number; /** When set, the rendered HTML comes from this API path (`{ html }`) instead of `POST /templates/preview` (e.g. the template library). */ remotePath?: string; /** The rendered HTML itself, already at hand (the public guided tour, which has no API session): nothing is fetched. */ html?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [near, setNear] = useState(!lazy);
  const [containerWidth, setContainerWidth] = useState(0);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [empty, setEmpty] = useState(false);
  // The width the document is laid out at (the design width, or narrower once a plain e-mail was reflowed).
  const [layoutWidth, setLayoutWidth] = useState(designWidth);
  const designHeight = Math.round((layoutWidth * DESIGN_HEIGHT) / DESIGN_WIDTH);
  const scale = containerWidth / layoutWidth;

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setContainerWidth(width);
    });
    observer.observe(el);
    // Lazy: start loading when the frame comes within a screen of the viewport.
    const visibility = lazy && typeof IntersectionObserver !== 'undefined'
      ? new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); visibility?.disconnect(); } }, { rootMargin: '600px 0px' })
      : null;
    visibility?.observe(el);
    return () => { observer.disconnect(); visibility?.disconnect(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const query = useQuery({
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
    enabled: near && html === undefined,
    // A miniature that cannot be loaded says so after two more tries (a second, then two), not after the default three (a grid of placeholders should not wait seven seconds to admit it).
    retry: 2,
  });
  const data = html !== undefined ? { html } : query.data;
  const isLoading = html !== undefined ? false : query.isLoading;
  const isError = html !== undefined ? false : query.isError;

  const ready = !isLoading && data && containerWidth > 0;

  // Once rendered (sandboxed, no scripts — but same origin, so it can be measured): an empty template says so, and one
  // whose content fills only a corner is framed on that content instead of showing an almost blank miniature.
  function measure(frame: HTMLIFrameElement) {
    try {
      const doc = frame.contentDocument;
      if (!doc?.body) return;
      const boxes = contentBoxes(doc);
      const height = Math.round((layoutWidth * DESIGN_HEIGHT) / DESIGN_WIDTH);
      if (reflowPlain && layoutWidth === designWidth && boxes.length > 0 && !doc.body.querySelector('img, svg, table') && Math.max(...boxes.map((box) => box.bottom)) < height * 0.45) {
        setLayoutWidth(Math.round(designWidth * 0.5));
        return;
      }
      setEmpty(boxes.length === 0);
      setFocus(thumbnailFocus(boxes, layoutWidth, height));
    } catch {
      // Not measurable: the render is shown as is.
    }
  }
  const onRendered = (event: React.SyntheticEvent<HTMLIFrameElement>) => measure(event.currentTarget);
  // After a reflow the same document is measured again at its new width (the frame does not reload, so no load event comes).
  useEffect(() => {
    if (layoutWidth === designWidth || !frameRef.current) return;
    const id = requestAnimationFrame(() => { if (frameRef.current) measure(frameRef.current); });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layoutWidth]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full overflow-hidden bg-slate-50 dark:bg-slate-800 ${className}`}
      style={{ aspectRatio: `${DESIGN_WIDTH} / ${DESIGN_HEIGHT}` }}
    >
      {!ready && !isError && (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="h-6 w-6 animate-pulse rounded-full bg-slate-200 dark:bg-slate-700" />
        </div>
      )}
      {ready && (
        <iframe
          ref={frameRef}
          title="Aperçu du modèle"
          srcDoc={data.html}
          onLoad={onRendered}
          sandbox="allow-same-origin"
          tabIndex={-1}
          aria-hidden="true"
          style={{
            width: layoutWidth,
            height: designHeight,
            transform: focus ? `scale(${scale}) translate(${focus.x}px, ${focus.y}px) scale(${focus.zoom})` : `scale(${scale})`,
            transformOrigin: 'top left',
            pointerEvents: 'none',
            border: 0,
          }}
        />
      )}
      {isError && (
        <div role="status" className="absolute inset-0 flex items-center justify-center bg-slate-50 dark:bg-slate-800">
          <span className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-medium text-slate-500 dark:border-slate-600 dark:text-slate-400">Aperçu indisponible</span>
        </div>
      )}
      {ready && empty && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50 dark:bg-slate-800">
          <span className="rounded-full border border-dashed border-slate-300 px-3 py-1 text-xs font-medium text-slate-500 dark:border-slate-600 dark:text-slate-400">Aucun contenu</span>
        </div>
      )}
    </div>
  );
}
