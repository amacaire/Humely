'use client';

import { X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/** Where the coach points: an element of the page, or a rectangle computed by the caller (an element inside a framed e-mail). */
export type Anchor = () => Element | DOMRect | null;

export type CoachStep = {
  /** Changes when the step changes: the coach comes back if it was closed, and the target is brought into view. */
  key: string;
  anchor: Anchor | null;
  title: string;
  text: string;
  action?: { label: string; onClick: () => void };
  secondary?: { label: string; onClick: () => void };
  /** Where the card sits when it must not cover the screen's own controls: a corner (the ring still marks the target). */
  dock?: 'bottom-left' | 'bottom-right';
};

type Box = { top: number; left: number; width: number; height: number };
const PAD = 6;

const rectOf = (anchor: Anchor | null): Box | null => {
  const found = anchor?.() ?? null;
  if (!found) return null;
  const r = found instanceof DOMRect ? found : found.getBoundingClientRect();
  if (r.width === 0 && r.height === 0) return null;
  return { top: r.top, left: r.left, width: r.width, height: r.height };
};
const same = (a: Box | null, b: Box | null) => (a === null || b === null ? a === b : Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/**
 * The tour's layer over the product: a ring on what to do next, and a short card that says why. It is the guide's colour (rose, the page's),
 * never the product's violet, so the visitor always tells the guide from the application. The ring lets every click through; the card can be
 * closed (the visitor explores at their own pace; the next step brings it back). Reduced motion: the ring does not pulse.
 */
export function Coach({ step, hidden }: { step: CoachStep | null; hidden: boolean }) {
  const [measured, setBox] = useState<Box | null>(null);
  const [closedKey, setClosedKey] = useState<string | null>(null);
  const [size, setSize] = useState({ w: 320, h: 140 });
  const [viewport, setViewport] = useState({ w: 1280, h: 800 });
  const card = useRef<HTMLDivElement>(null);

  // Follows the target every frame while a step is shown (it moves with scrolling, a step's transition, a frame that loads).
  useEffect(() => {
    if (!step?.anchor) return;
    let frame = 0;
    let last: Box | null = null;
    const tick = () => {
      const next = rectOf(step.anchor);
      if (!same(next, last)) { last = next; setBox(next); }
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [step]);

  // Bring the target into view once per step, if it is out of it.
  useEffect(() => {
    if (!step?.anchor) return;
    const id = window.setTimeout(() => {
      const found = step.anchor?.();
      if (!found) return;
      const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      const r = found instanceof Element ? found.getBoundingClientRect() : found;
      if (r.top >= 72 && r.bottom <= window.innerHeight - 24) return;
      // A target inside a framed e-mail is not an element of this page: the page scrolls to its rectangle.
      if (found instanceof Element) found.scrollIntoView({ block: 'center', behavior });
      else window.scrollBy({ top: r.top + r.height / 2 - window.innerHeight / 2, behavior });
    }, 250);
    return () => window.clearTimeout(id);
  }, [step]);

  useEffect(() => {
    const measure = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  useLayoutEffect(() => {
    if (card.current) {
      const { offsetWidth: w, offsetHeight: h } = card.current;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    }
  }, [step, measured, viewport, closedKey, hidden]);

  if (!step || hidden) return null;
  // A step without a target shows no ring (the last target's box is kept in state until the next one is measured: it is not used).
  const box = step.anchor ? measured : null;
  const closed = closedKey === step.key;
  const narrow = viewport.w < 640;
  const gap = 14;

  // Placement: beside the target when there is room (below, else above), otherwise docked; on a phone always docked, on the half the target is not in.
  let style: React.CSSProperties;
  if (step.dock && !narrow) {
    style = step.dock === 'bottom-left' ? { left: 20, bottom: 20, width: 320 } : { right: 20, bottom: 20, width: 320 };
  } else if (!box || narrow) {
    const targetLow = box ? box.top + box.height / 2 > viewport.h / 2 : true;
    style = narrow ? { left: 12, right: 12, ...(targetLow ? { top: 12 } : { bottom: 12 }) } : { right: 20, bottom: 20, width: 340 };
  } else {
    // A large target (a form, a card) is flanked, so the card never hides what surrounds it; a small one (a button) gets the card under or over it.
    const below = box.top + box.height + PAD + gap;
    const above = box.top - PAD - gap - size.h;
    const right = box.left + box.width + PAD + gap;
    const left = box.left - PAD - gap - size.w;
    const middle = Math.min(Math.max(12, box.top + box.height / 2 - size.h / 2), viewport.h - size.h - 12);
    const centred = Math.min(Math.max(12, box.left + box.width / 2 - size.w / 2), viewport.w - size.w - 12);
    const large = box.height >= 120;
    if (large && right + size.w < viewport.w - 12) style = { top: middle, left: right, width: 340 };
    else if (large && left > 12) style = { top: middle, left, width: 340 };
    else if (below + size.h < viewport.h - 12) style = { top: below, left: centred, width: 340 };
    else if (above > 12) style = { top: above, left: centred, width: 340 };
    else style = { right: 20, bottom: 20, width: 340 };
  }

  return (
    <>
      {box && (
        <div
          aria-hidden
          className="tour-ring pointer-events-none fixed z-[140] rounded-xl"
          style={{ top: box.top - PAD, left: box.left - PAD, width: box.width + PAD * 2, height: box.height + PAD * 2 }}
        />
      )}
      {!closed && (
        <div
          ref={card}
          role="region"
          aria-label="Visite guidée"
          aria-live="polite"
          className={`fixed z-[150] max-w-[calc(100vw-24px)] rounded-2xl bg-[#0f0d1d] text-white shadow-[0_24px_60px_-20px_rgba(15,13,29,0.65)] ring-1 ring-white/10 ${narrow ? 'px-3.5 py-3' : 'p-4 sm:p-5'}`}
          style={style}
        >
          <div className="flex items-start gap-3">
            <span aria-hidden className="mt-1 h-2 w-2 shrink-0 rounded-full bg-rose-500 shadow-[0_0_0_4px_rgba(244,63,94,0.25)]" />
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-5 tracking-tight">{step.title}</p>
              {/* On a phone the chapter's sentence is already above the window: the card keeps to two lines, so it never hides the screen it explains. */}
              <p className={narrow ? 'mt-1 line-clamp-2 text-[13px] leading-5 text-white/75' : 'mt-1.5 text-sm leading-[1.45rem] text-white/75'}>{step.text}</p>
              {(step.action || step.secondary) && (
                <div className={`${narrow ? 'mt-2' : 'mt-3.5'} flex flex-wrap items-center gap-2`}>
                  {step.action && <button type="button" onClick={step.action.onClick} className="inline-flex min-h-9 items-center rounded-lg bg-rose-600 px-3.5 text-sm font-semibold text-white outline-none hover:bg-rose-500 focus-visible:ring-2 focus-visible:ring-rose-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0f0d1d]">{step.action.label}</button>}
                  {step.secondary && <button type="button" onClick={step.secondary.onClick} className="inline-flex min-h-9 items-center rounded-lg px-2.5 text-sm font-semibold text-white/80 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-rose-300">{step.secondary.label}</button>}
                </div>
              )}
            </div>
            <button type="button" onClick={() => setClosedKey(step.key)} aria-label="Masquer ce conseil" className="-mr-1.5 -mt-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/50 outline-none hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-rose-300"><X size={15} aria-hidden /></button>
          </div>
        </div>
      )}
    </>
  );
}

/** A sentence that says where a link of the application would have led, or what a tool of the top bar does: shown a few seconds, read out. */
export function TourNote({ text, onDone }: { text: string | null; onDone: () => void }) {
  useEffect(() => {
    if (!text) return;
    const id = window.setTimeout(onDone, 4800);
    return () => window.clearTimeout(id);
  }, [text, onDone]);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-5 z-[160] flex justify-center px-4">
      {text && <p className="tour-note max-w-md rounded-full bg-slate-900/95 px-4 py-2.5 text-center text-sm leading-5 text-white shadow-lg">{text}</p>}
    </div>
  );
}
