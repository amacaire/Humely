"use client";

import Link from 'next/link';
import { Search } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * The building blocks the five pages of the portfolio share, so that they read as ONE console: the same panel, the same way of putting figures
 * at the top, of choosing a view, of searching, of showing a table and of saying where a client stands. Nothing here knows about a client or a
 * subscription — the pages decide what is worth showing; this decides how it looks.
 */

export const panel = 'rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900';
export const control = 'h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100';
export const focus = 'outline-none focus-visible:ring-2 focus-visible:ring-violet-500';
export const th = 'px-3 py-3 text-left text-xs font-semibold text-slate-600 first:pl-5 last:pr-5 dark:text-slate-400';
export const td = 'px-3 py-3.5 align-middle first:pl-5 last:pr-5';
/** The quiet text action of a row: the label says what it does, nothing around it. */
export const rowLink = `inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-sm font-semibold text-violet-700 hover:bg-violet-50 dark:text-violet-300 dark:hover:bg-violet-500/10 ${focus}`;

export type Tone = 'good' | 'warn' | 'bad' | 'neutral' | 'muted';
const TONE_TEXT: Record<Tone, string> = { good: 'text-emerald-800 dark:text-emerald-300', warn: 'text-amber-800 dark:text-amber-300', bad: 'text-rose-700 dark:text-rose-300', neutral: 'text-slate-800 dark:text-slate-200', muted: 'text-slate-600 dark:text-slate-400' };
const TONE_DOT: Record<Tone, string> = { good: 'bg-emerald-500', warn: 'bg-amber-500', bad: 'bg-rose-500', neutral: 'bg-slate-500', muted: 'bg-slate-300 dark:bg-slate-600' };

/** Where something stands, in words with a dot — colour reinforces, it never carries the meaning alone. */
export function StateLabel({ tone, children, className = '' }: { tone: Tone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1.5 text-sm font-semibold ${TONE_TEXT[tone]} ${className}`}><span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${TONE_DOT[tone]}`} />{children}</span>;
}

export type Metric = { key: string; label: string; value: ReactNode; detail?: ReactNode; tone?: Tone; onClick?: () => void; href?: string; pressed?: boolean; action?: string };

/**
 * The figures at the top of a page: a few, each answering one question, separated by hairlines inside ONE panel (not a row of cards). A figure that leads somewhere —
 * a filter of this page or another page — is a link or a button and says where; the others are plain text.
 */
export function MetricStrip({ label, items }: { label: string; items: Metric[] }) {
  return (
    <ul aria-label={label} className={`grid grid-cols-2 gap-px overflow-hidden bg-slate-200 dark:bg-slate-800 ${panel} ${items.length >= 4 ? 'lg:grid-cols-4' : items.length === 3 ? 'lg:grid-cols-3' : ''}`}>
      {items.map((m) => {
        const body = (
          <>
            <span className="block text-xs font-medium text-slate-600 dark:text-slate-400">{m.label}</span>
            <span className={`mt-1 block text-2xl font-semibold tabular-nums ${m.tone && m.tone !== 'muted' ? TONE_TEXT[m.tone] : 'text-slate-950 dark:text-slate-100'}`}>{m.value}</span>
            {m.detail && <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">{m.detail}</span>}
            {m.action && <span className="mt-1.5 block text-xs font-semibold text-violet-700 dark:text-violet-300">{m.action}</span>}
          </>
        );
        const cell = 'flex h-full w-full flex-col items-start justify-start bg-white px-5 py-4 text-left dark:bg-slate-900';
        return (
          <li key={m.key} className="bg-white dark:bg-slate-900">
            {m.href ? <Link href={m.href} className={`${cell} hover:bg-slate-50 dark:hover:bg-slate-800/60 ${focus} focus-visible:ring-inset`}>{body}</Link>
              : m.onClick ? <button type="button" onClick={m.onClick} aria-pressed={m.pressed} className={`${cell} hover:bg-slate-50 dark:hover:bg-slate-800/60 ${focus} focus-visible:ring-inset ${m.pressed ? 'bg-violet-50/60 dark:bg-violet-500/10' : ''}`}>{body}</button>
                : <div className={cell}>{body}</div>}
          </li>
        );
      })}
    </ul>
  );
}

export type ViewOption<T extends string> = { value: T; label: string; count?: number; hint?: string };

/** Choosing ONE view of a list (all / to handle / …): a single segmented control with the number of each, the same everywhere. */
export function ViewSwitch<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: Array<ViewOption<T>>; onChange: (next: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex max-w-full flex-wrap gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" onClick={() => onChange(o.value)} aria-pressed={active} title={o.hint} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium ${focus} ${active ? 'bg-white text-slate-950 shadow-sm dark:bg-slate-950 dark:text-slate-100' : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-slate-100'}`}>
            {o.label}{o.count !== undefined && <span className={`text-xs tabular-nums ${active ? 'font-semibold text-violet-700 dark:text-violet-300' : 'text-slate-600 dark:text-slate-400'}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function SearchField({ id, label, value, onChange, placeholder, className = '' }: { id: string; label: string; value: string; onChange: (value: string) => void; placeholder: string; className?: string }) {
  return (
    <div className={`relative min-w-[12rem] flex-1 sm:max-w-sm ${className}`}>
      <label htmlFor={id} className="sr-only">{label}</label>
      <Search size={15} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <input id={id} type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={`${control} w-full pl-9`} />
    </div>
  );
}

/** A table inside its panel: rounded, scrolls inside itself on a narrow screen (and says so to a screen reader), never the page. */
export function TableShell({ label, children, busy = false }: { label: string; children: ReactNode; busy?: boolean }) {
  return (
    <div className={`${panel} overflow-hidden transition-opacity motion-reduce:transition-none ${busy ? 'opacity-70' : ''}`}>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={label}>{children}</div>
    </div>
  );
}

/** A line under a list or a table that tells how to read it — short, and out of the way. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="max-w-3xl text-xs leading-5 text-slate-600 dark:text-slate-400">{children}</p>;
}
