"use client";

import type { ReactNode } from 'react';

export type Segment<T extends string> = { value: T; label: string; glyph?: ReactNode };

/**
 * A short row of exclusive choices (level, duration, number of questions) on one track: real radio buttons, so the arrow keys move the choice and a screen reader says
 * « 2 sur 3 ». The chosen segment is raised and outlined — a shape, not just a colour. `describedBy` points at the line that explains the current choice.
 */
export function SegmentedControl<T extends string>({ legend, name, value, onChange, segments, describedBy, disabled = false, hideLegend = false }: {
  legend: string; name: string; value: T; onChange: (value: T) => void; segments: Array<Segment<T>>; describedBy?: string; disabled?: boolean; hideLegend?: boolean;
}) {
  return (
    <fieldset disabled={disabled} className="min-w-0 border-0 p-0">
      <legend className={hideLegend ? 'sr-only' : 'mb-2 block text-sm font-semibold text-slate-900 dark:text-slate-100'}>{legend}</legend>
      <div className={`grid gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800 ${disabled ? 'opacity-60' : ''}`} style={{ gridTemplateColumns: `repeat(${segments.length}, minmax(0, 1fr))` }}>
        {segments.map((segment) => (
          <label key={segment.value} className="relative flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-2 text-center text-sm font-medium text-slate-600 transition-colors hover:text-slate-900 has-[:checked]:bg-white has-[:checked]:font-semibold has-[:checked]:text-violet-800 has-[:checked]:shadow-sm has-[:checked]:ring-2 has-[:checked]:ring-violet-500 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-violet-500 motion-reduce:transition-none dark:text-slate-400 dark:hover:text-slate-100 dark:has-[:checked]:bg-slate-900 dark:has-[:checked]:text-violet-200 dark:has-[:checked]:ring-violet-400">
            <input type="radio" name={name} value={segment.value} checked={value === segment.value} onChange={() => onChange(segment.value)} aria-describedby={describedBy} className="sr-only" />
            {segment.glyph}
            <span>{segment.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
