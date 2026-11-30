"use client";

import { Check, ChevronDown, Search } from 'lucide-react';
import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '../../lib/i18n';

export type FilterOption = { value: string; label: string; hint?: string; separatorBefore?: boolean };

/** Beyond this many options a search box is offered: a hundred groups are found by typing, not by scrolling. */
const SEARCH_FROM = 8;

/**
 * A compact filter: a button that says what it filters and the current choice, opening a list (searchable when long) drawn in <body> so no card clips it.
 * One choice at a time, arrow keys / Home / End / Enter / Escape, focus back on the button. Used for group, department and sort, which are lists of any length.
 */
export function FilterSelect({ label, value, options, onChange, prefix, allowSearch = true, align = 'start', emptyLabel, neutral = '', showValue = false }: {
  label: string; // the accessible name and the list's title
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** Shown before the choice on the button when something is chosen ("Groupe : IT"); the label alone stands for the empty choice. */
  prefix?: string;
  allowSearch?: boolean;
  align?: 'start' | 'end';
  emptyLabel?: string;
  /** The value that means « no filter » (the default sort, for instance). */
  neutral?: string;
  /** Always say the current choice on the button, in a quiet style (a sort order is never « off »). */
  showValue?: boolean;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [cursor, setCursor] = useState(0);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const current = options.find((o) => o.value === value);
  const searchable = allowSearch && options.length >= SEARCH_FROM;
  const shown = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    return q ? options.filter((o) => o.label.toLocaleLowerCase().includes(q)) : options;
  }, [options, query]);

  const close = (refocus = true) => { setOpen(false); setQuery(''); if (refocus) buttonRef.current?.focus(); };
  const choose = (option: FilterOption) => { onChange(option.value); close(); };
  const openList = () => { setCursor(Math.max(0, options.findIndex((o) => o.value === value))); setOpen(true); };

  // Placed against the viewport — under the button, flipped above it near the bottom edge, never partly off-screen — before paint, and again whenever the
  // page moves: the list follows its button instead of closing on every scroll (a smooth scroll that is still running would otherwise close it at once).
  const place = () => {
    const panel = panelRef.current; const button = buttonRef.current;
    if (!panel || !button) return true;
    const b = button.getBoundingClientRect();
    if (b.bottom < 0 || b.top > window.innerHeight) return false;
    const m = panel.getBoundingClientRect();
    const pad = 8;
    const left = Math.max(pad, Math.min(align === 'end' ? b.right - m.width : b.left, window.innerWidth - m.width - pad));
    const below = b.bottom + 6;
    const top = below + m.height > window.innerHeight - pad && b.top - 6 - m.height >= pad ? b.top - 6 - m.height : below;
    panel.style.left = `${left}px`;
    panel.style.top = `${Math.max(pad, Math.min(top, window.innerHeight - pad - m.height))}px`;
    return true;
  };
  useLayoutEffect(() => { if (open) place(); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, align, shown.length]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { const n = e.target as Node; if (!panelRef.current?.contains(n) && !buttonRef.current?.contains(n)) close(false); };
    const onMove = (e: Event) => { if (panelRef.current?.contains(e.target as Node)) return; if (!place()) close(false); };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    (searchable ? searchRef.current : panelRef.current)?.focus({ preventScroll: true });
    return () => { document.removeEventListener('mousedown', onDown); window.removeEventListener('scroll', onMove, true); window.removeEventListener('resize', onMove); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, searchable]);

  // Keep the highlighted option in view while the arrows move it — by scrolling the list itself: scrollIntoView would also scroll the page, and a page scroll closes the list.
  useEffect(() => {
    const list = listRef.current;
    const el = open ? list?.querySelector<HTMLElement>(`[data-index="${cursor}"]`) : null;
    if (!list || !el) return;
    if (el.offsetTop < list.scrollTop) list.scrollTop = el.offsetTop;
    else if (el.offsetTop + el.offsetHeight > list.scrollTop + list.clientHeight) list.scrollTop = el.offsetTop + el.offsetHeight - list.clientHeight;
  }, [cursor, open]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); setCursor((c) => Math.min(shown.length - 1, c + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => Math.max(0, c - 1)); }
    else if (e.key === 'Home' && !searchable) { e.preventDefault(); setCursor(0); }
    else if (e.key === 'End' && !searchable) { e.preventDefault(); setCursor(shown.length - 1); }
    else if (e.key === 'Enter') { e.preventDefault(); const option = shown[cursor]; if (option) choose(option); }
    else if (e.key === 'Tab') close(false);
  };

  const filtered = value !== neutral && current !== undefined;
  const named = (filtered || showValue) && current !== undefined;
  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={named ? `${label} : ${current.label}` : label}
        onClick={() => (open ? close() : openList())}
        className={`inline-flex h-10 max-w-full min-w-0 items-center gap-1.5 rounded-xl border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400/40 ${filtered ? 'border-violet-300 bg-violet-50 font-medium text-violet-800 hover:bg-violet-100 dark:border-violet-500/50 dark:bg-violet-500/15 dark:text-violet-100' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'}`}
      >
        <span className="min-w-0 truncate">{named ? <>{prefix && <span className="font-normal">{prefix} : </span>}{current.label}</> : label}</span>
        <ChevronDown size={14} aria-hidden className={`shrink-0 text-slate-400 transition-transform motion-reduce:transition-none ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && createPortal(
        <div ref={panelRef} tabIndex={-1} onKeyDown={onKeyDown} style={{ position: 'fixed', top: 0, left: 0 }} className="z-[120] flex max-h-[min(22rem,70vh)] w-72 max-w-[calc(100vw-1rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg shadow-slate-900/10 outline-none dark:border-slate-700 dark:bg-slate-900">
          {searchable && (
            <div className="relative border-b border-slate-100 p-2 dark:border-slate-800">
              <Search size={14} aria-hidden className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-slate-400" />
              <input ref={searchRef} type="search" value={query} onChange={(e) => { setQuery(e.target.value); setCursor(0); }} role="combobox" aria-expanded aria-controls={listId} aria-activedescendant={shown[cursor] ? `${listId}-${cursor}` : undefined} aria-label={t('Chercher dans la liste')} placeholder={t('Chercher…')} className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-2 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
            </div>
          )}
          <div ref={listRef} id={listId} role="listbox" aria-label={label} aria-activedescendant={!searchable && shown[cursor] ? `${listId}-${cursor}` : undefined} className="relative min-h-0 overflow-y-auto py-1">
            {shown.length === 0 && <p className="px-3.5 py-3 text-xs text-slate-500 dark:text-slate-400">{emptyLabel ?? t('Aucun résultat')}</p>}
            {shown.map((option, index) => {
              const selected = option.value === value;
              return (
                <div key={option.value || '__all'}>
                  {option.separatorBefore && index > 0 && <div className="my-1 h-px bg-slate-100 dark:bg-slate-800" />}
                  <div
                    id={`${listId}-${index}`}
                    role="option"
                    aria-selected={selected}
                    data-index={index}
                    onMouseMove={() => setCursor(index)}
                    onClick={() => choose(option)}
                    className={`flex min-h-9 cursor-pointer items-center gap-2 px-3.5 py-1.5 text-sm ${index === cursor ? 'bg-slate-50 dark:bg-slate-800' : ''} ${selected ? 'font-semibold text-violet-700 dark:text-violet-300' : 'text-slate-700 dark:text-slate-200'}`}
                  >
                    <span className="min-w-0 flex-1 truncate">{option.label}</span>
                    {option.hint && <span className="shrink-0 text-xs tabular-nums text-slate-500 dark:text-slate-400">{option.hint}</span>}
                    {selected && <Check size={14} aria-hidden className="shrink-0" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
