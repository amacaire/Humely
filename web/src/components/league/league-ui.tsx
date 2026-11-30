"use client";

import type { ReactNode } from 'react';

/** The one surface of the Cyber League: same radius, border and padding everywhere, so the page reads as one piece. */
export const SURFACE = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
/** The league's accent (brand violet), used for progress and the active state — never for risk. */
export const ACCENT_TEXT = 'text-[#4F39F6] dark:text-[#a5a0ff]';

export function Eyebrow({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`text-[11px] font-bold uppercase tracking-[0.16em] ${ACCENT_TEXT} ${className}`}>{children}</p>;
}

/** A section heading with an optional line under it and an action on the right. */
export function SectionTitle({ id, title, description, aside }: { id: string; title: ReactNode; description?: ReactNode; aside?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
      <div className="min-w-0">
        <h2 id={id} className="text-xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
        {description && <p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">{description}</p>}
      </div>
      {aside}
    </div>
  );
}

/** A figure with its caption — numbers are tabular so columns of them line up. */
export function Stat({ value, label, tone }: { value: ReactNode; label: string; tone?: 'default' | 'accent' | 'good' }) {
  const color = tone === 'good' ? 'text-emerald-700 dark:text-emerald-300' : tone === 'accent' ? ACCENT_TEXT : 'text-slate-950 dark:text-slate-100';
  return (
    <div>
      <dd className={`text-2xl font-bold tabular-nums leading-none ${color}`}>{value}</dd>
      <dt className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{label}</dt>
    </div>
  );
}
