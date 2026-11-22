"use client";

import { Laptop, Smartphone, Tablet } from 'lucide-react';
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
type PreviewDevice = 'desktop' | 'tablet' | 'mobile';
const DEVICE_WIDTH: Record<PreviewDevice, number> = { desktop: DESKTOP_DESIGN_WIDTH, tablet: 820, mobile: 375 };
// A landing page is a window onto a screen, not a flowing document: shown in a viewport of the device's own proportions, so its background, its centred card and its
// proportions read as they will in a browser (the page scrolls inside if it is taller).
const DEVICE_VIEWPORT: Record<PreviewDevice, number> = { desktop: 800, tablet: 1024, mobile: 720 };
const DEVICE_LABEL: Record<PreviewDevice, string> = { desktop: 'Aperçu bureau', tablet: 'Aperçu tablette', mobile: 'Aperçu mobile' };
const DEVICE_NAME: Record<PreviewDevice, string> = { desktop: 'Ordinateur', tablet: 'Tablette', mobile: 'Mobile' };

export function TemplatePreview({ html, subject, defaultDevice = 'desktop', devices = ['desktop', 'mobile'], viewport = false, desktopWidth = DESKTOP_DESIGN_WIDTH }: { html: string; subject?: string; /** Which device is shown first: on a phone the desktop layout would be scaled to an unreadable width, so the caller can start on the mobile one. */ defaultDevice?: PreviewDevice; /** The devices the switch offers (e-mails: computer and phone; landing pages: also the tablet). */ devices?: PreviewDevice[]; /** Show the page in a screen-shaped viewport instead of as tall as its content (landing pages). */ viewport?: boolean; /** The width the "computer" view is laid out at: 1280 for a web page, about 760 for an e-mail (its reading pane — a 600 px message in a 1280 px frame would be read at under half its size). */ desktopWidth?: number }) {
  const [device, setDevice] = useState<PreviewDevice>(defaultDevice);
  const [boxWidth, setBoxWidth] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);
  // The rendered height of the message, in its own pixels (measured once the frame has loaded; null until then).
  const [contentHeight, setContentHeight] = useState<number | null>(null);

  // Measured with the frame collapsed to 0 px for an instant (no paint in between): a frame that is already taller than the message would report its own height.
  const measure = (frame: HTMLIFrameElement) => {
    const doc = frame.contentDocument;
    if (!doc) return;
    const before = frame.style.height;
    frame.style.height = '0px';
    const height = Math.max(doc.documentElement.scrollHeight, doc.body?.scrollHeight ?? 0);
    frame.style.height = before;
    setContentHeight(Math.max(height, 120));
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width;
      if (width) setBoxWidth(width);
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const designWidth = device === 'desktop' ? desktopWidth : DEVICE_WIDTH[device];
  // Reduced only when the box is narrower than the device: never scrolled sideways.
  const scale = Math.min(1, (boxWidth || designWidth) / designWidth);
  const frameHeight = viewport ? DEVICE_VIEWPORT[device] : contentHeight ?? VISIBLE_HEIGHT / (device === 'desktop' ? scale : 1);
  const icons = { desktop: Laptop, tablet: Tablet, mobile: Smartphone } as const;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        {subject !== undefined ? (
          <div className="min-w-0 flex-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-sm">
            <span className="text-xs font-semibold uppercase tracking-wide text-slate-400 dark:text-slate-500">Sujet</span>
            <p className="truncate font-medium text-slate-800 dark:text-slate-200">{subject || '(sans objet)'}</p>
          </div>
        ) : <span />}
        <div role="radiogroup" aria-label="Appareil d’aperçu" className="ml-3 flex gap-1 rounded-lg border border-slate-200 dark:border-slate-800 p-1">
          {devices.map((d) => {
            const Icon = icons[d];
            return <button key={d} type="button" role="radio" aria-checked={device === d} aria-label={DEVICE_NAME[d]} onClick={() => setDevice(d)} title={DEVICE_LABEL[d]} className={`flex min-h-9 items-center gap-1.5 rounded-md p-1.5 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 sm:px-2.5 ${device === d ? 'bg-slate-900 text-white' : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'}`}><Icon size={14} aria-hidden /><span aria-hidden className="hidden sm:inline">{DEVICE_NAME[d]}</span></button>;
          })}
        </div>
      </div>
      <div ref={containerRef} className="flex justify-center overflow-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800 p-4">
        {/* The frame is laid out at the device's real width and reduced by a transform, so its media queries are the device's own; the wrapper is exactly as large as the reduced frame. */}
        <div className="shrink-0" style={{ width: device === 'desktop' ? '100%' : designWidth * scale, height: frameHeight * scale, overflow: 'hidden' }}>
          <iframe
            key={device}
            title="Prévisualisation du template"
            srcDoc={html}
            sandbox="allow-same-origin"
            onLoad={(event) => { if (!viewport) measure(event.currentTarget); }}
            style={{ width: designWidth, height: frameHeight, transform: `scale(${scale})`, transformOrigin: 'top left' }}
            className="block rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
          />
        </div>
      </div>
    </div>
  );
}
