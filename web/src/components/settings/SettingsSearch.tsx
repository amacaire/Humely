"use client";

import { Search, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../../lib/auth-context';
import { SETTINGS_SEARCH_INDEX, type SettingEntry } from './settings-search-index';
import { useT, type TFunction } from '../../lib/i18n';

const MAX_RESULTS = 8;

const normalize = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

function rank(entry: SettingEntry, needle: string, t: TFunction): number {
  const label = normalize(t(entry.label));
  if (label.startsWith(needle)) return 0;
  if (label.includes(needle)) return 1;
  if (normalize(t(entry.page)).includes(needle) || normalize(t(entry.group)).includes(needle)) return 2;
  if (normalize(t(entry.description)).includes(needle)) return 3;
  return -1;
}

/**
 * Finds a specific setting by name instead of browsing the nav tree — "note de réussite", "SMTP", "cyber
 * league"… Searches a hand-maintained index of individual settings (settings-search-index.ts), each already
 * scoped to the page it lives on; selecting a result just navigates there (no in-page anchor/highlight — most
 * of these pages are short enough that landing on the right one is enough). Permission-filtered the same
 * courtesy way as the nav itself: hidden here, re-checked for real on the server.
 */
export function SettingsSearch({ onNavigate }: { onNavigate?: () => void }) {
  const t = useT();
  const router = useRouter();
  const { hasPermission } = useAuth();
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const needle = normalize(query.trim());
    if (!needle) return [];
    return SETTINGS_SEARCH_INDEX
      .filter((entry) => hasPermission(entry.permission))
      .map((entry) => ({ entry, score: rank(entry, needle, t) }))
      .filter((r) => r.score >= 0)
      .sort((a, b) => a.score - b.score)
      .slice(0, MAX_RESULTS)
      .map((r) => r.entry);
  }, [query, hasPermission, t]);

  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, [open]);

  function go(entry: SettingEntry) {
    router.push(entry.href);
    setQuery('');
    setOpen(false);
    onNavigate?.();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || results.length === 0) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActiveIndex((i) => Math.min(i + 1, results.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActiveIndex((i) => Math.max(i - 1, 0)); }
    else if (e.key === 'Enter') { e.preventDefault(); go(results[activeIndex]); }
    else if (e.key === 'Escape') { setQuery(''); setOpen(false); inputRef.current?.blur(); }
  }

  return (
    <div ref={rootRef} className="relative mb-4">
      <label htmlFor="settings-search" className="sr-only">{t('Rechercher un paramètre')}</label>
      <div className="relative">
        <Search size={14} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
        <input
          ref={inputRef}
          id="settings-search"
          type="text"
          role="combobox"
          aria-expanded={open && results.length > 0}
          aria-controls="settings-search-results"
          aria-activedescendant={open && results[activeIndex] ? `settings-search-option-${activeIndex}` : undefined}
          autoComplete="off"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setActiveIndex(0); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={t('Rechercher un paramètre…')}
          className="h-9 w-full rounded-lg border border-slate-200 bg-white pl-8 pr-8 text-xs outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-800 dark:bg-slate-900"
        />
        {query && (
          <button type="button" onClick={() => { setQuery(''); inputRef.current?.focus(); }} aria-label={t('Effacer la recherche')} className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300">
            <X size={13} />
          </button>
        )}
      </div>

      {open && query.trim() !== '' && (
        <ul id="settings-search-results" role="listbox" aria-label={t('Résultats de recherche')} className="absolute left-0 right-0 top-full z-20 mt-1.5 max-h-80 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-800 dark:bg-slate-900">
          {results.length === 0 ? (
            <li className="px-3 py-2.5 text-xs text-slate-500 dark:text-slate-400">{t('Aucun paramètre trouvé pour « {query} ».', { query: query.trim() })}</li>
          ) : (
            results.map((entry, i) => (
              <li key={`${entry.href}-${entry.label}`} id={`settings-search-option-${i}`} role="option" aria-selected={i === activeIndex}>
                <button
                  type="button"
                  onClick={() => go(entry)}
                  onMouseEnter={() => setActiveIndex(i)}
                  className={`block w-full rounded-lg px-3 py-2 text-left transition ${i === activeIndex ? 'bg-violet-50 dark:bg-violet-500/10' : 'hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                >
                  <span className="block text-xs font-semibold text-slate-900 dark:text-slate-100">{t(entry.label)}</span>
                  <span className="mt-0.5 block text-[11px] text-slate-500 dark:text-slate-400">{t(entry.group)} · {t(entry.page)}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
