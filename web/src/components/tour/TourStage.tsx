'use client';

import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { MENU_ORDER_SIDES, PAGE_ORDER_SIDES, placeCard, placeInCorner, placeSheet, scrollDeltaFor, Spring, TOUR_MIN_SPOTLIGHT_WIDTH, TOUR_SHEET_WIDTH, type Rect, type Side, type Size, type TourStep } from '../../lib/product-tour';
import { useT } from '../../lib/i18n';
import { CARD_WIDTH, finishHasMoves, FinishCard, StepCard, WELCOME_TWO_COLUMNS_FROM, WelcomeCard } from './TourCards';

/* The stage of the guided tour: the dimmed page with one lit frame, and the card that explains it.
 *
 * How it moves. The lit frame and the card are two critically damped springs (lib/product-tour.ts#Spring) driven by ONE animation loop that
 * writes straight to the DOM (no React render per frame). Each frame the loop reads where the lit element is NOW, so the frame and the card
 * keep following an element that moves: a menu group unfolding, the page scrolling, the window being resized. Nothing is "animated to a
 * place that was computed earlier".
 *
 * When it moves. A step is not shown the moment it is asked for: the previous one stays on screen until the next one is READY (its page is
 * open, its element is found and has stopped moving, its card has been measured). Then the frame and the card glide together and the card's
 * content cross-fades. If it takes long, the old card says so with a thin busy line. If an element never appears, the step is passed over. */

export type MenuControl = { open: boolean; setOpen: (open: boolean) => void };

type Shown = { key: string; step: TourStep | null; element: HTMLElement | null; radius: number; pad: number };

/** How long a page may take to open (a first visit to a page can be slow on a development server). */
const ROUTE_TIMEOUT_MS = 25000;
/** Once the page is open, how long what the step is about may take to appear before the step gives up on lighting it. */
const FIND_TIMEOUT_MS = 5000;
/** Once the page is open, how long its own element is waited for before a menu entry stands in for it. */
const FALLBACK_GRACE_MS = 1500;
/** An element is "settled" once it has not moved for this many frames (a menu group unfolding, a page scrolling); at most this long. */
const STABLE_FRAMES = 3;
const MAX_SETTLE_MS = 600;
const SPOT_SPRING = 15;
const CARD_SPRING = 12;

/** The first of these elements that has a box and is not hidden: the menu exists twice in the page (permanent and drawer), only one of them is usable. */
function findTarget(ids: readonly string[]): HTMLElement | null {
  for (const id of ids) {
    for (const element of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(id)}"]`)) {
      if (element.closest('[inert]')) continue;
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) return element;
    }
  }
  return null;
}
const toRect = (box: DOMRect): Rect => ({ top: box.top, left: box.left, width: box.width, height: box.height });
const sameRect = (a: Rect | null, b: Rect) => a !== null && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5;
const grow = (r: Rect, by: number): Rect => ({ top: r.top - by, left: r.left - by, width: r.width + by * 2, height: r.height + by * 2 });
/** An element that runs edge to edge (the menu's footer) is framed inside the window, not past it. */
function keepInside(r: Rect, vw: number, vh: number, inset = 3): Rect {
  const left = Math.max(r.left, inset);
  const top = Math.max(r.top, inset);
  return { left, top, width: Math.max(0, Math.min(r.left + r.width, vw - inset) - left), height: Math.max(0, Math.min(r.top + r.height, vh - inset) - top) };
}

/** The nearest ancestor that scrolls vertically (the menu's list), or null. */
function scrollerOf(element: HTMLElement): HTMLElement | null {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const overflow = getComputedStyle(node).overflowY;
    if ((overflow === 'auto' || overflow === 'scroll') && node.scrollHeight > node.clientHeight + 1) return node;
  }
  return null;
}

