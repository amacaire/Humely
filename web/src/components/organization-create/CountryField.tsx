"use client";

import { ChevronsUpDown } from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { filterCountries } from '../../lib/organization-form';
import { useT } from '../../lib/i18n';
import { inputClass } from '../ui/FormField';

/**
 * The country, chosen by typing: a combobox over the full list (name in the interface language, accents and case aside), not a 250-line dropdown. France stays
 * first (the product's home market). The input keeps the focus, the arrows move the highlighted country, Enter takes it, Escape gives the choice back.
 * What the caller does with the pick (the time zone follows the country, unless it was set by hand) is the caller's business.
 */
export function CountryField({ id, label, value, options, disabled, onChange }: { id: string; label: string; value: string; options: Array<{ value: string; label: string }>; disabled?: boolean; onChange: (code: string) => void }) {
  const t = useT();
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null); // null: not searching, the chosen country is shown
  const [active, setActive] = useState(0);
  const selected = options.find((o) => o.value === value);
  const open = query !== null;
  const shown = useMemo(() => filterCountries(options, query ?? ''), [options, query]);
  const index = Math.min(active, Math.max(0, shown.length - 1));

  useEffect(() => { if (open) document.getElementById(`${listId}-${index}`)?.scrollIntoView({ block: 'nearest' }); }, [open, index, listId]);

  function pick(code: string) { onChange(code); setQuery(null); }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-slate-700 dark:text-slate-200">{label}</label>
      <div className="relative">
        <input
          ref={inputRef} id={id} type="text" role="combobox" autoComplete="off" spellCheck={false} disabled={disabled}
          aria-expanded={open} aria-controls={open ? listId : undefined} aria-autocomplete="list" aria-activedescendant={open && shown[index] ? `${listId}-${index}` : undefined}
          value={query ?? selected?.label ?? ''}
          onFocus={(e) => { setQuery(''); setActive(Math.max(0, options.findIndex((o) => o.value === value))); e.currentTarget.select(); }}
          onChange={(e) => { setQuery(e.target.value); setActive(0); }}
          onBlur={() => setQuery(null)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); if (!open) setQuery(''); setActive((i) => (shown.length ? (i + 1) % shown.length : 0)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setActive((i) => (shown.length ? (i - 1 + shown.length) % shown.length : 0)); }
            else if (e.key === 'Enter' && open) { e.preventDefault(); if (shown[index]) pick(shown[index].value); }
            else if (e.key === 'Escape' && open) { e.preventDefault(); e.stopPropagation(); setQuery(null); }
          }}
          className={`${inputClass()} !h-11 pr-10`}
        />
        <ChevronsUpDown size={16} strokeWidth={1.75} aria-hidden className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
      </div>
      {open && (
        <ul id={listId} role="listbox" aria-label={label} onMouseDown={(e) => e.preventDefault()} className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-lg shadow-slate-900/10 motion-safe:animate-[lx-panel-in_140ms_ease-out_both] dark:border-slate-700 dark:bg-slate-900 dark:shadow-black/40">
          {shown.length === 0 && <li role="presentation" className="px-3 py-3 text-sm text-slate-600 dark:text-slate-400">{t('Aucun pays ne correspond.')}</li>}
          {shown.map((o, i) => (
            <li key={o.value} id={`${listId}-${i}`} role="option" aria-selected={o.value === value} onMouseMove={() => setActive(i)} onClick={() => pick(o.value)}
              className={`flex min-h-10 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm ${i === index ? 'bg-violet-50 text-slate-950 dark:bg-violet-500/15 dark:text-white' : 'text-slate-700 dark:text-slate-300'} ${o.value === value ? 'font-semibold' : ''}`}>
              <span className="truncate">{o.label}</span>
              {o.value === value && <span className="shrink-0 text-xs font-medium text-violet-700 dark:text-violet-300">{t('Choisi')}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
