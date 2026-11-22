'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, ChevronDown, Compass, Lightbulb, PartyPopper, RotateCcw, SkipForward, X } from 'lucide-react';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { ACCENTS, buildTourSteps, CHAPTERS, chaptersOf, computeDock, computePlacement, nextChapterStart, resolveStartIndex, TOUR_MIN_SPOTLIGHT_WIDTH, type ChapterProgress, type Rect, type TourAccent, type TourStep } from '../../lib/product-tour';
import { tx, useT } from '../../lib/i18n';
import type { NavGroup, ProductModule } from '../nav/nav-groups';

/* The guided tour of the product (steps, wording and placement rules: lib/product-tour.ts). It opens the real pages and lights up
   what they contain. Its progress is stored on the account (PUT /me/tour), not in the browser: it follows the person across
   devices and organizations. */

type TourStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'COMPLETED' | 'DISMISSED';
type TourState = { status: TourStatus; stepId: string | null; autoStart: boolean; resumable: boolean };

type TourContextValue = {
  /** The tour exists on this surface (not the admin console). */
  available: boolean;
  /** Replays it from the beginning. */
  start: () => void;
  /** The dashboard's welcome dialog waits: the tour is open, about to open, or its state is not known yet. */
  blocksWelcome: boolean;
  /** The menu group the current step is about: the sidebar holds it open (without changing what the person chose) so its entries can be lit. */
  focusedGroup: NavGroup['id'] | null;
};
const TourContext = createContext<TourContextValue>({ available: false, start: () => {}, blocksWelcome: false, focusedGroup: null });
export const useProductTour = () => useContext(TourContext);

const localState = (status: TourStatus, stepId: string | null): TourState => ({ status, stepId: status === 'COMPLETED' ? null : stepId, autoStart: false, resumable: status !== 'COMPLETED' && stepId !== null });
const QUERY_KEY = ['me', 'tour'];
/** Let the page settle before the tour appears on top of it. */
const AUTO_START_DELAY_MS = 700;

export function ProductTourProvider({ enabled, children }: { enabled: boolean; children: React.ReactNode }) {
  const { hasPermission } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  // Same key and request as the sidebar: one call for both.
  const modules = useQuery<{ locked: ProductModule[] }>({ queryKey: ['org-modules'], queryFn: () => apiFetch('/modules'), enabled });
  const tour = useQuery<TourState>({ queryKey: QUERY_KEY, queryFn: () => apiFetch('/me/tour'), enabled, retry: false, staleTime: Infinity });
  const [index, setIndex] = useState<number | null>(null);
  const [finished, setFinished] = useState(false);
  const direction = useRef<1 | -1>(1);

  const steps = buildTourSteps({ can: hasPermission, locked: new Set(modules.data?.locked ?? []) });

  const save = useCallback(async (status: Exclude<TourStatus, 'NOT_STARTED'>, stepId: string | null, restart = false) => {
    try {
      const next = await apiFetch<TourState>('/me/tour', { method: 'PUT', body: JSON.stringify({ status, ...(stepId ? { stepId } : {}), ...(restart ? { restart: true } : {}) }) });
      queryClient.setQueryData(QUERY_KEY, next);
    } catch {
      // Not worth interrupting someone's visit: what they see stays right, and the next write catches up.
      queryClient.setQueryData(QUERY_KEY, localState(status, stepId));
    }
  }, [queryClient]);

  /** The visit opens the page a step is about, so that what is explained is what is on screen. */
  const showPageOf = (target: TourStep | undefined) => { if (target?.route && pathname !== target.route) router.push(target.route); };

  const open = (at: number, restart: boolean) => {
    direction.current = 1;
    setFinished(false);
    setIndex(at);
    showPageOf(steps[at]);
    void save('IN_PROGRESS', steps[at]?.id ?? null, restart);
  };
  const latestOpen = useRef(open);
  useEffect(() => { latestOpen.current = open; });

  // Never offered before: it opens by itself, once. Finishing or quitting it never brings it back by itself.
  const autoStartDue = enabled && tour.data?.autoStart === true && modules.isFetched && index === null;
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoStartDue || autoStarted.current) return;
    const timer = window.setTimeout(() => { autoStarted.current = true; latestOpen.current(0, false); }, AUTO_START_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [autoStartDue]);

  const finish = () => {
    setFinished(true);
    void save('COMPLETED', null);
  };
  const go = (to: number) => {
    direction.current = index !== null && to < index ? -1 : 1;
    setIndex(to);
    showPageOf(steps[to]);
    void save('IN_PROGRESS', steps[to].id);
  };
  const next = () => { if (index !== null) { if (index >= steps.length - 1) finish(); else go(index + 1); } };
  const previous = () => { if (index !== null && index > 0) go(index - 1); };
  const skipChapter = () => {
    if (index === null) return;
    const to = nextChapterStart(steps, index);
    if (to === null) finish(); else go(to);
  };
  /** A step whose subject is not on this page (the assistant switched off by the organization, say) is passed over, in the direction of travel. */
  const passOver = () => {
    if (index === null) return;
    const to = index + direction.current;
    if (to >= steps.length) finish(); else go(Math.max(to, 0));
  };
  // Quitting on the welcome card is declining, not interrupting: nothing to resume. Anywhere else the step is remembered.
  const quit = () => {
    const at = index;
    setIndex(null);
    setFinished(false);
    void save('DISMISSED', at && at > 0 ? steps[at].id : null);
  };
  /** After the congratulations: back to the dashboard, where the quick start waits for an organization that has not set up yet. */
  const closeFinish = (goHome: boolean) => {
    setIndex(null);
    setFinished(false);
    if (goHome && hasPermission('analytics.view') && pathname !== '/dashboard') router.push('/dashboard');
  };

  const resumeAt = resolveStartIndex(steps, tour.data?.stepId);
  const at = index === null ? null : Math.min(index, steps.length - 1);
  const value: TourContextValue = {
    available: enabled,
    start: () => open(0, true),
    blocksWelcome: enabled && !tour.isError && (tour.isPending || tour.data?.autoStart === true || index !== null),
    focusedGroup: at !== null && !finished ? (steps[at].focusGroup ?? null) : null,
  };

  return (
    <TourContext.Provider value={value}>
      {children}
      {at !== null && (
        <TourOverlay
          steps={steps} index={at} finished={finished}
          onNext={next} onPrevious={previous} onQuit={quit} onSkipChapter={skipChapter} onJump={go} onPassOver={passOver}
          onCloseFinish={closeFinish} onReplay={() => open(0, true)}
        />
      )}
      {enabled && index === null && tour.data?.resumable && modules.isFetched && (
        <ResumePill position={resumeAt + 1} total={steps.length} onResume={() => open(resumeAt, false)} onForget={() => void save('DISMISSED', null)} />
      )}
    </TourContext.Provider>
  );
}

