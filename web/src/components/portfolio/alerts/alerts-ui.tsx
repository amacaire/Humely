"use client";

import { Loader2 } from 'lucide-react';
import { forwardRef, type ReactNode } from 'react';
import { focus, type Tone } from '../kit';
import type { Severity } from '../../../lib/portfolio-alerts-view';

export const SEVERITY_TONE: Record<Severity, Tone> = { critical: 'bad', warning: 'warn', info: 'neutral' };
export const SEVERITY_BAR: Record<Severity, string> = { critical: 'bg-rose-500', warning: 'bg-amber-500', info: 'bg-slate-400 dark:bg-slate-500' };

export const quietButton = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800 ${focus}`;
export const primaryButton = `inline-flex min-h-10 items-center justify-center gap-1.5 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none dark:bg-violet-600 dark:hover:bg-violet-500 ${focus}`;
export const sectionTitle = 'text-sm font-semibold text-slate-950 dark:text-slate-100';

export const dayLabel = (iso: string): string => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
export const timeLabel = (d: Date): string => d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

export function Spinner({ size = 14 }: { size?: number }) {
  return <Loader2 size={size} className="animate-spin motion-reduce:animate-none" aria-hidden />;
}

/**
 * A switch: the state is said in words next to it (never by the thumb or the colour alone), it is a real `switch` for assistive technologies, and while the server is
 * answering it keeps its position but cannot be pressed again.
 */
export const Switch = forwardRef<HTMLButtonElement, { checked: boolean; onChange: (next: boolean) => void; label: string; pending?: boolean; children?: ReactNode }>(function Switch({ checked, onChange, label, pending = false, children }, ref) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <button
        ref={ref} type="button" role="switch" aria-checked={checked} aria-label={label} aria-busy={pending || undefined} aria-disabled={pending || undefined} onClick={() => { if (!pending) onChange(!checked); }}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-['']  transition-colors duration-200 aria-disabled:cursor-wait aria-disabled:opacity-70 motion-reduce:transition-none ${focus} ${checked ? 'border-violet-600 bg-violet-600' : 'border-slate-300 bg-slate-200 dark:border-slate-600 dark:bg-slate-700'}`}
      >
        <span aria-hidden className={`absolute left-0.5 h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 motion-reduce:transition-none ${checked ? 'translate-x-5' : 'translate-x-0'}`} />
      </button>
      {children}
    </span>
  );
});

/** The skeleton of the page while the first answer comes: the same three zones, no figure invented. */
export function AlertsSkeleton() {
  const block = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
  const bar = 'animate-pulse rounded bg-slate-200 motion-reduce:animate-none dark:bg-slate-700';
  return (
    <div role="status" aria-label="Chargement des alertes" className="space-y-6">
      <div className={`${block} grid gap-px overflow-hidden bg-slate-200 lg:grid-cols-3 dark:bg-slate-800`}>
        {[0, 1, 2].map((i) => <div key={i} className="space-y-2 bg-white px-5 py-4 dark:bg-slate-900"><div className={`${bar} h-3 w-24`} /><div className={`${bar} h-7 w-16`} /><div className={`${bar} h-3 w-40`} /></div>)}
      </div>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-6"><div className={`${block} h-40`} /><div className={`${block} h-56`} /></div>
        <div className={`${block} h-64`} />
      </div>
    </div>
  );
}
