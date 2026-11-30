"use client";

import { usePathname } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { startAuraFlow, type FlowHandle } from './aura-flow';

/** One soft light: where it sits (`cx`, `cy`, as a share of the screen), how big, its colour (an « r g b » triplet) and strength, and the four slow tracks it follows. */
type Light = { c: string; a: number; aDark: number; cx: string; cy: string; w: string; x: string; y: string; r: string; s: string; periods: [number, number, number, number]; offsets: [number, number, number, number]; desktopOnly?: boolean };

// Three soft lights only — the brand violet, a cool blue and a deeper indigo; the two membranes carry the white highlights. Fewer, larger layers: less to composite.
const LIGHTS: Light[] = [
  { c: '139 92 246', a: 0.34, aDark: 0.2, cx: '68%', cy: '47%', w: '86vmax', x: '5vw', y: '4vh', r: '16deg', s: '0.09', periods: [43, 57, 71, 89], offsets: [-9, -21, -4, -33] },
  { c: '96 165 250', a: 0.3, aDark: 0.15, cx: '86%', cy: '24%', w: '58vmax', x: '4vw', y: '5vh', r: '22deg', s: '0.1', periods: [61, 47, 83, 53], offsets: [-27, -6, -40, -14] },
  { c: '99 102 241', a: 0.24, aDark: 0.17, cx: '58%', cy: '78%', w: '52vmax', x: '6vw', y: '3vh', r: '14deg', s: '0.08', periods: [53, 67, 59, 97], offsets: [-18, -31, -2, -45] },
];

type Membrane = { c: string; c2: string; cx: string; cy: string; w: string; h?: string; br: string; x: string; y: string; r: string; s: string; periods: [number, number, number, number]; offsets: [number, number, number, number]; desktopOnly?: boolean };

// Two silhouettes, never the same shape twice: radii that differ on every corner, so a slow turn changes how the whole thing reads.
const MEMBRANES: Membrane[] = [
  { c: '139 92 246', c2: '96 165 250', cx: '70%', cy: '49%', w: '74vmin', h: '56vmin', br: '63% 37% 68% 32% / 42% 61% 39% 58%', x: '3vw', y: '3vh', r: '38deg', s: '0.08', periods: [67, 79, 113, 91], offsets: [-14, -33, -52, -7] },
  { c: '99 102 241', c2: '125 211 252', cx: '86%', cy: '33%', w: '30vmin', br: '44% 56% 39% 61% / 58% 41% 59% 42%', x: '4vw', y: '4vh', r: '52deg', s: '0.1', periods: [53, 61, 97, 73], offsets: [-29, -4, -38, -21], desktopOnly: true },
];

/**
 * The backdrop of the account pages — Humely's signature: a river of light. A shader draws silky ribbons that fold slowly across a pale (or deep) field
 * (aura-flow.ts); it lives in the (auth) layout, so it is not rebuilt when you go from /login to /signup: it keeps moving and only eases to the other
 * composition. Where WebGL is missing or lost, the earlier backdrop takes over — a few soft CSS lights that drift (below). The light is softened by a wide blur, so the card is the sharp thing on the page. Decorative only (hidden from
 * assistive technology). It asks little of the machine: a reduced-resolution canvas, a governor that lowers it and then stops if frames are slow, a loop that
 * sleeps in a hidden tab. `localStorage.humely_aura = 'always' | 'still'` forces either way (for support and for tests).
 */
