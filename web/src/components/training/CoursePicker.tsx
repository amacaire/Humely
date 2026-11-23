"use client";

import { Check, Loader2, Search } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, type KeyboardEvent } from 'react';
import { type TrainingCardData } from '../../lib/training';
import { courseMeta } from '../../lib/course-meta';

/** Beyond this many published courses a search field is worth its room; below it, the list is read at a glance. */
const SEARCH_FROM = 6;

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** The chosen course, shown where the list was, with the way back to the list. */
export function SelectedCourse({ course, onChange }: { course: TrainingCardData; onChange: () => void }) {
  return (
    <div className="flex items-center gap-3 rounded-xl bg-violet-50 px-4 py-3 ring-1 ring-violet-200 dark:bg-violet-500/10 dark:ring-violet-500/30">
      <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-violet-600 text-white"><Check size={15} strokeWidth={3} /></span>
      <div className="min-w-0 flex-1">
        <p className="text-xs font-medium text-violet-800 dark:text-violet-300">Formation</p>
        <p className="truncate text-[15px] font-semibold text-slate-950 dark:text-slate-50" title={course.title}>{course.title}</p>
        <p className="truncate text-xs text-slate-600 dark:text-slate-400">{courseMeta(course)}</p>
      </div>
      <button type="button" onClick={onChange} className="inline-flex min-h-9 shrink-0 items-center rounded-lg px-3 text-[13px] font-semibold text-violet-800 outline-none hover:bg-violet-100 focus-visible:ring-2 focus-visible:ring-violet-400 dark:text-violet-300 dark:hover:bg-violet-500/20">Changer</button>
    </div>
  );
}

export type CoursePickerProps = {
  /** The courses loaded so far, page after page. */
  courses: TrainingCardData[] | undefined;
  /** How many published courses match (all of them, whatever has been loaded). */
  total: number | undefined;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  /** The search runs on the server, over every published course — not only the ones loaded. */
  search: string;
  onSearch: (value: string) => void;
  /** A new search is on its way: the list shown is still the previous answer. */
  searching: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  moreFailed: boolean;
  onLoadMore: () => void;
  value: string;
  onChange: (course: TrainingCardData) => void;
};

/**
 * The choice of the course to assign: the published courses as a list to read and pick from, each with what tells it apart — theme, length, level and whether it is Humely's or the
 * organisation's. A listbox: the arrows move between rows without choosing, Enter, Space or a click choose. The search is the server's (so it covers every course, however many
 * there are) and the list grows by "Afficher plus" a page at a time. Loading, failure and "nothing published" each say what happened; none of them leaves an empty menu.
 */
