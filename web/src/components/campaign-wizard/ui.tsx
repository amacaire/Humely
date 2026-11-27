"use client";

import { AlertCircle } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { useT } from '../../lib/i18n';

// The wizard's controls. One look, one behaviour: a visible label that is really tied to its control, a short line of help under it, and an error that says what to do
// and is announced. Same chrome as the product's other dialogs (violet focus ring, 44 px touch targets).

export const inputClass = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 disabled:cursor-not-allowed disabled:opacity-50 aria-[invalid=true]:border-rose-400 aria-[invalid=true]:focus:ring-rose-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500';
export const primaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 text-sm font-semibold text-white shadow-sm shadow-violet-600/20 outline-none transition-colors hover:bg-violet-500 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none';
export const secondaryClass = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 outline-none transition-colors hover:border-violet-200 hover:text-violet-700 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-violet-500/40 dark:hover:text-violet-300';
export const smallButtonClass = 'inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-medium text-slate-700 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-50 motion-reduce:transition-none dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';

/** A sentence that says what is wrong and how to put it right — announced when it appears. */
export function Problem({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 text-sm font-medium leading-5 text-rose-700 dark:text-rose-300">
      <AlertCircle size={15} aria-hidden className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/**
 * A labelled control. `children` receives the ids to put on the control so the label, the help and the error are really tied to it (screen readers read them with the field).
 * Optional fields say so, in words: nothing is marked "required" except what is.
 */
export function Field({ label, hint, error, optional, children }: { label: string; hint?: ReactNode; error?: ReactNode; optional?: boolean; children: (ids: { id: string; describedBy: string | undefined; invalid: boolean }) => ReactNode }) {
  const t = useT();
  const id = useId();
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline gap-2 text-sm font-semibold text-slate-800 dark:text-slate-200">
        {label}
        {optional && <span className="text-xs font-normal text-slate-500 dark:text-slate-400">{t('facultatif')}</span>}
      </label>
      {children({ id, describedBy, invalid: Boolean(error) })}
      {hint && <p id={hintId} className="mt-1.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{hint}</p>}
      {error && <div className="mt-2"><Problem id={errorId}>{error}</Problem></div>}
    </div>
  );
}

/** One choice among a few, each with what it does. A real radio group: arrow keys move the choice, the checked one is announced, and the check is a mark, not just a colour. */
export function RadioList<T extends string>({ label, value, onChange, options, columns = 1, disabled = false }: { label: string; value: T; onChange: (value: T) => void; options: Array<{ value: T; title: string; text?: string; icon?: ReactNode; disabled?: boolean }>; columns?: 1 | 2; disabled?: boolean }) {
  const id = useId();
  return (
    <div role="radiogroup" aria-labelledby={`${id}-label`} className={columns === 2 ? 'grid gap-2 sm:grid-cols-2' : 'space-y-2'}>
      <p id={`${id}-label`} className="sr-only">{label}</p>
      {options.map((option) => {
        const checked = option.value === value;
        const off = disabled || option.disabled;
        return (
          <label key={option.value} className={`flex items-start gap-3.5 rounded-xl border p-4 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-violet-400 motion-reduce:transition-none ${off ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'} ${checked ? 'border-violet-400 bg-violet-50/70 dark:border-violet-500/60 dark:bg-violet-500/10' : 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'}`}>
            <input type="radio" name={id} value={option.value} checked={checked} disabled={off} onChange={() => onChange(option.value)} className="peer sr-only" />
            <span aria-hidden className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${checked ? 'border-violet-600' : 'border-slate-300 dark:border-slate-600'}`}>{checked && <span className="h-2.5 w-2.5 rounded-full bg-violet-600" />}</span>
            <span className="min-w-0">
              <span className="flex items-center gap-2 text-[15px] font-semibold text-slate-900 dark:text-slate-100">{option.icon}{option.title}</span>
              {option.text && <span className="mt-0.5 block text-sm leading-5 text-slate-600 dark:text-slate-400">{option.text}</span>}
            </span>
          </label>
        );
      })}
    </div>
  );
}

/** A real on/off switch (role="switch"), its state in words for assistive technology. */
export function Switch({ checked, onChange, label, hint }: { checked: boolean; onChange: (value: boolean) => void; label: string; hint: ReactNode }) {
  const id = useId();
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-semibold text-slate-800 dark:text-slate-200">{label}</label>
        <p id={`${id}-hint`} className="mt-0.5 text-sm leading-5 text-slate-500 dark:text-slate-400">{hint}</p>
      </div>
      <button id={id} type="button" role="switch" aria-checked={checked} aria-describedby={`${id}-hint`} onClick={() => onChange(!checked)} className={`relative mt-0.5 h-7 w-12 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 motion-reduce:transition-none ${checked ? 'bg-violet-600' : 'bg-slate-300 dark:bg-slate-700'}`}>
        <span aria-hidden className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-[left] motion-reduce:transition-none ${checked ? 'left-[1.375rem]' : 'left-0.5'}`} />
      </button>
    </div>
  );
}
