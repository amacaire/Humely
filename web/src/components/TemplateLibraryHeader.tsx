"use client";

import Link from 'next/link';
import { Plus, Search, Star } from 'lucide-react';
import type { SortKey } from './TemplateGalleryFilters';
import { languageFlag, languageLabel } from '../lib/template-languages';

const SORT_OPTIONS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Plus récent' },
  { key: 'modified', label: 'Modifié récemment' },
  { key: 'oldest', label: 'Plus ancien' },
  { key: 'name', label: 'Nom (A→Z)' },
  { key: 'popular', label: 'Plus utilisé' },
];

const selectClass = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
const segmented = 'flex w-fit gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900';
const segment = (active: boolean) => `min-h-8 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`;

/**
 * Header of the "my templates / Bibliothèque Humely" galleries (page-templates, email-templates): the title, its one primary
 * action, then the filters in one compact toolbar. No stat tiles: the result count sits above the grid, where it answers
 * "how many match?" — the only count that helps here.
 */
export function TemplateLibraryHeader({
  title,
  description,
  createHref,
  createLabel,
  canCreate,
  tab,
  onTabChange,
  mineLabel,
  status,
  onStatusChange,
  search,
  onSearchChange,
  searchPlaceholder = 'Rechercher par nom…',
  categories,
  category,
  onCategoryChange,
  languages,
  language,
  onLanguageChange,
  sort,
  onSortChange,
  favoritesOnly,
  onFavoritesOnlyChange,
}: {
  title: string;
  description: string;
  createHref: string;
  createLabel: string;
  canCreate: boolean;
  tab: 'mine' | 'library';
  onTabChange: (tab: 'mine' | 'library') => void;
  mineLabel: string;
  status: 'Tous' | 'Actifs' | 'Brouillons';
  onStatusChange: (status: 'Tous' | 'Actifs' | 'Brouillons') => void;
  search: string;
  onSearchChange: (v: string) => void;
  searchPlaceholder?: string;
  categories: string[];
  category: string;
  onCategoryChange: (v: string) => void;
  languages: string[];
  language: string;
  onLanguageChange: (v: string) => void;
  sort: SortKey;
  onSortChange: (v: SortKey) => void;
  /** The person's bookmarks only (omit both to hide the filter). */
  favoritesOnly?: boolean;
  onFavoritesOnlyChange?: (v: boolean) => void;
}) {
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{description}</p>
        </div>
        {canCreate && (
          <Link href={createHref} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 hover:bg-slate-800 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500">
            <Plus size={16} aria-hidden />{createLabel}
          </Link>
        )}
      </header>

      <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className={segmented} role="tablist" aria-label="Portée">
            <button type="button" role="tab" aria-selected={tab === 'mine'} onClick={() => onTabChange('mine')} className={segment(tab === 'mine')}>{mineLabel}</button>
            <button type="button" role="tab" aria-selected={tab === 'library'} onClick={() => onTabChange('library')} className={segment(tab === 'library')}>Bibliothèque Humely</button>
          </div>
          {onFavoritesOnlyChange && (
            <button type="button" aria-pressed={favoritesOnly} onClick={() => onFavoritesOnlyChange(!favoritesOnly)} className={`inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${favoritesOnly ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-500/10 dark:text-amber-300' : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300'}`}><Star size={13} aria-hidden fill={favoritesOnly ? 'currentColor' : 'none'} />Favoris</button>
          )}
          {tab === 'mine' && (
            <div className={segmented} role="group" aria-label="Statut">
              {(['Tous', 'Actifs', 'Brouillons'] as const).map((s) => (
                <button key={s} type="button" aria-pressed={status === s} onClick={() => onStatusChange(s)} className={segment(status === s)}>{s}</button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <label htmlFor="gallery-search" className="sr-only">Rechercher</label>
            <input id="gallery-search" type="search" value={search} onChange={(e) => onSearchChange(e.target.value)} placeholder={searchPlaceholder} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100" />
          </div>
          {/* On a phone the selects share rows instead of each taking a full line. */}
          <div className="grid grid-cols-2 gap-2 lg:flex">
            <label htmlFor="gallery-category" className="sr-only">Catégorie</label>
            <select id="gallery-category" value={category} onChange={(e) => onCategoryChange(e.target.value)} className={`${selectClass} col-span-2 lg:col-span-1`}>
              <option value="Toutes">Toutes les catégories</option>
              {categories.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            {languages.length > 1 && (
              <>
                <label htmlFor="gallery-language" className="sr-only">Langue</label>
                <select id="gallery-language" value={language} onChange={(e) => onLanguageChange(e.target.value)} className={selectClass}>
                  <option value="Toutes">Toutes langues</option>
                  {languages.map((code) => <option key={code} value={code}>{languageFlag(code)} {languageLabel(code)}</option>)}
                </select>
              </>
            )}
            <label htmlFor="gallery-sort" className="sr-only">Trier par</label>
            <select id="gallery-sort" value={sort} onChange={(e) => onSortChange(e.target.value as SortKey)} className={selectClass}>
              {SORT_OPTIONS.map((opt) => <option key={opt.key} value={opt.key}>{opt.label}</option>)}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
