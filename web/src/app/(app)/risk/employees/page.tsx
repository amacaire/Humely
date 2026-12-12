"use client";

import { Lock, Search } from 'lucide-react';
import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { apiFetch } from '../../../../lib/api';
import { useAuth } from '../../../../lib/auth-context';
import type { EmployeeRow, GroupRow } from '../../../../lib/risk';
import { activeFilters, hasFilters, parseQuery, toApiParams, toSearchParams, withoutFilter, type PeopleQuery, type PeopleSummary } from '../../../../lib/risk-people';
import { EmptyState } from '../../../../components/analytics/EmptyState';
import { Pagination } from '../../../../components/ui/Pagination';
import { PANEL } from '../../../../components/risk/risk-ui';
import { PeopleFilters } from '../../../../components/risk/people/PeopleFilters';
import { PeopleList } from '../../../../components/risk/people/PeopleList';
import { PeopleOverview } from '../../../../components/risk/people/PeopleOverview';
import { PersonSheet } from '../../../../components/risk/people/PersonSheet';
import { PrivacyNote } from '../../../../components/risk/PrivacyNote';

type ListResponse = { items: EmployeeRow[]; total: number; page: number; limit: number; calculatedOn: string | null; summary?: PeopleSummary; limitedToGroups?: boolean };

/**
 * Accompagnement individuel: who needs support, which behaviour to work on, how things move — to help people progress, never to rank them. The page is its address:
 * every filter, the order, the page and the open person live in the URL, so a view can be shared, reloaded, and is still there after opening a person and coming back.
 * (Each request for the list is a nominative consultation recorded in the audit log: nothing refetches on focus, and the search waits for a pause in typing.)
 */
