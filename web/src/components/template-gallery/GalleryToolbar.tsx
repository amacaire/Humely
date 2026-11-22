"use client";

import { Check, Search, Star } from 'lucide-react';
import { languageLabel } from '../../lib/template-languages';
import type { SortKey } from '../TemplateGalleryFilters';
import { CATEGORY_CHIPS_MAX, type Filters, type Scope, type StatusFilter } from './gallery-model';
import type { GalleryVocab } from './gallery-vocab';

const chip = 'inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none';
const chipOff = 'border-slate-200 font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800';
const chipOn = 'border-violet-400 bg-violet-50 font-semibold text-violet-800 dark:border-violet-500/60 dark:bg-violet-500/15 dark:text-violet-200';
const selectClass = 'h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 lg:w-auto dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';

/**
 * How to move through the gallery. The scope (my pages / the Humely library, each with its count) is the first choice, the favourites sit beside it; then the search, what narrows
 * (status for one's own pages, language when several exist, category) and the order. Categories are chips while they are few and a list when they are many — twenty chips are a wall.
 */
export function GalleryToolbar({
  filters, onChange, counts, categories, languages, favoritesCount, canSeeStatus, vocab,
}: {
  vocab: GalleryVocab;
  filters: Filters;
  onChange: (patch: Partial<Filters>) => void;
  counts: { mine: number; library: number };
  categories: Array<{ value: string; count: number }>;
  languages: Array<{ value: string; count: number }>;
  favoritesCount: number;
  canSeeStatus: boolean;
}) {
  const asChips = categories.length > 1 && categories.length <= CATEGORY_CHIPS_MAX;
  const asList = categories.length > CATEGORY_CHIPS_MAX;
  const tab = (scope: Scope, label: string, count: number) => {
    const on = filters.scope === scope;
    return (
      <button key={scope} type="button" role="tab" aria-selected={on} onClick={() => onChange({ scope })} className={`min-h-10 rounded-lg px-4 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${on ? 'bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>
        {label}<span className="ml-1.5 tabular-nums text-slate-500 dark:text-slate-400">{count}</span>
      </button>
    );
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Portée" className="inline-flex rounded-xl bg-slate-100 p-1 dark:bg-slate-800">{tab('mine', vocab.mine, counts.mine)}{tab('library', 'Bibliothèque Humely', counts.library)}</div>
        <button type="button" aria-pressed={filters.favoritesOnly} onClick={() => onChange({ favoritesOnly: !filters.favoritesOnly })} className={`${chip} min-h-10 sm:ml-auto ${filters.favoritesOnly ? 'border-amber-300 bg-amber-50 font-semibold text-amber-900 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-200' : chipOff}`}>
          <Star size={14} aria-hidden fill={filters.favoritesOnly ? 'currentColor' : 'none'} />Mes favoris<span className="tabular-nums text-slate-500 dark:text-slate-400">{favoritesCount}</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="relative min-w-0 lg:w-80 lg:shrink-0">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <label htmlFor="gallery-search" className="sr-only">{vocab.searchLabel}</label>
          <input id="gallery-search" type="search" value={filters.search} onChange={(e) => onChange({ search: e.target.value })} placeholder={vocab.searchPlaceholder} className="h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-400/30 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
        </div>
        <div className="grid grid-cols-2 gap-3 sm:flex sm:flex-wrap sm:items-center lg:contents">
          {filters.scope === 'mine' && canSeeStatus && (
            <div role="group" aria-label="Statut" className="col-span-2 inline-flex rounded-xl bg-slate-100 p-1 sm:col-span-1 dark:bg-slate-800">
              {(['Tous', 'Actifs', 'Brouillons'] as StatusFilter[]).map((s) => (
                <button key={s} type="button" aria-pressed={filters.status === s} onClick={() => onChange({ status: s })} className={`min-h-9 flex-1 rounded-lg px-3 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-violet-400 motion-reduce:transition-none ${filters.status === s ? 'bg-white font-semibold text-slate-950 shadow-sm dark:bg-slate-900 dark:text-slate-100' : 'font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'}`}>{s}</button>
              ))}
            </div>
          )}
          {asList && (
            <div><label htmlFor="gallery-category" className="sr-only">Catégorie</label>
              <select id="gallery-category" value={filters.category} onChange={(e) => onChange({ category: e.target.value })} className={selectClass}>
                <option value="">Toutes les catégories</option>
                {categories.map((c) => <option key={c.value} value={c.value}>{c.value} ({c.count})</option>)}
              </select>
            </div>
          )}
          {languages.length > 1 && (
            <div><label htmlFor="gallery-language" className="sr-only">Langue</label>
              <select id="gallery-language" value={filters.language} onChange={(e) => onChange({ language: e.target.value })} className={selectClass}>
                <option value="">Toutes les langues</option>
                {languages.map((l) => <option key={l.value} value={l.value}>{languageLabel(l.value)} ({l.count})</option>)}
              </select>
            </div>
          )}
          <div className="lg:ml-auto"><label htmlFor="gallery-sort" className="sr-only">Trier par</label>
            <select id="gallery-sort" value={filters.sort} onChange={(e) => onChange({ sort: e.target.value as SortKey })} className={selectClass}>
              {vocab.sorts.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
            </select>
          </div>
        </div>
      </div>

      {asChips && (
        <div role="group" aria-label="Catégorie" className="flex flex-wrap gap-2">
          {[{ value: '', count: categories.reduce((n, c) => n + c.count, 0), label: 'Toutes' }, ...categories.map((c) => ({ ...c, label: c.value }))].map((c) => {
            const on = filters.category === c.value;
            return <button key={c.value || 'all'} type="button" aria-pressed={on} onClick={() => onChange({ category: c.value })} className={`${chip} ${on ? chipOn : chipOff}`}>{on && <Check size={14} aria-hidden />}{c.label}<span className={`tabular-nums ${on ? 'text-violet-600 dark:text-violet-300' : 'text-slate-500 dark:text-slate-400'}`}>{c.count}</span></button>;
          })}
        </div>
      )}
    </div>
  );
}