/* ─── Offer to pick a left-over tour back up ─────────────────────────────────────────────────────────────────────────── */

function ResumePill({ position, total, onResume, onForget }: { position: number; total: number; onResume: () => void; onForget: () => void }) {
  const t = useT();
  return (
    <div role="region" aria-label={t('Visite guidée')} className="pt-rise fixed bottom-4 left-4 z-40 flex max-w-[calc(100vw-2rem)] items-center gap-1 rounded-full border border-violet-200 bg-white py-1 pl-1 pr-1 shadow-lg shadow-violet-900/10 lg:left-[266px] dark:border-violet-500/30 dark:bg-slate-900 dark:shadow-black/30">
      <button type="button" onClick={onResume} className="inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-[13px] font-semibold text-slate-800 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-100 dark:hover:bg-violet-500/10">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 text-white"><Compass size={13} aria-hidden /></span>
        <span>{t('Reprendre la visite guidée')}</span>
        <span className="text-xs font-medium text-slate-500 dark:text-slate-400">{position}/{total}</span>
      </button>
      <button type="button" onClick={onForget} aria-label={t('Ne plus proposer la visite guidée')} className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-violet-400 dark:hover:bg-slate-800 dark:hover:text-slate-200">
        <X size={15} aria-hidden />
      </button>
    </div>
  );
}

/* ─── The tour itself ───────────────────────────────────────────────────────────────────────────────────────────────── */

/** The shapes the explanation card can take, from the most illustrated to the lowest. `tall` and `dense` stand beside the lit element; `wide` is a low
 * card in two columns (beside it when there is room, else under or over it); `sheet` is the phone's panel. */
type Shape = 'tall' | 'dense' | 'wide' | 'sheet';
const SHAPES = ['tall', 'dense', 'wide'] as const;
/** What is measured: the three shapes, plus the folded version of the wide card (see `collapsed`). */
const PROBES = ['tall', 'dense', 'wide', 'mini', 'sheet'] as const;
const SHAPE_WIDTH = { tall: 420, dense: 460, wide: 660 };
/** A card beside the element may take at most this share of the window's height: a card as tall as the window looks wedged in. */
const MAX_CARD_SHARE = 0.78;
const SIDEBAR_WIDTH = 250;
const SPOT_PADDING = 8;
/** How long a page may take to open and show what a step is about before the step gives up on lighting it. */
const FIND_TIMEOUT_MS = 8000;
/** Once the page is open, how long its own element is waited for before a menu entry stands in for it. */
const FALLBACK_GRACE_MS = 1500;

/** The first of these elements that is on screen: the menu exists twice in the page (permanent and drawer), only one of them has a box. */
function findTarget(ids: readonly string[]): HTMLElement | null {
  for (const id of ids) {
    for (const element of document.querySelectorAll<HTMLElement>(`[data-tour="${CSS.escape(id)}"]`)) {
      const box = element.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) return element;
    }
  }
  return null;
}
const toRect = (box: DOMRect): Rect => ({ top: box.top, left: box.left, width: box.width, height: box.height });
const sameRect = (a: Rect | null, b: Rect | null) => a === b || (a !== null && b !== null && a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);
const vars = (accent: TourAccent): CSSProperties => ({ '--ta': ACCENTS[accent].ring, '--tf': ACCENTS[accent].from, '--tt': ACCENTS[accent].to, '--ts': ACCENTS[accent].solid }) as CSSProperties;

type View = { width: number; height: number; stepId: string | null; rect: Rect | null; radius: number };
type Mode = 'wait' | 'hero' | 'spot' | 'dock' | 'sheet' | 'finish';