export function AuthBackdrop() {
  const path = usePathname() ?? '';
  const view = path.startsWith('/signup') ? 'signup' : 'login';
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flow = useRef<FlowHandle | null>(null);

  useEffect(() => {
    const el = root.current;
    if (!el) return;
    let forced: string | null = null;
    try { forced = window.localStorage.getItem('humely_aura'); } catch { /* storage unavailable: no override */ }
    const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frugal = Boolean(nav.connection?.saveData) || (nav.deviceMemory !== undefined && nav.deviceMemory <= 2);
    const still = forced === 'still' || (forced !== 'always' && (reduced || frugal));

    let cssGuard: (() => void) | undefined;
    const fallBack = () => { flow.current = null; delete el.dataset.gl; cssGuard = guardCssLights(el, forced); };
    const handle = canvas.current ? startAuraFlow(canvas.current, {
      mode: still ? 'still' : 'animate',
      force: forced === 'always',
      onFail: fallBack,
      onReady: () => { el.dataset.gl = 'on'; },
      onStill: () => { el.dataset.motion = 'off'; },
    }) : null;
    if (handle) { flow.current = handle; handle.setView(path.startsWith('/signup') ? 1 : 0); }
    else fallBack();
    return () => { flow.current?.destroy(); flow.current = null; cssGuard?.(); };
    // Mounted once for the life of the layout; the composition follows the path below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { flow.current?.setView(view === 'signup' ? 1 : 0); }, [view]);

  return (
    <div ref={root} aria-hidden className="aura" data-view={view}>
      <canvas ref={canvas} className="aura-canvas" />
      <div className="aura-field">
        {LIGHTS.map((l, i) => (
          <span
            key={i}
            className="aura-light"
            data-lg={l.desktopOnly ? '' : undefined}
            style={{
              '--c': l.c, '--a-light': l.a, '--a-dark': l.aDark, '--cx': l.cx, '--cy': l.cy, '--w': l.w, '--x': l.x, '--y': l.y, '--r': l.r, '--s': l.s,
              '--px': `${l.periods[0]}s`, '--py': `${l.periods[1]}s`, '--pr': `${l.periods[2]}s`, '--ps': `${l.periods[3]}s`,
              '--ox': `${l.offsets[0]}s`, '--oy': `${l.offsets[1]}s`, '--or': `${l.offsets[2]}s`, '--os': `${l.offsets[3]}s`,
            } as React.CSSProperties}
          />
        ))}
      </div>
      <div className="aura-field">
        {MEMBRANES.map((m, i) => (
          <span
            key={i}
            className="aura-membrane"
            data-lg={m.desktopOnly ? '' : undefined}
            style={{
              '--c': m.c, '--c2': m.c2, '--cx': m.cx, '--cy': m.cy, '--w': m.w, '--h': m.h ?? m.w, '--br': m.br, '--x': m.x, '--y': m.y, '--r': m.r, '--s': m.s,
              '--px': `${m.periods[0]}s`, '--py': `${m.periods[1]}s`, '--pr': `${m.periods[2]}s`, '--ps': `${m.periods[3]}s`,
              '--ox': `${m.offsets[0]}s`, '--oy': `${m.offsets[1]}s`, '--or': `${m.offsets[2]}s`, '--os': `${m.offsets[3]}s`,
            } as React.CSSProperties}
          />
        ))}
      </div>
      <div className="aura-veil" />
      <div className="aura-grain" />
    </div>
  );
}


/** The earlier backdrop's own guard: if the CSS lights cannot keep up, they stop where they are (same rule as before the shader). */
function guardCssLights(el: HTMLElement, forced: string | null): () => void {
  if (forced === 'always') return () => {};
  const nav = navigator as Navigator & { connection?: { saveData?: boolean }; deviceMemory?: number };
  if (forced === 'still' || nav.connection?.saveData || (nav.deviceMemory !== undefined && nav.deviceMemory <= 2)) { el.dataset.motion = 'off'; return () => {}; }
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return () => {}; // the stylesheet already keeps it still
  let raf = 0; let last = 0; let frames = 0; let slow = 0;
  const start = performance.now();
  const tick = (t: number) => {
    const now = performance.now();
    if (now - start > 700) { if (last) { frames += 1; if (t - last > 45) slow += 1; } last = t; }
    if (frames >= 40 || now - start > 5000) { if (frames >= 12 && slow / frames > 0.5) el.dataset.motion = 'off'; return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}
