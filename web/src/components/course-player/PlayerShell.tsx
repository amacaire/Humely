"use client";

import { HumelyLogo } from '../brand/HumelyLogo';
import { OrgBrand, type PublicBranding } from '../brand/OrgBrand';

export type PlayerSegment = { title: string; fill: number };

/**
 * The full-screen frame of a course (used by the studio's preview AND the real learner player, so they can never look
 * different): brand header, ONE progress bar, the content in an elevated card, and a footer with the navigation.
 * `itemKey` re-triggers the card's entrance animation on every item change — a still page feels static; a slight
 * motion on each step reads as forward progress (skipped under prefers-reduced-motion, see globals.css).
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
  /** The content owns the whole window (Humely Mail): no brand header and no card around it — only a hairline of progress above, the
   * optional banner, and the navigation footer below. The content itself must fill its height (`h-full`). */
  immersive?: boolean;
}) {
  return (
    <div className={`flex flex-col text-slate-900 dark:text-slate-100 ${immersive ? 'h-dvh overflow-hidden bg-white dark:bg-slate-900' : 'min-h-screen bg-gradient-to-b from-violet-50/60 via-white to-white'}`}>
      {immersive && segments && segments.length > 0 && (
        <div className="flex shrink-0 gap-px bg-slate-200 dark:bg-slate-700" role="presentation">
          {segments.map((s, i) => (
            <span key={i} title={s.title} aria-hidden className="h-1 min-w-[14px] flex-1 overflow-hidden bg-slate-200 dark:bg-slate-700">
              <span className="block h-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-[width] duration-500 ease-out motion-reduce:transition-none" style={{ width: `${Math.max(0, Math.min(100, Math.round(s.fill * 100)))}%` }} />
            </span>
          ))}
        </div>
      )}
      {!immersive && <header className="sticky top-0 z-10 shrink-0 border-b border-slate-200/70 dark:border-slate-800 bg-white/85 dark:bg-slate-900 backdrop-blur supports-[backdrop-filter]:bg-white/70 dark:bg-slate-900">
        <div className="flex h-16 items-center justify-between gap-4 px-5">
          {branding?.name ? <OrgBrand branding={branding} product="Formation" compact /> : <HumelyLogo height={28} priority />}
          <div className="min-w-0 text-right">
            <p className="truncate text-sm font-bold leading-tight text-slate-900 dark:text-slate-100">{title}</p>
            {eyebrow && <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-violet-500">{eyebrow}</p>}
          </div>
        </div>
        {segments && segments.length > 0 && (
          <div className="flex items-center gap-1.5 px-5 pb-3" role="presentation">
            {segments.map((s, i) => (
              <span key={i} title={s.title} aria-hidden className="h-1.5 min-w-[14px] flex-1 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
                <span
                  className="block h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500 transition-[width] duration-500 ease-out motion-reduce:transition-none"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round(s.fill * 100)))}%` }}
                />
              </span>
            ))}
          </div>
        )}
      </header>}
      {banner}
      {immersive ? (
        <main className="min-h-0 flex-1">
          <div key={itemKey} className="lx-rise h-full">{children}</div>
        </main>
      ) : (
        <main className="flex-1 overflow-y-auto px-4 py-8 sm:px-6 sm:py-12">
          <div key={itemKey} className="lx-rise mx-auto w-full max-w-5xl rounded-3xl border border-slate-200/70 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 shadow-[0_2px_16px_rgba(15,23,42,0.05)] sm:p-10">
            {children}
          </div>
        </main>
      )}
      {footer && (
        <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900 px-5 py-4 backdrop-blur supports-[backdrop-filter]:bg-white/75 dark:bg-slate-900">
          {footer}
        </footer>
      )}
    </div>
  );
}

export const playerButton = {
  // Ghost: lighter than a full button, since "go back" is the secondary path, never competing visually with "next".
  back: 'inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold text-slate-500 dark:text-slate-400 outline-none transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-800 dark:hover:text-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:text-slate-300 dark:disabled:text-slate-600 disabled:hover:bg-transparent motion-reduce:transition-none',
  // The one colored, "forward" action on the page — a gradient pill instead of flat black, so moving through the course feels rewarding.
  next: 'inline-flex min-h-10 items-center gap-2 rounded-full bg-gradient-to-r from-violet-600 to-indigo-600 px-5 text-sm font-semibold text-white shadow-md shadow-violet-900/25 outline-none transition-[filter] duration-150 hover:brightness-110 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:opacity-40 disabled:hover:brightness-100 motion-reduce:transition-none',
  // A calm, neutral secondary action ("recommencer" / "réinitialiser") — never competing with the primary gradient button.
  reset: 'inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 text-sm font-semibold text-slate-700 dark:text-slate-300 outline-none transition-colors hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-40 motion-reduce:transition-none',
};