function TourOverlay({ steps, index, finished, onNext, onPrevious, onQuit, onSkipChapter, onJump, onPassOver, onCloseFinish, onReplay }: {
  steps: TourStep[]; index: number; finished: boolean;
  onNext: () => void; onPrevious: () => void; onQuit: () => void; onSkipChapter: () => void; onJump: (index: number) => void; onPassOver: () => void;
  onCloseFinish: (goHome: boolean) => void; onReplay: () => void;
}) {
  const step = steps[index];
  const [view, setView] = useState<View>(() => ({ width: window.innerWidth, height: window.innerHeight, stepId: null, rect: null, radius: 12 }));
  const [found, setFound] = useState<{ stepId: string; element: HTMLElement } | null>(null);
  const [missed, setMissed] = useState<string | null>(null);
  const [heights, setHeights] = useState({ tall: 0, dense: 0, wide: 0, mini: 0, sheet: 0 });
  // The folded wide card (a short window, a very large lit element) can be opened by the person, once, for the current step.
  const [expandedStep, setExpandedStep] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const probeRefs = useRef<Record<(typeof PROBES)[number], HTMLDivElement | null>>({ tall: null, dense: null, wide: null, mini: null, sheet: null });
  const returnFocus = useRef<Element | null>(typeof document === 'undefined' ? null : document.activeElement);
  const latestPassOver = useRef(onPassOver);
  useEffect(() => { latestPassOver.current = onPassOver; });
  const pathname = usePathname();
  const pathRef = useRef(pathname);
  useEffect(() => { pathRef.current = pathname; });

  // On a narrow screen the menu is a closed drawer (its entries exist, off screen): only the page's own elements can be lit there.
  const narrowScreen = view.width < TOUR_MIN_SPOTLIGHT_WIDTH;
  const searchTargets = narrowScreen ? step.targets.filter((target) => !target.startsWith('leaf:') && !target.startsWith('nav-')) : step.targets;
  const lookingFor = !finished && searchTargets.length > 0;

  // The tour scrolls the menu to show an entry: leave it as found when the visit ends.
  useEffect(() => {
    const lists = Array.from(document.querySelectorAll<HTMLElement>('aside nav'));
    const before = lists.map((list) => list.scrollTop);
    return () => lists.forEach((list, i) => { if (list.isConnected) list.scrollTop = before[i]; });
  }, []);

  // Wait for the page to show what the step is about (it may still be loading, or being opened).
  useEffect(() => {
    if (!lookingFor) return;
    const startedAt = Date.now();
    let onPageAt: number | null = null;
    const look = () => {
      const now = Date.now();
      if (onPageAt === null && (!step.route || pathRef.current === step.route)) onPageAt = now;
      // Nothing is lit before the page the step is about is open. Then the page's own element is preferred: a menu entry only stands
      // in for it if the element has not appeared after a short grace period.
      const element = onPageAt === null ? null : findTarget(now - onPageAt >= FALLBACK_GRACE_MS ? searchTargets : searchTargets.slice(0, 1));
      if (element) { window.clearInterval(timer); setFound({ stepId: step.id, element }); return; }
      if (now - startedAt < FIND_TIMEOUT_MS) return;
      // Too long: an optional step is passed over, the others show their explanation without a halo. The search goes on, though — a slow
      // page can still light up when it finally arrives.
      if (step.optional) { window.clearInterval(timer); latestPassOver.current(); } else setMissed(step.id);
    };
    const timer = window.setInterval(look, 100);
    const first = window.requestAnimationFrame(look);
    return () => { window.clearInterval(timer); window.cancelAnimationFrame(first); };
  }, [lookingFor, step.id, searchTargets, step.optional, step.route]);

  const phase: 'none' | 'searching' | 'found' | 'missing' = !lookingFor ? 'none' : found?.stepId === step.id ? 'found' : missed === step.id ? 'missing' : 'searching';
  const element = phase === 'found' ? found!.element : null;

  // Where the lit element is, kept up to date while the page is resized, scrolled or re-laid out.
  useEffect(() => {
    if (!element) return;
    let frame = 0;
    const measure = () => {
      if (!element.isConnected) return;
      const rect = toRect(element.getBoundingClientRect());
      const radius = Math.min(28, (parseFloat(getComputedStyle(element).borderTopLeftRadius) || 8) + SPOT_PADDING);
      setView((current) => (current.stepId === step.id && current.width === window.innerWidth && current.height === window.innerHeight && sameRect(current.rect, rect) && current.radius === radius ? current : { width: window.innerWidth, height: window.innerHeight, stepId: step.id, rect, radius }));
    };
    const schedule = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(measure); };
    // Brought into view without animation: the card must not chase it. A menu entry only needs to be visible in its list; page content is centred
    // (on a phone the explanation sits at the bottom, so it is kept near the top).
    const bringIntoView = () => {
      if (!element.isConnected) return;
      if (element.closest('aside, [role="dialog"]')) element.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
      else if (window.innerWidth >= TOUR_MIN_SPOTLIGHT_WIDTH) {
        // A wide element leaves no room beside it: it is kept near the top so that the explanation fits below it. Others are centred.
        const box = element.getBoundingClientRect();
        if (box.width > window.innerWidth * 0.5) window.scrollBy({ top: box.top - 100, behavior: 'instant' as ScrollBehavior });
        else element.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' as ScrollBehavior });
      }
      else window.scrollBy({ top: element.getBoundingClientRect().top - 96, behavior: 'instant' as ScrollBehavior });
    };
    bringIntoView();
    // A menu group opening (or the page settling) moves things without resizing them: follow for a moment, then bring it into view again.
    const settleUntil = performance.now() + 700;
    const follow = () => { measure(); if (performance.now() < settleUntil) frame = requestAnimationFrame(follow); };
    follow();
    // Only a menu entry needs it again: page content must stay where the lift (below) put it.
    const settled = window.setTimeout(() => { if (element.closest('aside, [role="dialog"]')) bringIntoView(); schedule(); }, 480);
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    observer?.observe(element);
    observer?.observe(document.body);
    return () => { cancelAnimationFrame(frame); window.clearTimeout(settled); window.removeEventListener('resize', schedule); window.removeEventListener('scroll', schedule, true); observer?.disconnect(); };
  }, [element, step.id]);

  // The card's height in each shape, read from invisible twins at the width each is shown at: deciding where it goes cannot depend on where it already is.
  const probeMounted = !finished && step.targets.length > 0;
  useEffect(() => {
    if (typeof ResizeObserver === 'undefined') return;
    const probes = PROBES.map((shape) => [shape, probeRefs.current[shape]] as const).filter((entry): entry is readonly [(typeof PROBES)[number], HTMLDivElement] => entry[1] !== null);
    if (probes.length === 0) return;
    const read = () => setHeights({ tall: probeRefs.current.tall?.offsetHeight ?? 0, dense: probeRefs.current.dense?.offsetHeight ?? 0, wide: probeRefs.current.wide?.offsetHeight ?? 0, mini: probeRefs.current.mini?.offsetHeight ?? 0, sheet: probeRefs.current.sheet?.offsetHeight ?? 0 });
    const observer = new ResizeObserver(read);
    probes.forEach(([, node]) => observer.observe(node));
    return () => observer.disconnect();
  }, [probeMounted]);

  const wide = view.width >= TOUR_MIN_SPOTLIGHT_WIDTH;
  const rect = phase === 'found' && view.stepId === step.id ? view.rect : null;
  const viewport = { width: view.width, height: view.height };
  const widths = { tall: SHAPE_WIDTH.tall, dense: SHAPE_WIDTH.dense, wide: Math.min(SHAPE_WIDTH.wide, view.width - 32), sheet: Math.min(576, view.width) };
  const padded = rect ? { top: rect.top - SPOT_PADDING, left: rect.left - SPOT_PADDING, width: rect.width + SPOT_PADDING * 2, height: rect.height + SPOT_PADDING * 2 } : null;
  const measured = heights.tall > 0 && heights.dense > 0 && heights.wide > 0 && heights.mini > 0 && heights.sheet > 0;
  // The first shape that stands beside the element without being wedged between the top and bottom of the window: the illustrated card when
  // the window is tall, a lower one when it is not, and the low wide card as the last resort before docking it under or over the element.
  const chosen = padded && wide && measured
    ? SHAPES.map((shape) => ({ shape, height: heights[shape], placement: computePlacement(padded, { width: widths[shape], height: heights[shape] }, viewport) })).find((c) => c.placement && (c.shape === 'wide' || c.height <= viewport.height * MAX_CARD_SHARE)) ?? null
    : null;
  const placement = chosen?.placement ?? null;
  const mode: Mode = finished ? 'finish'
    : step.targets.length === 0 ? 'hero'
    : phase === 'searching' || (phase === 'found' && (!rect || !measured)) ? 'wait'
    : placement ? 'spot'
    : wide ? 'dock' : 'sheet';
  const shown = mode !== 'wait';
  const shape: Shape = mode === 'spot' ? chosen!.shape : mode === 'dock' ? 'wide' : 'sheet';

  // A phone's panel sits at the bottom; it goes to the top when the lit element is in the lower half, and folds when it would cover it either way.
  const sheetPlan = ((): { at: 'top' | 'bottom'; folded: boolean } => {
    if (!padded) return { at: 'bottom', folded: false };
    const clearBottom = (h: number) => viewport.height - h >= padded.top + padded.height + 8;
    const clearTop = (h: number) => padded.top >= h + 8;
    const lowHalf = padded.top + padded.height / 2 > viewport.height * 0.55;
    if (expandedStep === step.id) return { at: lowHalf ? 'top' : 'bottom', folded: false };
    if (clearBottom(heights.sheet)) return { at: 'bottom', folded: false };
    if (clearTop(heights.sheet)) return { at: 'top', folded: false };
    if (clearBottom(heights.mini)) return { at: 'bottom', folded: true };
    if (clearTop(heights.mini)) return { at: 'top', folded: true };
    return { at: lowHalf ? 'top' : 'bottom', folded: true };
  })();
  // The explanation can sit over the lower part of the page (a wide element, a phone): page content is lifted to the top of the screen, which a
  // short page cannot do without room to scroll, so the page gets some, for the length of the step. Menu entries need none.
  const lifted = element !== null && !element.closest('aside, [role="dialog"]');
  useEffect(() => {
    if (!lifted) return;
    const previous = document.body.style.paddingBottom;
    document.body.style.paddingBottom = '70dvh';
    return () => { document.body.style.paddingBottom = previous; };
  }, [lifted]);
  const liftNeeded = lifted && (mode === 'dock' || (mode === 'sheet' && sheetPlan.at === 'bottom'));
  useEffect(() => {
    if (!liftNeeded || !element) return;
    const frame = requestAnimationFrame(() => {
      const top = element.getBoundingClientRect().top;
      if (top > 130 || top < 70) window.scrollBy({ top: top - 100, behavior: 'instant' as ScrollBehavior });
    });
    return () => cancelAnimationFrame(frame);
  }, [liftNeeded, element, step.id]);

  // A screen reader announces the step as the focus lands on its title (once the card is actually shown); the keyboard stays inside the tour.
  useEffect(() => { if (shown) titleRef.current?.focus({ preventScroll: true }); }, [step.id, shown, finished]);
  useEffect(() => {
    const previous = returnFocus.current;
    return () => { if (previous instanceof HTMLElement && document.contains(previous)) previous.focus({ preventScroll: true }); };
  }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === 'Escape') { event.preventDefault(); if (finished) onCloseFinish(true); else onQuit(); }
      else if (!finished && event.key === 'ArrowRight') { event.preventDefault(); onNext(); }
      else if (!finished && event.key === 'ArrowLeft') { event.preventDefault(); onPrevious(); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });
  const trapTab = (event: ReactKeyboardEvent) => {
    if (event.key !== 'Tab' || !dialogRef.current) return;
    const focusable = Array.from(dialogRef.current.querySelectorAll<HTMLElement>('button:not([disabled]), a[href]'));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const lastOne = focusable[focusable.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === titleRef.current)) { event.preventDefault(); lastOne.focus(); }
    else if (!event.shiftKey && document.activeElement === lastOne) { event.preventDefault(); first.focus(); }
  };

  const total = steps.length;
  const chapters = chaptersOf(steps, index);
  const canSkipChapter = steps[index + 1]?.chapter === step.chapter;
  const accent: TourAccent = finished ? 'emerald' : step.accent;

  const spot = rect && mode !== 'hero' && mode !== 'finish'
    ? { top: rect.top - SPOT_PADDING, left: rect.left - SPOT_PADDING, width: rect.width + SPOT_PADDING * 2, height: rect.height + SPOT_PADDING * 2, borderRadius: view.radius }
    : { top: view.height / 2, left: view.width / 2, width: 0, height: 0, borderRadius: 12 };
  const lit = spot.width > 0;

  // The wide card sits under (or over) the lit element, centred on the page's content area, never on top of it when it can be avoided.
  const contentLeft = wide ? SIDEBAR_WIDTH : 0;
  // Under or over the lit element, the full wide card when it fits there; when only a folded one does, that one (the person can open it: it then
  // covers part of the page, by their choice). Beside the element it is always the full card.
  const dockFull = computeDock(padded, heights.wide, viewport);
  const dockFolded = computeDock(padded, heights.mini, viewport);
  const dockFoldedUp = mode === 'dock' && expandedStep !== step.id && !dockFull.clear && dockFolded.clear;
  const dock = dockFoldedUp ? dockFolded : dockFull;
  const folded = mode === 'dock' ? dockFoldedUp : mode === 'sheet' ? sheetPlan.folded : false;
  const cardStyle: CSSProperties = mode === 'spot' ? { top: placement!.top, left: placement!.left, width: widths[chosen!.shape as (typeof SHAPES)[number]] }
    : mode === 'hero' || mode === 'finish' ? { inset: 0, margin: 'auto', width: 'min(500px, calc(100vw - 2rem))', height: 'fit-content' }
    : mode === 'dock' ? { top: dock.top, left: Math.max(16, contentLeft + (view.width - contentLeft - widths.wide) / 2), width: widths.wide }
    : mode === 'sheet' ? (sheetPlan.at === 'top' ? { left: 0, right: 0, top: 0 } : { left: 0, right: 0, bottom: 0 })
    : { top: 0, left: 0, width: SHAPE_WIDTH.tall, visibility: 'hidden' };

  // `probe`: false for the real card; a shape name for the invisible twins that measure the shapes the card can take.
  const cardFor = (probe: false | (typeof PROBES)[number]) => (
    mode === 'finish' && !probe ? (
      <FinishCard steps={steps} chapters={chapters} titleRef={titleRef} onClose={onCloseFinish} onReplay={onReplay} />
    ) : step.targets.length === 0 && !probe ? (
      <WelcomeCard step={step} total={total} titleRef={titleRef} onStart={onNext} onLater={onQuit} />
    ) : (
      <StepCard step={step} index={index} total={total} chapters={chapters} canSkipChapter={canSkipChapter} probe={probe !== false} variant={probe === 'mini' ? (narrowScreen ? 'sheet' : 'wide') : probe === 'sheet' ? 'sheet' : probe || shape} folded={probe === 'mini' || (!probe && folded)} onUnfold={() => setExpandedStep(step.id)} titleRef={probe ? undefined : titleRef} onNext={onNext} onPrevious={onPrevious} onQuit={onQuit} onSkipChapter={onSkipChapter} onJump={onJump} />
    )
  );

  return (
    <div className="fixed inset-0 z-[100]" style={vars(accent)} onKeyDown={trapTab}>
      {/* Swallows clicks: the page stays as it is until the visit is over or left. */}
      <div aria-hidden className="absolute inset-0" />
      {/* The dimming is the huge shadow of the hole left around the lit element, so the element itself stays untouched. */}
      <div
        aria-hidden
        className="pt-fade pointer-events-none absolute transition-[top,left,width,height,border-radius] duration-[420ms] ease-[var(--lx-ease)] motion-reduce:transition-none"
        style={{ ...spot, boxShadow: '0 0 0 100vmax rgba(15, 23, 42, 0.62)' }}
      >
        <span className={`absolute -inset-px transition-opacity duration-300 motion-reduce:transition-none ${lit ? 'opacity-100' : 'opacity-0'}`} style={{ borderRadius: 'inherit', border: '2px solid var(--ta)', boxShadow: '0 0 0 4px color-mix(in srgb, var(--ta) 22%, transparent), 0 0 34px color-mix(in srgb, var(--ta) 55%, transparent)' }} />
        {lit && <span className="pt-ping absolute -inset-px" style={{ borderRadius: 'inherit', border: '2px solid var(--ta)' }} />}
      </div>
      {mode === 'wait' && <div aria-hidden className="absolute inset-x-0 top-0 h-1 overflow-hidden"><div className="pt-load h-full w-1/3 rounded-full" style={{ background: 'linear-gradient(90deg, transparent, var(--ta), transparent)' }} /></div>}

      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-tour-title"
        aria-describedby="product-tour-purpose"
        aria-hidden={mode === 'wait' ? true : undefined}
        // Re-created for each step, and again when the card leaves its waiting state: it appears in place (with its entrance), never sliding in from elsewhere.
        key={`${step.id}-${finished ? 'end' : 'step'}-${mode === 'wait' ? 'waiting' : 'shown'}`}
        className={`pt-rise absolute flex flex-col border border-slate-200/80 bg-white text-slate-900 shadow-[0_30px_80px_-20px_rgba(15,23,42,0.55)] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 ${mode === 'sheet' ? `mx-auto w-full max-w-xl ${sheetPlan.at === 'top' ? 'rounded-b-3xl' : 'rounded-t-3xl pb-[env(safe-area-inset-bottom)]'}` : 'rounded-3xl'}`}
        style={{ ...cardStyle, maxHeight: mode === 'sheet' ? '86dvh' : 'calc(100dvh - 24px)' }}
      >
        {mode === 'spot' && placement && <Pointer side={placement.side} offset={placement.pointer} />}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[inherit]">{cardFor(false)}</div>
      </div>

      {/* Invisible twins of the card, only to know its height in each shape, at the width it is shown at. */}
      {probeMounted && PROBES.map((probeShape) => (
        <div key={probeShape} ref={(node) => { probeRefs.current[probeShape] = node; }} aria-hidden inert className="pointer-events-none invisible fixed -left-[9999px] top-0 flex flex-col" style={{ width: probeShape === 'mini' ? (narrowScreen ? widths.sheet : widths.wide) : widths[probeShape], ...vars(step.accent) }}>{cardFor(probeShape)}</div>
      ))}
    </div>
  );
}

