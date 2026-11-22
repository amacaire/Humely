"use client";

import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../../lib/api';
import type { Preset } from '../../lib/studio/presets';
import { previewDocument } from '../studio/StudioDialogs';

// Rendering a starting point is a request to the server's real renderer; one request per starting point per session is plenty.
const cache = new Map<string, Promise<string>>();
function render(preset: Preset): Promise<string> {
  let cached = cache.get(preset.id);
  if (!cached) {
    cached = apiFetch<{ html: string }>('/templates/preview', { method: 'POST', body: JSON.stringify({ editorMode: 'VISUAL', blocks: preset.build(), templateKind: 'LANDING_PAGE' }) }).then((r) => r.html);
    cached.catch(() => cache.delete(preset.id));
    cache.set(preset.id, cached);
  }
  return cached;
}

const WIDTH = 1000;
const HEIGHT = 640;

/** A real miniature: the starting point rendered by the server at a desktop width, scaled into the card once it is about to be seen. */
export function PresetThumb({ preset }: { preset: Preset }) {
  const box = useRef<HTMLDivElement>(null);
  const [near, setNear] = useState(false);
  const [html, setHtml] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [scale, setScale] = useState(0.3);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const resize = new ResizeObserver(() => setScale(el.clientWidth / WIDTH));
    resize.observe(el);
    setScale(el.clientWidth / WIDTH);
    const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { setNear(true); seen.disconnect(); } }, { rootMargin: '300px' });
    seen.observe(el);
    return () => { resize.disconnect(); seen.disconnect(); };
  }, []);
  useEffect(() => {
    if (!near) return;
    let alive = true;
    render(preset).then((h) => { if (alive) setHtml(h); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [near, preset]);
  return (
    <div ref={box} aria-hidden className="relative w-full overflow-hidden bg-slate-100 dark:bg-slate-800" style={{ aspectRatio: `${WIDTH} / ${HEIGHT}` }}>
      {html ? <iframe tabIndex={-1} title={`Aperçu : ${preset.name}`} sandbox="" srcDoc={previewDocument(html)} className="pointer-events-none absolute left-0 top-0 origin-top-left border-0 bg-white" style={{ width: WIDTH, height: HEIGHT, transform: `scale(${scale})` }} />
        : failed ? <span className="absolute inset-0 flex items-center justify-center text-[11px] text-slate-500">Aperçu indisponible</span>
        : <span className="absolute inset-0 animate-pulse bg-slate-200 motion-reduce:animate-none dark:bg-slate-700" />}
    </div>
  );
}