export function CoursePicker({ courses, total, loading, error, onRetry, search, onSearch, searching, hasMore, loadingMore, moreFailed, onLoadMore, value, onChange }: CoursePickerProps) {
  const [active, setActive] = useState<string | null>(null);
  const list = useRef<HTMLDivElement>(null);
  const shown = courses ?? [];
  const searched = search.trim() !== '';
  const showSearch = searched || (total ?? 0) > SEARCH_FROM;
  // One stop for the Tab key (the row last focused, else the first); the arrows move between rows without choosing.
  const stop = shown.some((c) => c.id === active) ? active : shown[0]?.id;
  const moveFocus = (event: KeyboardEvent) => {
    const keys: Record<string, number> = { ArrowDown: 1, ArrowUp: -1 };
    const rows = Array.from(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? []);
    const at = rows.indexOf(document.activeElement as HTMLElement);
    const to = event.key === 'Home' ? 0 : event.key === 'End' ? rows.length - 1 : event.key in keys ? Math.min(Math.max(at + keys[event.key], 0), rows.length - 1) : null;
    if (to === null || rows.length === 0) return;
    event.preventDefault();
    rows[to].focus();
  };

  return (
    <fieldset className="min-w-0 border-0 p-0">
      <div className="flex items-baseline justify-between gap-3">
        <legend className="text-sm font-semibold text-slate-950 dark:text-slate-50">Formation</legend>
        {total !== undefined && total > 0 && <span className="text-xs text-slate-600 dark:text-slate-400">{searched ? `${plural(total, 'résultat', 'résultats')}` : plural(total, 'formation publiée', 'formations publiées')}</span>}
      </div>

      {loading ? (
        <div role="status" aria-label="Chargement des formations" className="mt-3 space-y-px overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          {[0, 1, 2].map((i) => <div key={i} className="h-[4.25rem] animate-pulse bg-slate-100 motion-reduce:animate-none dark:bg-slate-800/70" />)}
        </div>
      ) : error && shown.length === 0 ? (
        <div role="alert" className="mt-3 rounded-xl border border-slate-200 px-5 py-6 text-center dark:border-slate-800">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">La liste des formations n’a pas pu se charger.</p>
          <button type="button" onClick={onRetry} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-800 outline-none hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-violet-400 dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-800">Réessayer</button>
        </div>
      ) : shown.length === 0 && !searched ? (
        <div className="mt-3 rounded-xl border border-dashed border-slate-300 px-5 py-6 text-center dark:border-slate-700">
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Aucune formation publiée</p>
          <p className="mt-1 text-[13px] leading-5 text-slate-600 dark:text-slate-400">Une formation doit être publiée pour pouvoir être assignée. <Link href="/formations/mes-cours" className="font-semibold text-violet-700 underline dark:text-violet-300">Voir mes formations</Link></p>
        </div>
      ) : (
        <>
          {showSearch && (
            <div className="relative mt-3">
              <Search size={16} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400" />
              <input type="search" value={search} onChange={(e) => onSearch(e.target.value)} aria-label="Rechercher une formation" placeholder="Rechercher une formation…" enterKeyHint="search" autoFocus className="h-11 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-base text-slate-900 outline-none placeholder:text-slate-500 focus:border-violet-500 focus:ring-2 focus:ring-violet-400/25 sm:text-sm dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-400" />
              {searching && <Loader2 size={16} aria-hidden className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-slate-500 motion-reduce:animate-none dark:text-slate-400" />}
            </div>
          )}
          <div ref={list} role="listbox" aria-label="Formations publiées" aria-busy={searching} onKeyDown={moveFocus} className={`mt-3 max-h-[min(20rem,42vh)] overflow-y-auto overscroll-contain rounded-xl border border-slate-200 transition-opacity motion-reduce:transition-none dark:border-slate-800 ${searching ? 'opacity-60' : ''}`}>
            {shown.length === 0 ? (
              <p className="px-5 py-6 text-center text-sm text-slate-600 dark:text-slate-400">Aucune formation ne correspond à « {search.trim()} ».</p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {shown.map((c) => (
                  <button key={c.id} type="button" role="option" aria-selected={value === c.id} tabIndex={stop === c.id ? 0 : -1} autoFocus={!showSearch && stop === c.id} onFocus={() => setActive(c.id)} onClick={() => onChange(c)} className="flex w-full items-center gap-3.5 px-4 py-3 text-left outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-violet-500 aria-selected:bg-violet-50 motion-reduce:transition-none dark:hover:bg-slate-800/60 dark:aria-selected:bg-violet-500/10">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[15px] font-semibold leading-5 text-slate-950 dark:text-slate-50">{c.title}</span>
                      <span className="mt-0.5 block text-xs leading-5 text-slate-600 dark:text-slate-400">{courseMeta(c)}</span>
                    </span>
                    <span aria-hidden className={`grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors motion-reduce:transition-none ${value === c.id ? 'border-violet-600 bg-violet-600 text-white' : 'border-slate-300 text-transparent dark:border-slate-600'}`}><Check size={12} strokeWidth={3} /></span>
                  </button>
                ))}
              </div>
            )}
            {(hasMore || moreFailed) && (
              <div className="border-t border-slate-100 p-2 dark:border-slate-800">
                {moreFailed && <p role="alert" className="px-2 pb-1.5 text-xs text-slate-700 dark:text-slate-300">Les formations suivantes n’ont pas pu se charger.</p>}
                <button type="button" onClick={onLoadMore} disabled={loadingMore} className="inline-flex min-h-10 w-full items-center justify-center gap-2 rounded-lg text-[13px] font-semibold text-violet-800 outline-none hover:bg-violet-50 focus-visible:ring-2 focus-visible:ring-violet-400 disabled:opacity-60 dark:text-violet-300 dark:hover:bg-violet-500/10">
                  {loadingMore ? <><Loader2 size={14} className="animate-spin motion-reduce:animate-none" aria-hidden />Chargement…</> : moreFailed ? 'Réessayer' : `Afficher plus${total !== undefined ? ` (${Math.max(total - shown.length, 0)} restantes)` : ''}`}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </fieldset>
  );
}
