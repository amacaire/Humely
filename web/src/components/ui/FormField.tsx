"use client";

import { type ReactNode } from 'react';
import { useT } from '../../lib/i18n';

/**
 * The text input of a refined form: one height (40 px), one radius, a quiet border that darkens on hover, a soft violet halo on focus and a rose one in error.
 * 16 px below `sm` so a phone never zooms into the field. `icon` makes room for a leading icon (give it `pointer-events-none absolute`, see FieldIcon).
 */
export function inputClass({ invalid = false, icon = false }: { invalid?: boolean; icon?: boolean } = {}): string {
  return [
    'block h-10 w-full rounded-xl border bg-white text-base text-slate-900 outline-none transition-[border-color,box-shadow] duration-150 sm:text-sm',
    'placeholder:text-slate-400 disabled:bg-slate-50 disabled:text-slate-500',
    'dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:disabled:bg-slate-900',
    icon ? 'pl-9 pr-3' : 'px-3',
    invalid
      ? 'border-rose-300 focus:border-rose-400 focus:ring-4 focus:ring-rose-500/10 dark:border-rose-500/50 dark:focus:border-rose-400'
      : 'border-slate-200 hover:border-slate-300 focus:border-violet-400 focus:ring-4 focus:ring-violet-500/10 dark:border-slate-700 dark:hover:border-slate-600 dark:focus:border-violet-500',
  ].join(' ');
}

/** A label above a control, with what the person needs under it: the label says WHAT, "Facultatif" says it may be left empty, the hint says why or how, the error says what to fix. */
export function Field({ id, label, optional = false, hint, error, children }: { id: string; label: string; optional?: boolean; hint?: string; error?: string | null; children: ReactNode }) {
  const t = useT();
  return (
    <div>
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-slate-700 dark:text-slate-200">{label}</label>
        {optional && <span className="text-xs text-slate-500 dark:text-slate-400">{t('Facultatif')}</span>}
      </div>
      {children}
      {error ? <p id={`${id}-error`} role="alert" className="mt-1.5 text-xs font-medium text-rose-600 dark:text-rose-400">{error}</p>
        : hint ? <p id={`${id}-hint`} className="mt-1.5 text-xs leading-5 text-slate-500 dark:text-slate-400">{hint}</p> : null}
    </div>
  );
}

/** The leading icon of an input: inside the field, vertically centred, never catching clicks. */
export function FieldIcon({ children }: { children: ReactNode }) {
  return <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500">{children}</span>;
}
