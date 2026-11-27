"use client";

import { useId } from 'react';

/**
 * A short row of exact values (1, 2 or 3 formations; 30, 60, 90 days…): one tap each, all visible at once — quicker and clearer than a drop-down for four options. A real radio group
 * (native radios: arrow keys move the choice, the checked one is announced); the checked one is filled AND carries a check mark, never colour alone. A value that cannot be chosen says why.
 */
export function Segmented<T extends string | number>({ label, value, onChange, options, disabled = false, describedBy }: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: Array<{ value: T; label: string; disabled?: boolean }>;
  disabled?: boolean;
  describedBy?: string;
}) {
  const name = useId();
  return (
    <div role="radiogroup" aria-label={label} aria-describedby={describedBy} className="flex flex-wrap gap-2">
      {options.map((option) => {
        const checked = option.value === value;
        const off = disabled || option.disabled;
        return (
          <label key={String(option.value)} className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 has-[:focus-visible]:ring-offset-2 motion-reduce:transition-none dark:has-[:focus-visible]:ring-offset-slate-900 ${off ? 'cursor-not-allowed opacity-45' : 'cursor-pointer'} ${checked ? 'border-violet-500 bg-violet-600 text-white' : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800'}`}>
            <input type="radio" name={name} checked={checked} disabled={off} onChange={() => onChange(option.value)} className="sr-only" />
            {checked && <svg aria-hidden viewBox="0 0 16 16" className="size-3.5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="m3 8.5 3.2 3L13 4.5" /></svg>}
            {option.label}
          </label>
        );
      })}
    </div>
  );
}