function Pointer({ side, offset }: { side: 'right' | 'left' | 'bottom' | 'top'; offset: number }) {
  const common = 'absolute z-10 h-3.5 w-3.5 rotate-45 bg-white dark:bg-slate-900 border-slate-200/80 dark:border-slate-700';
  if (side === 'right') return <span aria-hidden className={`${common} -left-[7px] border-b border-l`} style={{ top: offset - 7 }} />;
  if (side === 'left') return <span aria-hidden className={`${common} -right-[7px] border-r border-t`} style={{ top: offset - 7 }} />;
  if (side === 'bottom') return <span aria-hidden className={`${common} -top-[7px] border-l border-t`} style={{ left: offset - 7 }} />;
  return <span aria-hidden className={`${common} -bottom-[7px] border-b border-r`} style={{ left: offset - 7 }} />;
}

/* ─── Pieces of the cards ───────────────────────────────────────────────────────────────────────────────────────────── */

const GRADIENT = 'linear-gradient(135deg, var(--tf), var(--tt))';
const TINT = (percent: number) => `color-mix(in srgb, var(--ta) ${percent}%, transparent)`;

/** The colourful header: a gradient, soft drifting light, and the icons of what the step is about floating around its main one. `slim` is the
 * low version for short windows. */
function Band({ step, size = 'regular', children }: { step: TourStep; size?: 'tall' | 'regular' | 'slim'; children?: React.ReactNode }) {
  const Icon = step.icon;
  const [A, B, C] = step.sparks;
  const tall = size === 'tall';
  const slim = size === 'slim';
  return (
    <div className={`relative shrink-0 overflow-hidden text-white ${tall ? 'h-[150px]' : slim ? 'h-[64px]' : 'h-[92px]'}`} style={{ background: GRADIENT }}>
      <span aria-hidden className="pt-drift absolute -right-8 -top-10 h-36 w-36 rounded-full bg-white/20 blur-2xl" />
      <span aria-hidden className="pt-drift absolute -bottom-12 left-1/3 h-28 w-28 rounded-full bg-black/15 blur-2xl [animation-delay:-4s]" />
      <span aria-hidden className="absolute inset-0 opacity-60" style={{ backgroundImage: 'radial-gradient(rgba(255,255,255,0.28) 1px, transparent 1.3px)', backgroundSize: '14px 14px', maskImage: 'linear-gradient(100deg, transparent 25%, black)', WebkitMaskImage: 'linear-gradient(100deg, transparent 25%, black)' }} />
      <span aria-hidden className={`pt-float absolute flex items-center justify-center rounded-2xl bg-white/20 shadow-lg shadow-black/10 ring-1 ring-white/40 backdrop-blur ${tall ? 'right-[72px] top-6 h-14 w-14' : slim ? 'right-[70px] top-3 h-9 w-9' : 'right-[96px] top-3.5 h-10 w-10'}`} style={{ ['--pt-r' as string]: '6deg' }}><A size={tall ? 26 : slim ? 17 : 19} /></span>
      <span aria-hidden className={`pt-float absolute flex items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30 backdrop-blur [animation-delay:-1.6s] ${tall ? 'right-6 top-[78px] h-11 w-11' : slim ? 'right-[118px] top-[30px] h-7 w-7' : 'right-[58px] top-[50px] h-8 w-8'}`} style={{ ['--pt-r' as string]: '-8deg' }}><B size={tall ? 20 : slim ? 13 : 15} /></span>
      {!slim && <span aria-hidden className={`pt-float absolute flex items-center justify-center rounded-lg bg-white/15 ring-1 ring-white/30 backdrop-blur [animation-delay:-3.2s] ${tall ? 'right-[150px] top-[88px] h-9 w-9' : 'right-[152px] top-[56px] h-7 w-7'}`} style={{ ['--pt-r' as string]: '10deg' }}><C size={tall ? 17 : 13} /></span>}
      <span aria-hidden className={`pt-pop absolute flex items-center justify-center rounded-2xl bg-white shadow-xl shadow-black/20 ${tall ? 'bottom-5 left-5 h-16 w-16' : slim ? 'bottom-3 left-5 h-11 w-11' : 'bottom-4 left-5 h-12 w-12'}`} style={{ color: 'var(--ts)' }}><Icon size={tall ? 30 : slim ? 21 : 24} /></span>
      {children}
    </div>
  );
}