function EmployeesRisk() {
  const params = useSearchParams();
  const pathname = usePathname();
  const { hasPermission } = useAuth();
  const allowed = hasPermission('risk.individual.view');
  // The address is the source of the view, but it is written with the browser's own history API: a change of filter must not be a navigation (the router would
  // fetch the page again from the server for each click). Back / forward are read back from the address.
  const [query, setQuery] = useState<PeopleQuery>(() => parseQuery(params));
  const [searchEpoch, setSearchEpoch] = useState(0);
  // A link to this page from elsewhere (the menu) changes the address under us: follow it — but never our own writes, which already equal the state.
  const paramsKey = params.toString();
  const [seenParams, setSeenParams] = useState(paramsKey);
  if (seenParams !== paramsKey) {
    setSeenParams(paramsKey);
    const incoming = parseQuery(params);
    if (toSearchParams(incoming).toString() !== toSearchParams(query).toString()) { setQuery(incoming); setSearchEpoch((n) => n + 1); }
  }
  // The sheet was opened from this list (a new history entry): closing it goes back; opened from a shared link, closing just takes the person out of the address.
  const openedHere = useRef(false);
  useEffect(() => {
    const onPop = () => { setQuery(parseQuery(new URLSearchParams(window.location.search))); setSearchEpoch((n) => n + 1); };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const go = useCallback((next: PeopleQuery, mode: 'push' | 'replace' = 'replace') => {
    const qs = toSearchParams(next).toString();
    const url = qs ? `${pathname}?${qs}` : pathname;
    setQuery(next);
    if (mode === 'push') window.history.pushState(null, '', url); else window.history.replaceState(null, '', url);
  }, [pathname]);
  const change = (patch: Partial<PeopleQuery>) => go({ ...query, ...patch });

  const { data, isLoading, isError, isFetching } = useQuery<ListResponse>({
    queryKey: ['risk', 'employees', toApiParams(query).toString()],
    queryFn: () => apiFetch(`/risk/employees?${toApiParams(query)}`),
    enabled: allowed,
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
  });
  const { data: groups = [] } = useQuery<GroupRow[]>({ queryKey: ['risk', 'groups'], queryFn: () => apiFetch('/risk/groups'), enabled: allowed, refetchOnWindowFocus: false });

  if (!allowed) return <EmptyState icon={Search} title="Accès restreint" description="Vous n’avez pas la permission de consulter les évaluations individuelles." />;

  const filters = activeFilters(query, groups);
  const items = data?.items ?? [];
  const index = query.person ? items.findIndex((p) => p.employeeId === query.person) : -1;
  const hrefFor = (person: EmployeeRow) => { const qs = toSearchParams({ ...query, person: person.employeeId }).toString(); return `${pathname}?${qs}`; };
  const close = () => { if (openedHere.current) { openedHere.current = false; window.history.back(); } else go({ ...query, person: '' }); };
  const remove = (key: keyof PeopleQuery | 'all') => { if (key === 'search' || key === 'all') setSearchEpoch((n) => n + 1); go(withoutFilter(query, key)); };

  return (
    <div className="space-y-6">
      <header className="min-w-0">
        <h2 className="text-3xl font-bold tracking-tight text-slate-950 dark:text-slate-100">Accompagnement individuel</h2>
        <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-400">Comprenez les comportements observés, identifiez les besoins d’accompagnement et suivez les progrès de vos collaborateurs.</p>
        <p className="mt-2.5 flex max-w-2xl items-start gap-2 text-[13px] leading-5 text-slate-700 dark:text-slate-300"><Lock size={13} aria-hidden className="mt-1 shrink-0 text-slate-500" />Une évaluation décrit des comportements en simulation. Elle aide à accompagner, elle ne juge pas la personne.</p>
        {/* The server limits the list to the reader's groups when their access is (limitedToGroups); the dashboards keep the figures of the whole organisation. */}
        {data?.limitedToGroups && <p role="note" className="mt-2 max-w-2xl rounded-lg bg-violet-50 px-3 py-2 text-[13px] leading-5 text-violet-900 dark:bg-violet-500/10 dark:text-violet-200">Votre accès est limité à certains groupes : cette liste ne montre que leurs membres. Les chiffres d’ensemble du module portent sur toute l’organisation.</p>}
      </header>

      {data?.summary ? <PeopleOverview summary={data.summary} query={query} onFilter={change} /> : isLoading ? <div role="status" aria-label="Chargement" className="h-60 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" /> : null}

      <PeopleFilters query={query} groups={groups} filters={filters} total={data ? data.total : null} population={data?.summary?.total ?? null} onChange={change} onRemove={remove} searchEpoch={searchEpoch} />

      {isError && <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">Impossible de charger la liste. Rechargez la page ; si le problème persiste, contactez le support.</div>}
      {isLoading && !data && <div role="status" aria-label="Chargement des personnes" className="h-72 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}

      {data && data.items.length === 0 && (
        <div className={`${PANEL} border-dashed px-6 py-12 text-center`}>
          <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">{hasFilters(query) ? 'Aucune personne ne correspond à ces critères.' : 'Aucune personne pour le moment.'}</p>
          {hasFilters(query)
            ? <button type="button" onClick={() => remove('all')} className="mt-3 inline-flex min-h-10 items-center rounded-xl border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Réinitialiser les filtres</button>
            : <p className="mx-auto mt-1 max-w-md text-sm text-slate-600 dark:text-slate-400">Les personnes apparaissent ici dès qu’elles sont ajoutées à l’organisation ; leur évaluation, après les premières simulations ou formations.</p>}
        </div>
      )}

      {data && data.items.length > 0 && (
        <div className={`space-y-3 transition-opacity duration-150 motion-reduce:transition-none ${isFetching ? 'opacity-70' : ''}`} aria-busy={isFetching}>
          <PeopleList items={data.items} sort={query.sort} hrefFor={hrefFor} selectedId={query.person} onOpen={(person) => { openedHere.current = true; go({ ...query, person: person.employeeId }, 'push'); }} />
          {(data.total > query.limit || query.page > 1) && <div className={PANEL}><Pagination page={query.page} pageSize={query.limit} total={data.total} onPageChange={(page) => change({ page })} onPageSizeChange={(limit) => change({ limit, page: 1 })} /></div>}
        </div>
      )}
      <PrivacyNote individual />

      {query.person && (
        <PersonSheet
          key="sheet"
          row={index >= 0 ? items[index] : null}
          personId={query.person}
          position={index >= 0 ? { index, total: data?.total ?? items.length, previous: items[index - 1] ?? null, next: items[index + 1] ?? null } : null}
          onClose={close}
          onNavigate={(id) => go({ ...query, person: id })}
        />
      )}
    </div>
  );
}

export default function EmployeesRiskPage() {
  return (
    <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100 motion-reduce:animate-none dark:bg-slate-800" />}>
      <EmployeesRisk />
    </Suspense>
  );
}
