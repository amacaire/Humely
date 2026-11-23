"use client";

import { X } from 'lucide-react';
import { useId } from 'react';
import { dueDatePresets, localDateInput, longDate } from '../../lib/assign';

/**
 * The optional deadline: one click for a week, two weeks or a month, or a date of one's own (never before today — the server refuses a past one). It says in a sentence what the
 * deadline changes: after it, an unfinished course shows as late in the report; without one it can never be late, only unfinished.
 */
export function DueDateField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const id = useId();
  const presets = dueDatePresets();
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {presets.map((p) => (
          <button key={p.days} type="button" aria-pressed={value === p.value} onClick={() => onChange(value === p.value ? '' : p.value)} className={`inline-flex min-h-9 items-center rounded-full border px-3.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${value === p.value ? 'border-violet-600 bg-violet-50 text-violet-900 dark:border-violet-400 dark:bg-violet-500/15 dark:text-violet-200' : 'border-slate-300 text-slate-800 hover:border-slate-400 hover:bg-slate-50 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800'}`}>{p.label}</button>
        ))}
        <label htmlFor={id} className="sr-only">Date limite</label>
        <input id={id} type="date" min={localDateInput(new Date())} value={value} onChange={(e) => onChange(e.target.value)} className="h-9 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:border-violet-500 focus:ring-2 focus:ring-violet-400/25 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100" />
        {value && <button type="button" onClick={() => onChange('')} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-[13px] font-semibold text-slate-700 outline-none hover:bg-slate-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-slate-300 dark:hover:bg-slate-800"><X size={14} aria-hidden />Retirer</button>}
      </div>
      <p aria-live="polite" className="text-[13px] leading-5 text-slate-600 dark:text-slate-400">
        {value ? <>À terminer avant le <strong className="font-semibold text-slate-900 dark:text-slate-100">{longDate(value)}</strong> (fin de journée). Passé ce jour, la formation non terminée apparaît « en retard » dans le rapport.</> : 'Sans date limite, la formation ne peut pas être « en retard » : elle reste seulement à terminer.'}
      </p>
    </div>
  );
}