function CloseButton({ onClick, label, disabled }: { onClick: () => void; label: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} className="absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-xl bg-black/15 text-white outline-none backdrop-blur transition-colors hover:bg-black/30 focus-visible:ring-2 focus-visible:ring-white">
      <X size={17} aria-hidden />
    </button>
  );
}

const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold text-white outline-none transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_10px_24px_-8px_var(--ta)] focus-visible:ring-4 focus-visible:ring-[color-mix(in_srgb,var(--ta)_40%,transparent)] disabled:pointer-events-none motion-reduce:transition-none motion-reduce:hover:translate-y-0';
const ghostClass = 'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-slate-600 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[var(--ta)] disabled:invisible dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white';

/** One thin segment per chapter, as wide as its steps are many, filling as the visit goes through it. Each one is a way to jump to that chapter. */
function ChapterBar({ chapters, probe, onJump }: { chapters: ChapterProgress[]; probe: boolean; onJump: (index: number) => void }) {
  const t = useT();
  return (
    <ol className="flex gap-1.5" aria-label={t('Chapitres de la visite')}>
      {chapters.map((chapter) => {
        const done = chapter.reached === chapter.count;
        const current = chapter.reached > 0 && !done;
        return (
          <li key={chapter.id} className="min-w-0" style={{ flex: `${chapter.count} 1 0%`, minWidth: 24 }}>
            <button type="button" disabled={probe} onClick={() => onJump(chapter.first)} title={t(chapter.label)} aria-label={done ? t('Aller au chapitre « {chapter} » (vu)', { chapter: t(chapter.label) }) : t('Aller au chapitre « {chapter} »', { chapter: t(chapter.label) })} aria-current={current ? 'step' : undefined} className="group flex h-6 w-full items-center outline-none">
              <span className="relative block h-1.5 w-full overflow-hidden rounded-full bg-slate-200 transition-[height] group-hover:h-2 group-focus-visible:h-2 group-focus-visible:ring-2 group-focus-visible:ring-[var(--ta)] motion-reduce:transition-none dark:bg-slate-700">
                <span className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-500 ease-[var(--lx-ease)] motion-reduce:transition-none" style={{ width: `${(chapter.reached / chapter.count) * 100}%`, background: `linear-gradient(90deg, ${ACCENTS[chapter.accent].from}, ${ACCENTS[chapter.accent].to})` }} />
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function StepCard({ step, index, total, chapters, canSkipChapter, probe, variant, folded, onUnfold, titleRef, onNext, onPrevious, onQuit, onSkipChapter, onJump }: {
  step: TourStep; index: number; total: number; chapters: ChapterProgress[]; canSkipChapter: boolean; probe: boolean;
  /** `tall`: coloured header with floating icons. `dense`: the same, lower, for short windows. `wide`: low card in two columns. `sheet`: a phone's panel. */
  variant: 'tall' | 'dense' | 'wide' | 'sheet';
  /** The wide card folded to its title and explanation, with a button to open the rest. */
  folded: boolean; onUnfold: () => void;
  titleRef?: React.Ref<HTMLHeadingElement>; onNext: () => void; onPrevious: () => void; onQuit: () => void; onSkipChapter: () => void; onJump: (index: number) => void;
}) {
  const t = useT();
  const last = index === total - 1;
  const Icon = step.icon;
  const compact = variant === 'wide' || variant === 'sheet';
  const wide = variant === 'wide';
  const dense = variant === 'dense';
  // A phone's panel: the back button keeps only its arrow, so that the three actions fit on one line.
  const narrow = variant === 'sheet';
  const title = <h2 id={probe ? undefined : 'product-tour-title'} ref={titleRef} tabIndex={probe ? undefined : -1} className={`font-bold leading-tight tracking-tight text-slate-950 outline-none dark:text-white ${compact ? 'text-lg' : dense ? 'text-[19px]' : 'text-[21px]'}`}>{t(step.title)}</h2>;
  const counter = <span aria-label={t('Étape {n} sur {total}', { n: index + 1, total })}><span aria-hidden>{index + 1} / {total}</span></span>;
  const pointsList = (
    <div>
      <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t('Ce que vous pouvez faire')}</p>
      <ul className={`mt-2 ${dense ? 'space-y-1.5' : 'space-y-2'}`}>
        {step.points.map((point, i) => (
          <li key={point} className={`pt-item flex items-start gap-2.5 leading-[1.5] text-slate-700 dark:text-slate-200 ${dense ? 'text-[13px]' : 'text-[13.5px]'}`} style={{ animationDelay: `${140 + i * 90}ms` }}>
            <span aria-hidden className="mt-0.5 flex h-[18px] w-[18px] shrink-0 items-center justify-center rounded-full text-white" style={{ background: GRADIENT }}><Check size={11} strokeWidth={3.2} /></span>
            <span>{t(point)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
  const benefit = (
    <div className={`pt-item flex items-start gap-3 rounded-2xl ${dense ? 'p-3' : 'p-3.5'}`} style={{ background: TINT(10), boxShadow: `inset 0 0 0 1px ${TINT(22)}`, animationDelay: `${160 + step.points.length * 90}ms` }}>
      <span aria-hidden className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: 'var(--ts)' }}><Lightbulb size={15} /></span>
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-700 dark:text-slate-100">{t('Pourquoi c’est utile')}</p>
        <p className={`mt-0.5 leading-[1.5] text-slate-700 dark:text-slate-200 ${dense ? 'text-[13px]' : 'text-[13.5px]'}`}>{t(step.benefit)}</p>
      </div>
    </div>
  );
  return (
    <>
      {compact ? (
        <>
          <div aria-hidden className="h-1.5 shrink-0" style={{ background: GRADIENT }} />
          <div className="flex shrink-0 items-center gap-3 px-5 pb-1 pt-4">
            <span aria-hidden className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md" style={{ background: GRADIENT }}><Icon size={22} /></span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t(CHAPTERS[step.chapter].label)} · {counter}</p>
              {title}
            </div>
            <button type="button" onClick={onQuit} disabled={probe} aria-label={t('Quitter la visite guidée')} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-400 outline-none hover:bg-slate-100 hover:text-slate-700 focus-visible:ring-2 focus-visible:ring-[var(--ta)] dark:hover:bg-slate-800 dark:hover:text-slate-200"><X size={17} aria-hidden /></button>
          </div>
        </>
      ) : (
        <Band step={step} size={dense ? 'slim' : 'regular'}>
          <div className={`absolute inset-y-0 flex flex-col justify-center ${dense ? 'left-[76px] right-[170px]' : 'left-[84px] right-[200px]'}`}>
            <p className="truncate text-[11px] font-bold uppercase tracking-[0.14em] text-white/90">{t(CHAPTERS[step.chapter].label)}</p>
            <p className="mt-0.5 text-xs font-medium text-white/80">{counter}</p>
          </div>
          <CloseButton onClick={onQuit} label={t('Quitter la visite guidée')} disabled={probe} />
        </Band>
      )}

      <div className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-6 pb-2 ${compact ? 'pt-2' : dense ? 'pt-4' : 'pt-5'}`}>
        {!compact && title}
        <p id={probe ? undefined : 'product-tour-purpose'} className={`leading-6 text-slate-600 dark:text-slate-300 ${dense ? 'text-[14px]' : 'text-[14.5px]'} ${compact ? '' : 'mt-1.5'}`}>{t(step.purpose)}</p>
        {compact && folded ? (
          <button type="button" onClick={onUnfold} disabled={probe} aria-expanded="false" className="mt-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg text-[13px] font-semibold outline-none hover:underline focus-visible:ring-2 focus-visible:ring-[var(--ta)]" style={{ color: 'var(--ts)' }}><ChevronDown size={15} aria-hidden />{t('Voir ce que vous pouvez faire')}</button>
        ) : wide ? (
          <div className="mt-3 grid grid-cols-2 items-start gap-5">{pointsList}{benefit}</div>
        ) : (
          <><div className={dense ? 'mt-3' : 'mt-4'}>{pointsList}</div><div className={dense ? 'mt-3' : 'mt-4'}>{benefit}</div></>
        )}
      </div>

      <div className={`shrink-0 px-6 pt-2 ${dense ? 'pb-3' : 'pb-4'}`}>
        <ChapterBar chapters={chapters} probe={probe} onJump={onJump} />
        <div className="mt-1 flex items-center justify-between gap-2">
          <button type="button" onClick={onPrevious} disabled={probe || index === 0} aria-label={t('Précédent')} className={`${ghostClass} whitespace-nowrap ${narrow ? '-ml-2 min-w-11' : '-ml-3'}`}><ArrowLeft size={15} aria-hidden />{narrow ? null : t('Précédent')}</button>
          <div className="flex items-center gap-1">
            {canSkipChapter && <button type="button" onClick={onSkipChapter} disabled={probe} title={t('Passer le reste de ce chapitre')} aria-label={t('Passer ce chapitre')} className={`${ghostClass} whitespace-nowrap text-[13px] font-medium`}><SkipForward size={14} aria-hidden />{wide ? t('Passer ce chapitre') : t('Passer')}</button>}
            <button type="button" onClick={onNext} disabled={probe} className={`${primaryClass} whitespace-nowrap`} style={{ background: 'var(--ts)' }}>{last ? t('Terminer la visite') : t('J’ai compris')}{last ? <Check size={16} aria-hidden /> : <ArrowRight size={16} aria-hidden />}</button>
          </div>
        </div>
      </div>
    </>
  );
}

const CYCLE: Array<{ label: string; chapter: 'simulate' | 'train' | 'measure' | 'start' }> = [
  { label: tx('Simuler'), chapter: 'simulate' }, { label: tx('Former'), chapter: 'train' }, { label: tx('Mesurer'), chapter: 'measure' }, { label: tx('Recommencer'), chapter: 'start' },
];

function WelcomeCard({ step, total, titleRef, onStart, onLater }: { step: TourStep; total: number; titleRef: React.Ref<HTMLHeadingElement>; onStart: () => void; onLater: () => void }) {
  const t = useT();
  const minutes = Math.max(2, Math.round(total * 0.25));
  return (
    <>
      <Band step={step} size="tall">
        <CloseButton onClick={onLater} label={t('Fermer la visite guidée')} />
      </Band>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-3 pt-6 text-center">
        <h2 id="product-tour-title" ref={titleRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 outline-none dark:text-white">{t(step.title)}</h2>
        <p id="product-tour-purpose" className="mx-auto mt-2.5 max-w-md text-[14.5px] leading-6 text-slate-600 dark:text-slate-300">{t(step.purpose)}</p>
        <ol aria-label={t('Le cycle de Humely')} className="mt-5 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-2">
          {CYCLE.map((item, i) => (
            <li key={item.label} className="pt-item flex items-center gap-1.5" style={{ animationDelay: `${180 + i * 120}ms` }}>
              <span className="rounded-full px-3 py-1.5 text-[13px] font-semibold text-white shadow-sm" style={{ background: `linear-gradient(135deg, ${ACCENTS[CHAPTERS[item.chapter].accent].from}, ${ACCENTS[CHAPTERS[item.chapter].accent].to})` }}>{t(item.label)}</span>
              {i < CYCLE.length - 1 && <ArrowRight size={14} aria-hidden className="text-slate-300 dark:text-slate-600" />}
            </li>
          ))}
        </ol>
        <p className="mt-5 text-[13px] text-slate-500 dark:text-slate-400">{t('{total} étapes · environ {minutes} minutes · à votre rythme, avec la possibilité de passer un chapitre', { total, minutes })}</p>
      </div>
      <div className="flex shrink-0 items-center justify-center gap-2 px-7 pb-6 pt-3">
        <button type="button" onClick={onLater} className={ghostClass}>{t('Plus tard')}</button>
        <button type="button" onClick={onStart} className={primaryClass} style={{ background: 'var(--ts)' }}>{t('Commencer la visite')}<ArrowRight size={16} aria-hidden /></button>
      </div>
    </>
  );
}

const CONFETTI = Array.from({ length: 30 }, (_, i) => {
  const angle = (i / 30) * Math.PI * 2 + (i % 3) * 0.2;
  const distance = 110 + ((i * 37) % 9) * 22;
  return { dx: Math.round(Math.cos(angle) * distance), dy: Math.round(Math.sin(angle) * distance * 0.8 + 70), rot: `${(i % 2 ? 1 : -1) * (180 + ((i * 53) % 360))}deg`, delay: (i % 6) * 40, color: Object.values(ACCENTS)[i % 9].ring, round: i % 3 === 0 };
});

function FinishCard({ steps, chapters, titleRef, onClose, onReplay }: { steps: TourStep[]; chapters: ChapterProgress[]; titleRef: React.Ref<HTMLHeadingElement>; onClose: (goHome: boolean) => void; onReplay: () => void }) {
  const t = useT();
  // tx() keeps the literal type of each text: the list is typed as plain strings, then filled only with the steps the tour really showed.
  const suggestions: Array<{ href: string; title: string; hint: string }> = [
    ...(steps.some((s) => s.id === 'people') ? [{ href: '/employees', title: tx('Ajouter vos employés'), hint: tx('Sans eux, aucune simulation ne peut partir.') }] : []),
    ...(steps.some((s) => s.id === 'campaigns') ? [{ href: '/campaigns', title: tx('Préparer votre première campagne'), hint: tx('Elle ne part que lorsque vous la lancez.') }] : []),
  ];
  const band: TourStep = { id: 'finish', chapter: 'manage', accent: 'emerald', title: '', purpose: '', points: [], benefit: '', icon: PartyPopper, sparks: [Check, Compass, Lightbulb], targets: [] };
  return (
    <>
      <Band step={band} size="tall">
        <div aria-hidden className="pointer-events-none absolute left-1/2 top-16">
          {CONFETTI.map((piece, i) => (
            <span key={i} className={`pt-confetti absolute block ${piece.round ? 'h-2 w-2 rounded-full' : 'h-1.5 w-3 rounded-[2px]'}`} style={{ background: piece.color, ['--dx' as string]: `${piece.dx}px`, ['--dy' as string]: `${piece.dy}px`, ['--rot' as string]: piece.rot, animationDelay: `${piece.delay}ms` }} />
          ))}
        </div>
        <CloseButton onClick={() => onClose(true)} label={t('Fermer')} />
      </Band>
      <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-3 pt-6 text-center">
        <h2 id="product-tour-title" ref={titleRef} tabIndex={-1} className="text-2xl font-bold tracking-tight text-slate-950 outline-none dark:text-white">{t('Vous avez fait le tour !')}</h2>
        <p id="product-tour-purpose" className="mx-auto mt-2.5 max-w-md text-[14.5px] leading-6 text-slate-600 dark:text-slate-300">{t('Vous savez maintenant où trouver chaque outil. Le centre d’aide et l’assistant restent à portée de main si vous hésitez.')}</p>
        <ul aria-label={t('Chapitres parcourus')} className="mt-4 flex flex-wrap justify-center gap-1.5">
          {chapters.map((chapter, i) => (
            <li key={chapter.id} className="pt-item inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:bg-slate-800 dark:text-slate-200" style={{ animationDelay: `${200 + i * 70}ms` }}><Check size={12} aria-hidden strokeWidth={3} className="text-emerald-600 dark:text-emerald-400" />{t(chapter.label)}</li>
          ))}
        </ul>
        {suggestions.length > 0 && (
          <div className="mt-5 text-left">
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">{t('Pour bien commencer')}</p>
            <ul className="mt-2 space-y-2">
              {suggestions.map((s) => (
                <li key={s.href}>
                  <Link href={s.href} onClick={() => onClose(false)} className="group flex items-center gap-3 rounded-2xl border border-slate-200 p-3 outline-none transition-colors hover:border-[var(--ta)] hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-[var(--ta)] dark:border-slate-700 dark:hover:bg-slate-800">
                    <span className="min-w-0 flex-1"><span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{t(s.title)}</span><span className="block text-xs text-slate-500 dark:text-slate-400">{t(s.hint)}</span></span>
                    <ArrowRight size={16} aria-hidden className="shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex shrink-0 items-center justify-center gap-2 px-7 pb-6 pt-3">
        <button type="button" onClick={onReplay} className={ghostClass}><RotateCcw size={15} aria-hidden />{t('Revoir la visite')}</button>
        <button type="button" onClick={() => onClose(true)} className={primaryClass} style={{ background: 'var(--ts)' }}>{t('Terminer')}<Check size={16} aria-hidden /></button>
      </div>
    </>
  );
}
