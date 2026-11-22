"use client";

import { AlertTriangle, CheckCircle2, ChevronDown, Info, ShieldAlert, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import type { Tone } from './report-model';

/** One definition of what each tone looks like — text colour, chart colour, icon — so the page speaks one visual language.
 * The chart colours are the dashboard's reaction tokens (globals.css), which already repaint for the dark theme. */
export const TONE: Record<Tone, { text: string; bar: string; icon: LucideIcon }> = {
  good: { text: 'text-emerald-700 dark:text-emerald-300', bar: 'var(--reaction-reported)', icon: CheckCircle2 },
  watch: { text: 'text-amber-700 dark:text-amber-300', bar: 'var(--reaction-clicked)', icon: AlertTriangle },
  alert: { text: 'text-rose-700 dark:text-rose-300', bar: 'var(--reaction-submitted)', icon: ShieldAlert },
  neutral: { text: 'text-slate-600 dark:text-slate-400', bar: 'var(--reaction-passive)', icon: Info },
};

export const CARD = 'rounded-2xl border border-slate-200/80 bg-white shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-none';

/** True one frame after mounting: bars start empty and grow once. With `motion-reduce:transition-none` on the bar, a reader who asks for less motion sees the final state at once. */
export function useGrown(): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setGrown(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return grown;
}

export function SectionHeading({ id, title, description, aside }: { id: string; title: string; description?: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
        {description && <p className="mt-1 max-w-3xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>}
      </div>
      {aside}
    </div>
  );
}

/** A real disclosure: a button that says whether it is open, controlling a region. Closed content is not rendered, so it is not read or tabbed into. */
export function Disclosure({ title, summary, defaultOpen = false, children, className = '' }: { title: string; summary?: React.ReactNode; defaultOpen?: boolean; children: React.ReactNode; className?: string }) {
  const [open, setOpen] = useState(defaultOpen);
  const id = useId();
  return (
    <div className={className}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 rounded-xl px-1 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-500 motion-reduce:transition-none dark:hover:bg-slate-800/60"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold text-slate-900 dark:text-slate-100">{title}</span>
          {summary && <span className="mt-0.5 block text-xs text-slate-500 dark:text-slate-400">{summary}</span>}
        </span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 text-slate-400 transition-transform duration-200 motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <div id={id} role="region" aria-label={title} className="px-1 pb-4 pt-1">{children}</div>}
    </div>
  );
}

/** Loading placeholders that keep the layout: the page does not jump when the figures arrive. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div aria-hidden className={`animate-pulse rounded-lg bg-slate-100 motion-reduce:animate-none dark:bg-slate-800 ${className}`} />;
}
