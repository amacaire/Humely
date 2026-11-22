"use client";

import { Check, Search, Star, X } from 'lucide-react';
import { useT } from '../../lib/i18n';
import type { LibraryDifficulty } from '../../lib/learning-types';
import { DIFFICULTY } from './library-meta';
import type { CategoryFilter, Filters, SortMode } from './library-model';

export type CategoryOption = { key: CategoryFilter; label: string; count: number };

const chip = 'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none';
const chipOff = 'border-slate-200 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
const chipOn = 'border-violet-400 bg-violet-50 font-semibold text-violet-800 dark:border-violet-500/60 dark:bg-violet-500/15 dark:text-violet-200';

/**
 * How to move through the library, in two rows: find (a search, a difficulty, an order) and narrow (a category, and the favourites). What is chosen is always visible — the chosen category
 * and difficulty are marked (a tick and a heavier weight, not only a colour), and the page lists the active filters under it with a way to remove each.
 */
export function LibraryToolbar({
  filters, onChange, categories, difficultyCounts, favoritesCount,
}: {
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  categories: CategoryOption[];
  difficultyCounts: Map<string, number>;
  favoritesCount: number;
}) {
  const t = useT();
  const levels = Object.keys(DIFFICULTY) as LibraryDifficulty[];
  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 lg:w-80 lg:shrink-0">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <label htmlFor="library-search" className="sr-only">{t('Rechercher un modèle')}</label>
          <input
            id="library-search"
            type="search"
            value={filters.search}
            onChange={(e) => onChange({ search: e.target.value })}
            placeholder={t('Un scénario, un expéditeur, un thème…')}
            className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
          />
        </div>

        {/* Difficulty and order: side by side on a phone, in the row on a wide screen (`contents`). Difficulty is a segmented control where it fits, the phone's own picker where it does not. */}
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center lg:contents">
        <div role="group" aria-label={t('Difficulté')} className="hidden rounded-xl bg-slate-100 p-1 sm:inline-flex dark:bg-slate-800">
          {(['ALL', ...levels] as Array<LibraryDifficulty | 'ALL'>).map((level) => {
            const on = filters.difficulty === level;
            const count = level === 'ALL' ? null : difficultyCounts.get(level) ?? 0;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                disabled={count === 0}
                onClick={() => onChange({ difficulty: level })}
                className={`min-h-9 rounded-lg px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none ${on ? 'bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}
              >
                {level === 'ALL' ? t('Toutes difficultés') : t(DIFFICULTY[level].label)}
              </button>
            );
          })}
        </div>
        <div className="sm:hidden">
          <label htmlFor="library-difficulty" className="sr-only">{t('Difficulté')}</label>
          <select id="library-difficulty" value={filters.difficulty} onChange={(e) => onChange({ difficulty: e.target.value as LibraryDifficulty | 'ALL' })} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <option value="ALL">{t('Toutes difficultés')}</option>
            {levels.map((level) => <option key={level} value={level}>{t(DIFFICULTY[level].label)}</option>)}
          </select>
        </div>

        <div className="lg:ml-auto">
          <label htmlFor="library-sort" className="sr-only">{t('Trier')}</label>
          <select id="library-sort" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value as SortMode })} className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 lg:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <option value="recent">{t('Plus récents')}</option>
            <option value="name_asc">{t('Nom (A → Z)')}</option>
            <option value="name_desc">{t('Nom (Z → A)')}</option>
          </select>
        </div>
        </div>
      </div>

      {/* One wrapping row: the favourites close it, on the last line, instead of falling alone onto a line of their own. */}
      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label={t('Catégorie')} className="contents">
          {categories.map((option) => {
            const on = filters.category === option.key;
            return (
              <button key={option.key} type="button" aria-pressed={on} onClick={() => onChange({ category: option.key })} className={`${chip} ${on ? chipOn : chipOff}`}>
                {on && <Check size={14} aria-hidden />}
                {option.label}
                <span className={`tabular-nums ${on ? 'text-violet-600 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`}>{option.count}</span>
              </button>
            );
          })}
        </div>
        <button
          type="button"
          aria-pressed={filters.favoritesOnly}
          onClick={() => onChange({ favoritesOnly: !filters.favoritesOnly })}
          className={`${chip} sm:ml-auto ${filters.favoritesOnly ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200' : chipOff}`}
        >
          <Star size={14} aria-hidden fill={filters.favoritesOnly ? 'currentColor' : 'none'} />
          {t('Mes favoris')}
          <span className="tabular-nums text-slate-500 dark:text-slate-400">{favoritesCount}</span>
        </button>
      </div>
    </div>
  );
}

/** The filters in force, each removable — so it is always clear why a template is there or not. */
export function ActiveFilters({ chips, onReset }: { chips: Array<{ key: string; label: string; remove: () => void }>; onReset: () => void }) {
  const t = useT();
  if (chips.length === 0) return null;
  return (
    <ul aria-label={t('Filtres actifs')} className="flex flex-wrap items-center gap-2">
      {chips.map((c) => (
        <li key={c.key}>
          <button type="button" onClick={c.remove} aria-label={t('Retirer le filtre : {label}', { label: c.label })} className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-slate-100 py-1 pl-3 pr-2 text-sm font-medium text-slate-700 outline-none hover:bg-slate-200 focus-visible:ring-2 focus-visible:ring-violet-400 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700">
            {c.label}<X size={13} aria-hidden />
          </button>
        </li>
      ))}
      {chips.length > 1 && <li><button type="button" onClick={onReset} className="min-h-8 rounded-lg px-2 text-sm font-semibold text-violet-700 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300">{t('Tout effacer')}</button></li>}
    </ul>
  );
}
