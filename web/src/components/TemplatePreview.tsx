"use client";

import { Laptop, Smartphone } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

// A template built for a real desktop viewport (some imported designs use a ~1450px-wide outer
// container with large empty spacer columns to center a narrower form — see the Dropbox import)
// renders wrong if the iframe is only ever as wide as whatever the modal happens to be: on a
// viewport a few hundred pixels wide, its proportional (%) columns squeeze the actual content into
// an unreadably narrow strip — not a CSS bug, just never reaching the width the design assumes.
// Rendered at this fixed width and scaled down to fit (same technique as TemplateThumbnail.tsx),
// "Aperçu bureau" always shows the layout the way a real desktop browser tab would.
const DESKTOP_DESIGN_WIDTH = 1280;
const VISIBLE_HEIGHT = 480;

/**
 * Renders arbitrary template HTML inside a sandboxed iframe: `sandbox="allow-same-origin"` only —
 * no `allow-scripts`, so even if something slipped past server-side sanitization it cannot execute,
 * and no `allow-top-navigation`, so a stray link can't escape the preview into the Humely app.
 */
export function TemplatePreview({ html, subject }: { html: string; subject?: string }) {
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const containerRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setScale(Math.min(1, width / DESKTOP_DESIGN_WIDTH));
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        {subject !== undefined ? (
          <div className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Sujet</span>
            <p className="truncate font-medium text-slate-800 dark:text-slate-200">{subject || '(sans objet)'}</p>
          </div>
        ) : <span />}
        <div className="ml-3 flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
          <button type="button" onClick={() => setDevice('desktop')} title="Aperçu bureau" className={`rounded-md p-1.5 ${device === 'desktop' ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500'}`}><Laptop size={14} /></button>
          <button type="button" onClick={() => setDevice('mobile')} title="Aperçu mobile" className={`rounded-md p-1.5 ${device === 'mobile' ? 'bg-slate-900 text-white' : 'text-slate-400 dark:text-slate-500'}`}><Smartphone size={14} /></button>
        </div>
      </div>
      <div ref={containerRef} className="flex justify-center overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-4">
        {device === 'mobile' ? (
          <iframe
            title="Prévisualisation du template"
            srcDoc={html}
            sandbox="allow-same-origin"
            style={{ width: 375, height: VISIBLE_HEIGHT }}
            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        ) : (
          <div style={{ width: '100%', height: VISIBLE_HEIGHT, overflow: 'hidden' }}>
            <iframe
              title="Prévisualisation du template"
              srcDoc={html}
              sandbox="allow-same-origin"
              style={{ width: DESKTOP_DESIGN_WIDTH, height: VISIBLE_HEIGHT / scale, transform: `scale(${scale})`, transformOrigin: 'top left' }}
              className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
            />
          </div>
        )}
      </div>
    </div>
  );
}