/** Brings a menu entry into its list: whole if it fits (nearest edge), else its top. On a phone the card takes the bottom, so the top is always preferred. */
function showInMenu(element: HTMLElement) {
  const scroller = scrollerOf(element);
  const tooTall = scroller ? element.getBoundingClientRect().height > scroller.clientHeight : false;
  element.scrollIntoView({ block: window.innerWidth < TOUR_SHEET_WIDTH || tooTall ? 'start' : 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
}

/** The part of a frame between two heights (the visible part of a scrolling list). */
function clipVertically(r: Rect, top: number, bottom: number): Rect {
  const t = Math.max(r.top, top);
  return { left: r.left, top: t, width: r.width, height: Math.max(0, Math.min(r.top + r.height, bottom) - t) };
}

/** Fixed or sticky elements (the top bar, the floating assistant) do not move with the page: scrolling cannot bring them anywhere. */
function isPinned(element: HTMLElement): boolean {
  for (let node: HTMLElement | null = element; node && node !== document.body; node = node.parentElement) {
    const position = getComputedStyle(node).position;
    if (position === 'fixed' || position === 'sticky') return true;
  }
  return false;
}

/** The whole window with a rounded hole in it (even-odd fill): the dimming. */
function holePath(vw: number, vh: number, x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.max(0, Math.min(r, w / 2, h / 2));
  const f = (n: number) => n.toFixed(1);
  return `M0 0H${vw}V${vh}H0ZM${f(x + q)} ${f(y)}H${f(x + w - q)}A${f(q)} ${f(q)} 0 0 1 ${f(x + w)} ${f(y + q)}V${f(y + h - q)}A${f(q)} ${f(q)} 0 0 1 ${f(x + w - q)} ${f(y + h)}H${f(x + q)}A${f(q)} ${f(q)} 0 0 1 ${f(x)} ${f(y + h - q)}V${f(y + q)}A${f(q)} ${f(q)} 0 0 1 ${f(x + q)} ${f(y)}Z`;
}

const widthOf = (kind: 'welcome' | 'finish' | 'finishPlain' | 'step', compact: boolean, viewportWidth: number) => (compact ? Math.min(viewportWidth - 24, 520) : Math.min(CARD_WIDTH[kind], viewportWidth - 48));

type Props = {
  steps: TourStep[]; index: number; finished: boolean; leaving: boolean; menu?: MenuControl;
  onNext: () => void; onPrevious: () => void; onQuit: () => void; onJump: (index: number) => void; onPassOver: () => void;
  onCloseFinish: (goHome: boolean) => void; onReplay: () => void;
};

export function TourStage({ steps, index, finished, leaving, menu, onNext, onPrevious, onQuit, onJump, onPassOver, onCloseFinish, onReplay }: Props) {
  const t = useT();
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; });
  const [viewport, setViewport] = useState<Size>(() => ({ width: window.innerWidth, height: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setViewport((v) => (v.width === window.innerWidth && v.height === window.innerHeight ? v : { width: window.innerWidth, height: window.innerHeight }));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // The closing card suggests adding employees only to an organization that has none yet (same source as the quick start).
  const askedAboutEmployees = steps.some((s) => s.id === 'people-action');
  const employeeStats = useQuery<{ active: number }>({ queryKey: ['employees', 'stats'], queryFn: () => apiFetch('/employees/stats'), enabled: askedAboutEmployees, retry: false });
  const hasEmployees = (employeeStats.data?.active ?? 0) > 0;
  const step = steps[index];
  const compact = viewport.width < TOUR_SHEET_WIDTH;
  const narrow = viewport.width < TOUR_MIN_SPOTLIGHT_WIDTH;
  const needsMenu = !finished && step.region === 'menu' && narrow;
  const menuOpen = menu?.open ?? false;
  const setMenuOpen = menu?.setOpen;
  const latest = useRef({ onPassOver, setMenuOpen });
  useEffect(() => { latest.current = { onPassOver, setMenuOpen }; });

  // On a small screen the menu is a closed drawer: a step about the menu opens it, and the tour closes it again when it moves on.
  const openedByTour = useRef(false);
  useEffect(() => {
    if (!setMenuOpen) return;
    if (needsMenu && !menuOpen) { openedByTour.current = true; setMenuOpen(true); }
    else if (!needsMenu && menuOpen && openedByTour.current) { openedByTour.current = false; setMenuOpen(false); }
  }, [needsMenu, menuOpen, setMenuOpen]);
  useEffect(() => () => { if (openedByTour.current) latest.current.setMenuOpen?.(false); }, []);

  // Heights of the card of each step, read from an invisible twin: where a card goes cannot depend on where it already is.
  const probeHeights = useRef<Record<string, number>>({});
  const reportHeight = useCallback((id: string, height: number) => { probeHeights.current[id] = height; }, []);

  /* ── What is shown ─────────────────────────────────────────────────────────────────────────────────────────────────── */
  const [shown, setShown] = useState<Shown | null>(null);
  const shownRef = useRef<Shown | null>(null);
  useEffect(() => { shownRef.current = shown; }, [shown]);
  const wantedKey = finished ? 'finish' : step.id;
  const pending = shown?.key !== wantedKey;

  // Wait until the step is ready (page open, element found and still, card measured), then show it. All writes happen in frames, never in the effect body.
  useEffect(() => {
    let cancelled = false;
    let frame = 0;
    const startedAt = performance.now();
    let routeAt: number | null = null;
    let lastRect: Rect | null = null;
    let stable = 0;
    let settleFrom: number | null = null;
    const commit = (element: HTMLElement | null) => {
      if (cancelled) return;
      cancelAnimationFrame(frame);
      const pad = step.region === 'menu' ? 6 : 8;
      const base = element ? parseFloat(getComputedStyle(element).borderTopLeftRadius) || 0 : 0;
      setShown({ key: wantedKey, step: finished ? null : step, element, radius: Math.min(24, Math.max(10, base + pad)), pad });
    };
    const bringIntoView = (element: HTMLElement) => {
      if (element.closest('aside, [role="dialog"]')) { showInMenu(element); return; }
      if (isPinned(element)) return;
      const vp = { width: window.innerWidth, height: window.innerHeight };
      const box = toRect(element.getBoundingClientRect());
      const height = probeHeights.current[step.id] ?? 340;
      if (vp.width < TOUR_SHEET_WIDTH) {
        // A phone: the card is a panel at the bottom, so the element is kept in the upper part of the screen.
        if (box.top >= 72 && box.top + box.height <= vp.height - height - 24) return;
        window.scrollBy({ top: Math.round(box.top - 84), behavior: 'instant' as ScrollBehavior });
        return;
      }
      const delta = scrollDeltaFor(grow(box, 8), { width: CARD_WIDTH.step, height }, vp, { order: PAGE_ORDER_SIDES });
      if (delta !== 0) window.scrollBy({ top: delta, behavior: 'instant' as ScrollBehavior });
    };
    const tick = () => {
      if (cancelled) return;
      frame = requestAnimationFrame(tick);
      const now = performance.now();
      if (finished || step.targets.length === 0) { commit(null); return; }
      if (needsMenu && !menuOpen) return; // the drawer is opening
      if (probeHeights.current[step.id] === undefined && now - startedAt < 400) return; // the card is being measured
      if (routeAt === null && (!step.route || step.region === 'menu' || pathRef.current === step.route)) routeAt = now;
      const ids = routeAt === null ? [] : step.region === 'menu' || now - routeAt >= FALLBACK_GRACE_MS ? step.targets : step.targets.slice(0, 1);
      const element = ids.length > 0 ? findTarget(ids) : null;
      if (!element) {
        if (routeAt === null ? now - startedAt < ROUTE_TIMEOUT_MS : now - routeAt < FIND_TIMEOUT_MS) return;
        // An optional step, or one about a gesture the page does not offer, is passed over; any other says its piece without a frame.
        if (step.optional || step.kind === 'action') { cancelled = true; cancelAnimationFrame(frame); latest.current.onPassOver(); } else commit(null);
        return;
      }
      if (settleFrom === null) { settleFrom = now; bringIntoView(element); lastRect = null; return; }
      // A menu group is still unfolding: its height keeps changing, so it is brought into its list again as it grows (not only once, at its old size).
      if (step.region === 'menu' && stable === 0) showInMenu(element);
      const rect = toRect(element.getBoundingClientRect());
      stable = sameRect(lastRect, rect) ? stable + 1 : 0;
      lastRect = rect;
      if (stable >= STABLE_FRAMES || now - settleFrom > MAX_SETTLE_MS) commit(element);
    };
    frame = requestAnimationFrame(tick);
    return () => { cancelled = true; cancelAnimationFrame(frame); };
    // `step` and `steps` change identity on every render: what matters is which step is asked for and whether the menu is ready.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantedKey, needsMenu, menuOpen]);

  /* ── The card: size, content ───────────────────────────────────────────────────────────────────────────────────────── */
  const sizeRef = useRef<Size | null>(null);
  const reportSize = useCallback((size: Size) => { sizeRef.current = size; }, []);
  const kind: 'welcome' | 'finish' | 'finishPlain' | 'step' = shown === null ? 'step' : shown.step === null ? (finishHasMoves(steps, hasEmployees) ? 'finish' : 'finishPlain') : shown.step.kind === 'welcome' ? 'welcome' : 'step';
  const shownIndex = shown?.step ? steps.findIndex((s) => s.id === shown.step!.id) : -1;
  const shownStep = shown?.step ?? null;
  const cardContent: ReactNode = !shown ? null
    : shown.step === null ? <FinishCard steps={steps} hasEmployees={hasEmployees} wide={!compact && finishHasMoves(steps, hasEmployees) && widthOf('finish', compact, viewport.width) >= WELCOME_TWO_COLUMNS_FROM} compact={compact} onClose={onCloseFinish} onReplay={onReplay} />
    : shown.step.kind === 'welcome' ? <WelcomeCard steps={steps} wide={!compact && widthOf('welcome', compact, viewport.width) >= WELCOME_TWO_COLUMNS_FROM} compact={compact} onStart={onNext} onLater={onQuit} />
    : shownIndex >= 0 ? <StepCard steps={steps} index={shownIndex} compact={compact} onNext={onNext} onPrevious={onPrevious} onQuit={onQuit} onJump={onJump} />
    : null;

  /* ── The loop: lit frame and card follow the element ───────────────────────────────────────────────────────────────── */
  const dimRef = useRef<SVGPathElement>(null);
  const ringRef = useRef<SVGGElement>(null);
  const ringLineRef = useRef<SVGRectElement>(null);
  const ringGlowRef = useRef<SVGRectElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const compactRef = useRef(compact);
  useEffect(() => { compactRef.current = compact; });

  useEffect(() => {
    const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const spring = { x: new Spring(0, SPOT_SPRING), y: new Spring(0, SPOT_SPRING), w: new Spring(0, SPOT_SPRING), h: new Spring(0, SPOT_SPRING), r: new Spring(0, SPOT_SPRING), cx: new Spring(0, CARD_SPRING), cy: new Spring(0, CARD_SPRING) };
    let frame = 0;
    let last = performance.now();
    let primed = false;
    let side: Side | null = null;
    let lastKey = '';
    let drawn = '';
    let ringShown: boolean | null = null;
    let cardAt = '';
    let live: { source: HTMLElement | null; element: HTMLElement | null; lostAt: number; scroller?: HTMLElement | null } = { source: null, element: null, lostAt: 0 };
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      const current = shownRef.current;
      const size = sizeRef.current;
      const card = cardRef.current;
      if (!current || !size || !card) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      // A new step starts with no side in mind: the card goes where it fits best for THIS element, not where the last one happened to be.
      if (lastKey !== current.key) { lastKey = current.key; side = null; }
      // The element lit now. If the page replaced it (a list re-rendered), look for its successor instead of lighting a ghost.
      if (live.source !== current.element) live = { source: current.element, element: current.element, lostAt: 0, scroller: undefined };
      if (live.element && !live.element.isConnected && current.step && now - live.lostAt > 200) {
        live.lostAt = now;
        live.element = findTarget(current.step.targets);
      }
      const box = live.element && live.element.isConnected ? live.element.getBoundingClientRect() : null;
      // A menu entry is lit only where its list shows it: never over the footer or the logo that frame the list.
      if (live.element && live.scroller === undefined) live.scroller = current.step?.region === 'menu' ? scrollerOf(live.element) : null;
      const visible = live.scroller && live.scroller.isConnected ? live.scroller.getBoundingClientRect() : null;
      let framed = box && box.width > 0 && box.height > 0 ? keepInside(grow(toRect(box), current.pad), vw, vh) : null;
      if (framed && visible) framed = clipVertically(framed, visible.top, visible.bottom);
      const hole: Rect | null = framed;
      const goal = hole ?? { left: vw / 2, top: vh / 2, width: 0, height: 0 };
      const snap = !primed || reducedQuery.matches;

      // The frame.
      const radius = hole ? current.radius : 0;
      const move = (s: Spring, target: number) => (snap ? (s.snap(target), false) : s.step(target, dt));
      move(spring.x, goal.left); move(spring.y, goal.top); move(spring.w, goal.width); move(spring.h, goal.height); move(spring.r, radius);
      const x = spring.x.value; const y = spring.y.value; const w = Math.max(0, spring.w.value); const h = Math.max(0, spring.h.value); const r = Math.max(0, spring.r.value);
      // At rest nothing is written: a frame that changes nothing costs nothing (no style recalculation, no repaint of the whole window).
      const frameKey = `${vw}|${vh}|${x.toFixed(1)}|${y.toFixed(1)}|${w.toFixed(1)}|${h.toFixed(1)}|${r.toFixed(1)}`;
      if (frameKey !== drawn) {
        drawn = frameKey;
        dimRef.current?.setAttribute('d', holePath(vw, vh, x, y, w, h, r));
        for (const rect of [ringLineRef.current, ringGlowRef.current]) {
          if (!rect) continue;
          rect.setAttribute('x', x.toFixed(1)); rect.setAttribute('y', y.toFixed(1)); rect.setAttribute('width', w.toFixed(1)); rect.setAttribute('height', h.toFixed(1)); rect.setAttribute('rx', Math.min(r, w / 2, h / 2).toFixed(1));
        }
      }
      if (ringRef.current && ringShown !== !!hole) { ringShown = !!hole; ringRef.current.style.opacity = hole ? '1' : '0'; }

      // The card.
      let goalX: number; let goalY: number;
      if (!hole || !current.step) {
        goalX = (vw - size.width) / 2; goalY = (vh - size.height) / 2;
      } else if (compactRef.current) {
        const sheet = placeSheet(hole, size, { width: vw, height: vh });
        goalX = sheet.x; goalY = sheet.y;
      } else {
        const placed = placeCard(hole, size, { width: vw, height: vh }, { order: current.step.region === 'menu' ? MENU_ORDER_SIDES : PAGE_ORDER_SIDES, prefer: side });
        side = placed?.side ?? null;
        const corner = placed ?? placeInCorner(hole, size, { width: vw, height: vh });
        goalX = corner.x; goalY = corner.y;
      }
      goalX = Math.round(goalX); goalY = Math.round(goalY);
      move(spring.cx, goalX); move(spring.cy, goalY);
      const transform = `translate3d(${spring.cx.value.toFixed(2)}px, ${spring.cy.value.toFixed(2)}px, 0)`;
      if (transform !== cardAt) { cardAt = transform; card.style.transform = transform; }
      if (!primed) {
        // The first card is shown (it could not take the focus while hidden): a screen reader announces it as the focus lands on its title.
        card.style.visibility = 'visible';
        primed = true;
        card.querySelector<HTMLElement>('[data-tour-current] [data-tour-title]')?.focus({ preventScroll: true });
      }
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  /* ── Keyboard, focus, scrolling ────────────────────────────────────────────────────────────────────────────────────── */
  const rootRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement);
  const shownKey = shown?.key ?? null;
  useEffect(() => {
    if (shownKey === null) return;
    // A screen reader announces the step as the focus lands on its title; the keyboard then stays inside the card.
    const title = cardRef.current?.querySelector<HTMLElement>('[data-tour-current] [data-tour-title]');
    title?.focus({ preventScroll: true });
  }, [shownKey]);
  // Focus never leaves the card: if something else takes it (the menu drawer opening, a browser tab switch back), it is brought back.
  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const card = cardRef.current;
      if (!card || !(event.target instanceof Node) || card.contains(event.target)) return;
      card.querySelector<HTMLElement>('[data-tour-current] [data-tour-title]')?.focus({ preventScroll: true });
    };
    document.addEventListener('focusin', onFocusIn);
    return () => document.removeEventListener('focusin', onFocusIn);
  }, []);
  useEffect(() => {
    const previous = returnFocus.current;
    return () => { if (previous instanceof HTMLElement && document.contains(previous)) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || leaving) return;
      if (event.key === 'Escape') { event.preventDefault(); if (finished) onCloseFinish(true); else onQuit(); }
      else if (!finished && shownStep && shownStep.kind !== 'welcome' && event.key === 'ArrowRight') { event.preventDefault(); onNext(); }
      else if (!finished && shownStep && shownStep.kind !== 'welcome' && event.key === 'ArrowLeft') { event.preventDefault(); onPrevious(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  // The page stays where the tour put it: the wheel and touch scroll nothing behind the veil (the card scrolls itself when a short window needs it).
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const stop = (event: Event) => { if (!(event.target instanceof Element && event.target.closest('[data-tour-scroll]'))) event.preventDefault(); };
    root.addEventListener('wheel', stop, { passive: false });
    root.addEventListener('touchmove', stop, { passive: false });
    return () => { root.removeEventListener('wheel', stop); root.removeEventListener('touchmove', stop); };
  }, []);
  const trapTab = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Tab' || !cardRef.current) return;
    const focusable = Array.from(cardRef.current.querySelectorAll<HTMLElement>('[data-tour-current] button:not([disabled]), [data-tour-current] a[href]'));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const lastOne = focusable[focusable.length - 1];
    const title = cardRef.current.querySelector('[data-tour-current] [data-tour-title]');
    if (event.shiftKey && (document.activeElement === first || document.activeElement === title)) { event.preventDefault(); lastOne.focus(); }
    else if (!event.shiftKey && document.activeElement === lastOne) { event.preventDefault(); first.focus(); }
  };

  const probeWidth = widthOf('step', compact, viewport.width);
  return (
    <div ref={rootRef} data-tour-overlay className={`fixed inset-0 z-[100] ${leaving ? 'tour-leave' : ''}`} onKeyDown={trapTab} {...(leaving ? { inert: true } : {})}>
      {/* Swallows clicks: the page stays as it is until the visit is over or left. */}
      <div aria-hidden className="absolute inset-0" />
      <svg aria-hidden className="tour-fade pointer-events-none absolute inset-0 h-full w-full">
        <path ref={dimRef} fillRule="evenodd" className="fill-slate-950/55" />
        <g ref={ringRef} className="transition-opacity duration-200 motion-reduce:transition-none" style={{ opacity: 0 }}>
          <rect ref={ringGlowRef} fill="none" strokeWidth="10" className="stroke-violet-400/20" />
          <rect ref={ringLineRef} fill="none" strokeWidth="2" className="stroke-violet-400" />
        </g>
      </svg>

      {shown && (
        <div
          ref={cardRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-tour-title"
          aria-describedby="product-tour-body"
          aria-busy={pending || undefined}
          className="absolute left-0 top-0 will-change-transform"
          style={{ visibility: 'hidden' }}
        >
          <CardFrame width={widthOf(kind, compact, viewport.width)} contentKey={shown.key} onSize={reportSize} busy={pending}>{cardContent}</CardFrame>
        </div>
      )}

      {/* Invisible twin of the card of the step being asked for: its height is known before the step is shown. */}
      {!finished && step.kind !== 'welcome' && (
        <Probe key={`${step.id}-${probeWidth}`} id={step.id} width={probeWidth} onHeight={reportHeight}>
          <StepCard steps={steps} index={index} compact={compact} probe onNext={onNext} onPrevious={onPrevious} onQuit={onQuit} onJump={onJump} />
        </Probe>
      )}
      <p className="sr-only" role="status" aria-live="polite">{shownStep && shownStep.kind !== 'welcome' ? t('Étape {n} sur {total}', { n: shownIndex, total: steps.length - 1 }) : ''}</p>
    </div>
  );
}

/**
 * The card's frame: it measures its content (written to `sizeRef` for the loop), animates its own height when the content changes, and
 * cross-fades the previous content out while the new one fades in.
 */
function CardFrame({ width, contentKey, onSize, busy, children }: { width: number; contentKey: string; onSize: (size: Size) => void; busy: boolean; children: ReactNode }) {
  const clipRef = useRef<HTMLDivElement>(null);
  const innerRef = useRef<HTMLDivElement>(null);
  // Adjusting state while rendering (the sanctioned way to react to a changed prop): the content that is leaving stays for its fade-out.
  const [snapshot, setSnapshot] = useState({ key: contentKey, node: children });
  const [leavingContent, setLeavingContent] = useState<{ key: string; node: ReactNode } | null>(null);
  if (snapshot.key !== contentKey) {
    setLeavingContent({ key: snapshot.key, node: snapshot.node });
    setSnapshot({ key: contentKey, node: children });
  }

  useLayoutEffect(() => {
    const clip = clipRef.current;
    const inner = innerRef.current;
    if (!clip || !inner) return;
    let first = true;
    const apply = () => {
      const max = window.innerHeight - 24;
      const height = Math.min(inner.offsetHeight, max);
      // The very first measure sets the height outright: the card must not grow from nothing.
      clip.style.transition = first ? 'none' : '';
      clip.style.height = `${height}px`;
      if (first) { void clip.offsetHeight; clip.style.transition = ''; first = false; }
      const scrolls = inner.offsetHeight > max;
      clip.style.overflowY = scrolls ? 'auto' : 'hidden';
      if (scrolls) clip.setAttribute('data-tour-scroll', ''); else clip.removeAttribute('data-tour-scroll');
      onSize({ width, height });
    };
    apply();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(apply);
    observer.observe(inner);
    window.addEventListener('resize', apply);
    return () => { observer.disconnect(); window.removeEventListener('resize', apply); };
  }, [width, onSize]);

  return (
    <div
      ref={clipRef}
      className="tour-pop relative overflow-hidden rounded-[20px] bg-white text-slate-900 shadow-[0_0_0_1px_rgba(15,23,42,0.06),0_2px_4px_rgba(15,23,42,0.04),0_14px_32px_-10px_rgba(15,23,42,0.28),0_36px_72px_-20px_rgba(15,23,42,0.34)] transition-[height,width] duration-300 ease-[var(--lx-ease)] motion-reduce:transition-none dark:bg-slate-900 dark:text-slate-100 dark:shadow-[0_0_0_1px_rgba(255,255,255,0.1),0_24px_64px_-16px_rgba(0,0,0,0.7)]"
      style={{ width }}
    >
      <div ref={innerRef} className="relative" style={{ width }}>
        <div key={contentKey} data-tour-current="" className="tour-in">{children}</div>
        {leavingContent && (
          <div key={`out-${leavingContent.key}`} aria-hidden inert className="tour-out pointer-events-none absolute inset-x-0 top-0" onAnimationEnd={() => setLeavingContent(null)}>{leavingContent.node}</div>
        )}
      </div>
      {busy && <div aria-hidden className="tour-busy pointer-events-none absolute inset-x-0 top-0 h-0.5 overflow-hidden"><span className="block h-full w-1/3 rounded-full bg-violet-500/70" /></div>}
    </div>
  );
}

/** Measures what it holds and records the height under the step's id. Never seen, never heard. */
function Probe({ id, width, onHeight, children }: { id: string; width: number; onHeight: (id: string, height: number) => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const read = () => onHeight(id, Math.min(node.offsetHeight + 2, window.innerHeight - 24));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(node);
    return () => observer.disconnect();
  }, [id, onHeight, width]);
  return <div ref={ref} aria-hidden inert className="pointer-events-none invisible fixed -left-[9999px] top-0 rounded-2xl border" style={{ width }}>{children}</div>;
}
