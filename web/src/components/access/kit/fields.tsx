'use client';

import { Search, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { useT } from '../../../lib/i18n';
import { focusRing } from '../../ui/button-styles';

const control = 'h-10 rounded-xl border border-slate-200 bg-white text-sm text-slate-900 outline-none placeholder:text-slate-500 focus-visible:border-violet-400 focus-visible:ring-2 focus-visible:ring-violet-400/30 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400';

/** The search box of every list of the administration screens: a magnifier, a clear button, a label for assistive technology. */
export function SearchField({ value, onChange, label, placeholder, className = '' }: { value: string; onChange: (next: string) => void; label: string; placeholder: string; className?: string }) {
  const t = useT();
  return (
    <label className={`relative block min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
      <input type="search" value={value} onChange={(event) => onChange(event.target.value)} maxLength={100} placeholder={placeholder} className={`${control} w-full pl-10 pr-9 [&::-webkit-search-cancel-button]:hidden`} />
      {value && <button type="button" onClick={() => onChange('')} aria-label={t('Effacer la recherche')} className={`absolute right-1 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 ${focusRing}`}><X size={15} aria-hidden /></button>}
    </label>
  );
}

/** A native select with its label read by assistive technology and shown, small, above on a phone — filters stay light, the browser's own menu does the rest. */
export function SelectField({ label, value, onChange, children, className = '' }: { label: string; value: string; onChange: (next: string) => void; children: ReactNode; className?: string }) {
  return (
    <label className={`block min-w-0 ${className}`}>
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)} aria-label={label} className={`${control} w-full cursor-pointer px-3`}>{children}</select>
    </label>
  );
}

/** The filters that narrow a list right now, each removable on its own, and the way to drop them all. Not shown when nothing narrows the list. */
export function FilterChips({ items, onRemove, onReset }: { items: Array<{ key: string; label: string }>; onRemove: (key: string) => void; onReset: () => void }) {
  const t = useT();
  if (items.length === 0) return null;
  return (
    <ul aria-label={t('Filtres actifs')} className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <li key={item.key}>
          <button type="button" onClick={() => onRemove(item.key)} className={`group inline-flex min-h-8 max-w-full items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 pl-3 pr-2 text-xs font-medium text-slate-800 hover:border-slate-300 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 ${focusRing}`}>
            <span className="truncate">{item.label}</span>
            <X size={13} aria-hidden className="shrink-0 text-slate-500 group-hover:text-slate-900 dark:text-slate-400 dark:group-hover:text-slate-100" />
            <span className="sr-only">{t('Retirer ce filtre')}</span>
          </button>
        </li>
      ))}
      {items.length > 1 && <li><button type="button" onClick={onReset} className={`min-h-8 rounded-lg px-2 text-xs font-semibold text-violet-700 hover:underline dark:text-violet-300 ${focusRing}`}>{t('Tout réinitialiser')}</button></li>}
    </ul>
  );
}
