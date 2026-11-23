"use client";

import { ArrowLeft, ChevronDown } from 'lucide-react';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { PlayerWidth } from '../../lib/course-flow';
import { HumelyLogo } from '../brand/HumelyLogo';
import { OrgBrand, type PublicBranding } from '../brand/OrgBrand';

export type PlayerSegment = { title: string; fill: number };

const WIDTH: Record<PlayerWidth, string> = { reading: 'max-w-[42rem]', wide: 'max-w-5xl' };

/** The thin bar of progress: one segment per section (a one-section course is one plain bar), each filled in proportion to how far through it the learner is. Solid colour, decorative —
 * the counter in the footer says the same thing in words. */
function ProgressBar({ segments, className = '' }: { segments: PlayerSegment[]; className?: string }) {
  return (
    <div aria-hidden className={`flex gap-px bg-slate-200 dark:bg-slate-800 ${className}`}>
      {segments.map((s, i) => (
        <span key={i} title={s.title} className="h-full min-w-[14px] flex-1 overflow-hidden bg-slate-100 dark:bg-slate-800">
          <span className="block h-full bg-violet-600 transition-[width] duration-500 ease-out motion-reduce:transition-none dark:bg-violet-400" style={{ width: `${Math.max(0, Math.min(100, Math.round(s.fill * 100)))}%` }} />
        </span>
      ))}
    </div>
  );
}

/**
 * The full-screen frame of a course (used by the studio's preview AND the real learner player, so they can never look different): a quiet header (who, what, the way out),
 * the thin progress bar, the content read in a column of a controlled width, and the navigation footer that is always on screen.
 *
 * The content scrolls on its own, between header and footer, so "Suivant" never leaves the screen however long a content is; when there is more below, a soft fade and a
 * "Suite" cue say so. A short content is centred in the space, a long one starts at the top. `itemKey` re-triggers a light entrance on every content change (a still page
 * feels static; a slight motion reads as forward progress — skipped under prefers-reduced-motion, see globals.css) and brings the reader back to the top.
 */
export function PlayerShell({
  title,
  eyebrow,
  banner,
  footer,
  children,
  segments,
  itemKey,
  branding,
  immersive = false,
  width = 'reading',
  exit,
  announcement,
}: {
  /** The organisation's name and logo (learner player): shown instead of the Humely logo alone. */
  branding?: PublicBranding | null;
  title: string;
  eyebrow?: string;
  banner?: React.ReactNode;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** One entry per section — a single bar, split into as many segments as there are sections, each filled (0..1)
   * proportionally to progress through that section. Omit while there is nothing meaningful to show (loading, intro,
   * done screens). A one-section course still gets one segment, so the bar always reflects real progress. */
  segments?: PlayerSegment[];
  itemKey?: string | number;
  /** The content owns the whole window (Humely Mail): no brand header and no column around it — only a hairline of progress above, the
   * optional banner, and the navigation footer below. The content itself must fill its height (`h-full`). */
  immersive?: boolean;
  /** How wide a column the content is read in (see lib/course-flow.ts `playerWidthOf`). */
  width?: PlayerWidth;
  /** The way out of the player (the studio's preview: back to the editor). */
  exit?: { href: string; label: string };
  /** Said politely to screen readers each time the content changes ("Contenu 3 sur 12"). */
  announcement?: string;
}) {
  const scroller = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const measure = useCallback(() => {
    const el = scroller.current;
    if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 24);
  }, []);

  // Every content starts at the top; whether there is more below is worked out once it has been laid out, and again whenever its size changes.
  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
    const frame = requestAnimationFrame(measure);
    const el = scroller.current;
    const observer = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null;
    if (el && observer) { observer.observe(el); if (el.firstElementChild) observer.observe(el.firstElementChild); }
    return () => { cancelAnimationFrame(frame); observer?.disconnect(); };
  }, [itemKey, measure]);

  const live = <p className="sr-only" role="status" aria-live="polite">{announcement}</p>;

  if (immersive) {
    return (
      <div className="flex h-dvh flex-col overflow-hidden bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        {segments && segments.length > 0 && <ProgressBar segments={segments} className="h-1 shrink-0" />}
        {banner}
        {live}
        <main className="min-h-0 flex-1">
          <div key={itemKey} className="lx-rise h-full">{children}</div>
        </main>
        {footer && <footer className="shrink-0 border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950"><div className="px-4 py-3 sm:px-6">{footer}</div></footer>}
      </div>
    );
  }

  return (
    <div className="flex h-dvh flex-col bg-white text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="shrink-0 bg-white dark:bg-slate-950">
        <div className="flex h-14 items-center gap-3 px-4 sm:gap-4 sm:px-6">
          <div className="shrink-0">{branding?.name ? <OrgBrand branding={branding} product="Formation" compact /> : <><HumelyLogo height={24} priority className="dark:hidden" /><HumelyLogo height={24} variant="white" className="hidden dark:block" /></>}</div>
          <span aria-hidden className="hidden h-5 w-px shrink-0 bg-slate-200 dark:bg-slate-700 sm:block" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight text-slate-900 dark:text-slate-100">{title}</p>
            {eyebrow && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{eyebrow}</p>}
          </div>
          {exit && (
            <Link href={exit.href} className="inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-sm font-medium text-slate-600 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100">
              <ArrowLeft size={15} aria-hidden /><span className="max-sm:sr-only">{exit.label}</span>
            </Link>
          )}
        </div>
        {segments && segments.length > 0 ? <ProgressBar segments={segments} className="h-[3px]" /> : <div aria-hidden className="h-px bg-slate-200 dark:bg-slate-800" />}
      </header>
      {banner}
      {live}
      <div className="relative min-h-0 flex-1">
        <main ref={scroller} onScroll={measure} className="absolute inset-0 overflow-y-auto overscroll-contain">
          <div className="flex min-h-full">
            <div key={itemKey} className={`lx-rise m-auto w-full ${WIDTH[width]} px-5 py-7 sm:px-8 sm:py-14`}>
              {children}
            </div>
          </div>
        </main>
        {more && (
          <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 flex h-12 items-end justify-end bg-gradient-to-t from-white to-transparent px-4 pb-2 dark:from-slate-950 sm:h-16 sm:justify-center sm:pb-3">
            <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-600 shadow-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">Suite<ChevronDown size={13} aria-hidden /></span>
          </div>
        )}
      </div>
      {footer && (
        <footer className="shrink-0 border-t border-slate-200 bg-white pb-[env(safe-area-inset-bottom)] dark:border-slate-800 dark:bg-slate-950">
          <div className={`mx-auto w-full ${WIDTH[width]} px-4 py-3 sm:px-8 sm:py-4`}>{footer}</div>
        </footer>
      )}
    </div>
  );
}

export const playerButton = {
  // Ghost: lighter than a full button, since "go back" is the secondary path, never competing visually with "next".
  back: 'inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-medium text-slate-600 outline-none transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:text-slate-300 disabled:hover:bg-transparent motion-reduce:transition-none dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-slate-100 dark:disabled:text-slate-600',
  // The one coloured, "forward" action on the page. Disabled is a flat grey (not a faded violet): it must read as "not yet", not as "pale".
  next: 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500 disabled:hover:bg-slate-200 motion-reduce:transition-none dark:focus-visible:ring-offset-slate-950 dark:disabled:bg-slate-800 dark:disabled:text-slate-500',
  // A calm, neutral secondary action ("recommencer" / "réinitialiser") — never competing with the primary button.
  reset: 'inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800',
};
