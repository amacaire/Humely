"use client";

import type { ReactNode } from 'react';

export type ChipOption<T extends string> = { value: T; label: string; icon?: ReactNode };

/**
 * A row of toggle buttons standing in for a single-select control (category, difficulty, duration…) — friendlier to scan and to click
 * than a native `<select>` when there are only a handful of options. Not a true ARIA radiogroup (no roving-tabindex/arrow-key nav): each
 * option is a real, independently focusable `<button>` with `aria-pressed`, inside a labelled `role="group"` — simpler to get right, and
 * still fully operable by keyboard (Tab + Enter/Space) and announced correctly by a screen reader.
 */
export function ChipGroup<T extends string>({ label, options, value, onChange }: { label: string; options: ReadonlyArray<ChipOption<T>>; value: T | null; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13px] font-semibold outline-none transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 ${active ? 'border-violet-300 dark:border-violet-700 bg-violet-50 dark:bg-violet-500/15 text-violet-700 dark:text-violet-300 ring-1 ring-inset ring-violet-200 dark:ring-violet-800/60' : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
