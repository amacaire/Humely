"use client";

import { AlertTriangle, Info } from 'lucide-react';
import type { ReactNode } from 'react';
import { isLevel, LEVELS, levelLabel } from './automation-detail-model';

/** A block of the page: a title, one line saying what it answers, and what it holds. One look for every section so the page reads as a single document. */
export function Section({ id, title, lead, action, children }: { id: string; title: string; lead?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-7 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="min-w-0">
          <h2 id={`${id}-title`} className="text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
          {lead && <p className="mt-1 text-sm leading-5 text-slate-500 dark:text-slate-400">{lead}</p>}
        </div>
        {action}
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}

const NOTICE_TONES = {
  warning: 'border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-500/30 dark:bg-amber-950/40 dark:text-amber-200',
  danger: 'border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-500/30 dark:bg-rose-950/30 dark:text-rose-200',
  neutral: 'border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-300',
} as const;

/** A sentence about the situation of the automation (paused, suspended, failed): a tone, an icon, and words — never colour alone. */
export function Notice({ tone, title, children, role }: { tone: keyof typeof NOTICE_TONES; title: string; children?: ReactNode; role?: 'alert' | 'status' }) {
  const Icon = tone === 'neutral' ? Info : AlertTriangle;
  return (
    <div role={role} className={`flex items-start gap-3 rounded-xl border px-4 py-3.5 text-sm leading-5 ${NOTICE_TONES[tone]}`}>
      <Icon size={16} aria-hidden className="mt-0.5 shrink-0" />
      <div className="min-w-0">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5">{children}</div>}
      </div>
    </div>
  );
}

/** A difficulty, small: four bars that fill up to its position on the scale, and its name — the same reading as the full scale, so the level is recognised everywhere on the page. */
export function DifficultyChip({ level }: { level: string | null | undefined }) {
  const index = isLevel(level) ? LEVELS.indexOf(level) : -1;
  return (
    <span className="inline-flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
      {index >= 0 && (
        <span aria-hidden className="flex items-end gap-0.5">
          {LEVELS.map((l, i) => <span key={l} className={`w-1 rounded-sm ${i <= index ? 'bg-violet-500' : 'bg-slate-200 dark:bg-slate-700'}`} style={{ height: 6 + i * 2.5 }} />)}
        </span>
      )}
      {levelLabel(level)}
    </span>
  );
}

/** A label above a value — the page's one way to state a fact. */
export function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-900 dark:text-slate-100">{children}</dd>
    </div>
  );
}

export const buttonBase = 'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl px-3.5 text-sm font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';
export const primaryButton = `${buttonBase} bg-slate-950 text-white hover:bg-slate-800 dark:bg-violet-600 dark:hover:bg-violet-500`;
export const secondaryButton = `${buttonBase} border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800`;
