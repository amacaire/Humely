"use client";

import Link from 'next/link';
import { LayoutGrid, List, Plus, Search } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../lib/api';
import { useAuth } from '../../lib/auth-context';
import { TRAINING_CATEGORIES, friendlyError, libraryQuery, type LibraryFilters, type LibrarySort, type TrainingPage, type TrainingScope, type TrainingStatus } from '../../lib/training';
import { AccessDenied } from './AccessDenied';
import { TrainingSection } from './TrainingSection';
import { HelpLink } from '../help/HelpLink';

const PAGE_SIZE = { grid: 12, list: 20 } as const; // a row is far shorter than a card: a list page holds more
const VIEW_KEY = 'humely:courses-view';
type View = 'grid' | 'list';
const selectClass = 'h-10 min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-700 outline-none focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300';
const segment = (active: boolean) => `min-h-8 rounded-lg px-3 text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${active ? 'bg-slate-900 text-white dark:bg-violet-600' : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800'}`;
const STATUS_FILTERS: Array<['' | TrainingStatus, string]> = [['', 'Tous'], ['DRAFT', 'Brouillons'], ['PUBLISHED', 'Publiés'], ['ARCHIVED', 'Archivés']];

function readView(): View {
  try { return typeof window !== 'undefined' && window.localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
}

function useDebounced<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/**
 * One catalogue of courses, for ONE scope: the Humely library (PLATFORM — courses provided and maintained by Humely) or "Mes formations"
 * (ORGANIZATION — the ones this organization created). The two used to share a page; they are different things (one is consumed, the
 * other is authored, published, assigned and archived), so each has its own page, its own filters and its own empty state.
 */
export function CourseCatalog({ scope, title, subtitle, emptyTitle, emptyText }: {
  scope: TrainingScope;
  title: string;
  subtitle: string;
  emptyTitle: string;
  emptyText: string;
}) {
  const { hasPermission } = useAuth();
  const canView = hasPermission('training.view');
  const canCreate = hasPermission('training.create');
  const canEdit = hasPermission('training.edit');
  const mine = scope === 'ORGANIZATION';

  const [searchInput, setSearchInput] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<'' | TrainingStatus>('');
  const [sort, setSort] = useState<LibrarySort>('recent');
  // Cards or rows: remembered for next time (the same choice for both catalogues).
  const [view, setView] = useState<View>(readView);
  const chooseView = (next: View) => { setView(next); try { window.localStorage.setItem(VIEW_KEY, next); } catch { /* not remembered in private mode */ } };
  // The page is remembered together with the filters it was chosen under, so changing a filter is back to page 1 without an effect.
  const [pageState, setPageState] = useState({ key: '', page: 1 });
  const search = useDebounced(searchInput);
  const filters: LibraryFilters = { search, category, status, sort };
  const hasFilters = Boolean(search.trim() || category || (mine && status) || sort !== 'recent');
  const filterKey = `${search}|${category}|${status}|${sort}|${view}`;
  const page = pageState.key === filterKey ? pageState.page : 1;

  const query = useQuery<TrainingPage>({
    queryKey: ['trainings', 'library', scope, page, search, category, mine ? status : '', sort, view],
    queryFn: () => apiFetch(`/trainings?${libraryQuery(scope, page, PAGE_SIZE[view], filters)}`),
    enabled: canView,
    placeholderData: keepPreviousData,
  });

  if (!canView) return <AccessDenied />;

  // Cards or rows — next to the result count, where it acts on what it changes.
  const viewSwitch = (
      <div role="group" aria-label="Affichage" className="inline-flex h-9 items-center rounded-xl border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900">
        {([['grid', 'Vue en cartes', LayoutGrid], ['list', 'Vue en liste', List]] as const).map(([value, label, Icon]) => (
          <button key={value} type="button" onClick={() => chooseView(value)} aria-pressed={view === value} aria-label={label} title={label} className={`flex h-8 w-9 items-center justify-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-violet-400 ${view === value ? 'bg-violet-50 text-violet-700 dark:bg-violet-500/20 dark:text-violet-200' : 'text-slate-400 hover:bg-slate-50 hover:text-slate-700 dark:text-slate-500 dark:hover:bg-slate-800 dark:hover:text-slate-300'}`}><Icon size={16} aria-hidden /></button>
        ))}
      </div>
  );
  const reset = () => { setSearchInput(''); setCategory(''); setStatus(''); setSort('recent'); };
  const createButton = mine && canCreate && (
    <Link href="/formations/create" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-950 px-4 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 outline-none hover:bg-slate-800 focus-visible:ring-2 focus-visible:ring-violet-400 focus-visible:ring-offset-2 dark:bg-violet-600 dark:shadow-violet-950/40 dark:hover:bg-violet-500 dark:focus-visible:ring-offset-slate-950"><Plus size={16} aria-hidden />Créer une formation</Link>
  );
  const empty: ReactNode = mine ? (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center dark:border-slate-700 dark:bg-slate-900">
      <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">{emptyTitle}</h3>
      <p className="mx-auto mt-1 max-w-md text-sm text-slate-500 dark:text-slate-400">{emptyText}{canCreate ? ' Créez votre première formation, ou dupliquez un cours de la bibliothèque Humely pour l’adapter.' : ''}</p>
      {canCreate && <div className="mt-5 flex flex-wrap justify-center gap-2">{createButton}<Link href="/formations" className="inline-flex min-h-11 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800">Parcourir la bibliothèque</Link></div>}
    </div>
  ) : <p className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">{emptyText}</p>;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">{title}</h2>
          <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-500 dark:text-slate-400">{subtitle}</p>
          {mine && <p className="mt-2"><HelpLink slug="creer-cours-studio" label="Guide : créer et publier une formation" /></p>}
        </div>
        {createButton}
      </header>

      <div role="search" aria-label="Filtrer les formations" className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-[0_2px_10px_rgba(15,23,42,0.025)] dark:border-slate-800 dark:bg-slate-900">
        {mine && (
          <div className="flex w-fit max-w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1 dark:border-slate-700 dark:bg-slate-900" role="group" aria-label="Statut">
            {STATUS_FILTERS.map(([value, label]) => <button key={label} type="button" aria-pressed={status === value} onClick={() => setStatus(value)} className={segment(status === value)}>{label}</button>)}
          </div>
        )}
        <div className="flex flex-col gap-2 lg:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={15} aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
            <input type="search" value={searchInput} onChange={(e) => setSearchInput(e.target.value)} placeholder="Rechercher une formation…" aria-label="Rechercher un cours" maxLength={100} className="h-10 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-300 focus:ring-2 focus:ring-violet-400/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500" />
          </div>
          {/* On a phone the two selects share a row instead of one line each. */}
          <div className="grid grid-cols-2 gap-2 lg:flex">
            <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Catégorie" className={selectClass}>
              <option value="">Toutes catégories</option>
              {TRAINING_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as LibrarySort)} aria-label="Trier" className={selectClass}>
              <option value="recent">Plus récents</option>
              <option value="name_asc">Nom (A → Z)</option>
              <option value="name_desc">Nom (Z → A)</option>
            </select>
          </div>
        </div>
      </div>

      <TrainingSection
        id={mine ? 'my-trainings' : 'humely-trainings'}
        label={title}
        onReset={reset}
        viewSwitch={viewSwitch}
        page={query.data}
        isLoading={query.isLoading}
        isFetching={query.isFetching}
        error={query.isError ? friendlyError(query.error) : null}
        onRetry={() => void query.refetch()}
        onPage={(next) => setPageState({ key: filterKey, page: next })}
        pageSize={PAGE_SIZE[view]}
        canCreate={canCreate}
        canEdit={canEdit}
        hasFilters={hasFilters}
        empty={empty}
        view={view}
        sort={sort}
        onSort={setSort}
        showStatus={mine}
        showOrigin={false}
      />
    </div>
  );
}
